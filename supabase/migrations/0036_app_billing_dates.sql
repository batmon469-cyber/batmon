-- 0036: prórrogas, pagos anotados por el dueño (con adjuntos y fechas editables) y nunca cortar un periodo pagado.
-- Requiere la 0035. Se puede ejecutar varias veces. Si se vuelve a ejecutar la 0035, hay que ejecutar esta después.

alter table public.app_billing add column if not exists extended_until date;   -- prórroga: último día de uso regalado

alter table public.app_payments add column if not exists kind text not null default 'plan';
alter table public.app_payments drop constraint if exists app_payments_kind_check;
alter table public.app_payments add constraint app_payments_kind_check check (kind in ('plan', 'development', 'other'));
alter table public.app_payments alter column months drop not null;             -- «Desarrollo» no tiene meses
alter table public.app_payments add column if not exists files text[] not null default '{}';

-- Hasta qué día está pagada la app: el vencimiento, o más si algún pago aprobado cubre más. Vacío = no se cobra.
create or replace function public.app_paid_through() returns date
language sql stable security definer set search_path = public as $$
  select case when b.paid_until is null then null
    else greatest(b.paid_until, (select max(period_to) from public.app_payments where status = 'approved')) end
  from public.app_billing b where b.id = 1;
$$;
revoke all on function public.app_paid_through() from public, anon, authenticated;

-- Corte automático: solo pasado lo pagado + días extra, y pasada la prórroga.
create or replace function public.app_mode() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select case
      when mode <> 'auto' then mode
      when public.app_paid_through() is not null
        and public.app_today() > greatest(public.app_paid_through() + grace_days, extended_until) then 'blocked'
      else 'open' end
    from public.app_billing where id = 1), 'open');
$$;

create or replace function public.app_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b public.app_billing; result jsonb;
begin
  result := jsonb_build_object('mode', public.app_mode());
  if auth.uid() is null or not (public.can_manage_payments() or public.is_super_admin()) then return result; end if;
  select * into b from public.app_billing where id = 1;
  return result || jsonb_build_object(
    'manual', b.mode, 'paid_until', public.app_paid_through(), 'extended_until', b.extended_until,
    'grace_days', b.grace_days, 'warn_days', b.warn_days, 'today', public.app_today(),
    'pending', exists (select 1 from public.app_payments where status = 'pending'));
end $$;

-- El dueño anota un pago, aprueba uno enviado (p_id) o corrige uno ya aprobado.
-- Con fechas «desde / hasta» el vencimiento solo se adelanta (acorta) si p_exact es verdadero
-- o si se está corrigiendo el mismo pago que fijó ese vencimiento.
create or replace function public.save_app_payment(
  p_id uuid, p_kind text, p_name text, p_months int, p_amount numeric, p_method text,
  p_paid_on date, p_from date, p_to date, p_files text[] default '{}',
  p_resume boolean default false, p_exact boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  prior public.app_payments; saved uuid; due date; covered date; next_due date;
  stamp timestamptz; changed boolean;
begin
  if not public.is_super_admin() then raise exception 'solo el dueño de la app'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'falta el concepto'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'revisa el monto'; end if;
  if p_kind = 'plan' and p_months is null then raise exception 'faltan los meses'; end if;
  if (p_from is null) <> (p_to is null) or p_from > p_to then raise exception 'revisa las fechas'; end if;
  if p_paid_on is null or p_paid_on > public.app_today() then raise exception 'la fecha de pago no puede ser futura'; end if;
  if cardinality(coalesce(p_files, '{}')) > 6 then raise exception 'máximo 6 adjuntos'; end if;

  perform 1 from public.app_billing where id = 1 for update;
  due := public.app_paid_through();
  stamp := (p_paid_on + time '12:00') at time zone 'America/La_Paz';

  if p_id is null then
    changed := true;
    insert into public.app_payments (plan_name, kind, months, amount, method, files, status, submitted_by, created_at, reviewed_at, due_before, period_from, period_to)
    values (trim(p_name), p_kind, p_months, p_amount, p_method, coalesce(p_files, '{}'), 'approved', auth.uid(), stamp, now(),
      case when p_kind = 'plan' then due end, p_from, p_to)
    returning id into saved;
  else
    select * into prior from public.app_payments where id = p_id and status <> 'rejected' for update;
    if not found then raise exception 'ese pago ya no se puede editar'; end if;
    changed := prior.status = 'pending' or prior.period_from is distinct from p_from or prior.period_to is distinct from p_to;
    update public.app_payments set plan_name = trim(p_name), kind = p_kind, months = p_months, amount = p_amount, method = p_method,
      files = coalesce(p_files, '{}'), status = 'approved', reviewed_at = coalesce(reviewed_at, now()),
      created_at = case when (created_at at time zone 'America/La_Paz')::date = p_paid_on then created_at else stamp end,
      period_from = p_from, period_to = p_to
    where id = p_id;
    saved := p_id;
  end if;

  if changed then
    select max(period_to) into covered from public.app_payments where status = 'approved';
    next_due := case
      when prior.period_to = due then coalesce(covered, due)
      when p_to is not null and p_exact then covered
      when p_to is not null then greatest(due, p_to)
      else due end;
    update public.app_billing set paid_until = next_due,
      extended_until = case when extended_until > next_due then extended_until end, updated_at = now()
    where id = 1 and next_due is distinct from due;
  end if;
  if p_resume then update public.app_billing set mode = 'auto', updated_at = now() where id = 1; end if;
  return saved;
end $$;
revoke all on function public.save_app_payment(uuid, text, text, int, numeric, text, date, date, date, text[], boolean, boolean) from public, anon;
grant execute on function public.save_app_payment(uuid, text, text, int, numeric, text, date, date, date, text[], boolean, boolean) to authenticated;

-- Los comprobantes también pueden ser PDF.
update storage.buckets set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'] where id = 'app-receipts';

notify pgrst, 'reload schema';
