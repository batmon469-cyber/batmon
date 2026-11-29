-- 0035: alquiler de la app (Súper Admin), pagos del club, planes, QR propios y bloqueo si no se paga.
-- Se puede ejecutar varias veces. DESPUÉS de ejecutarlo hay que marcar la cuenta dueña (ver el final).
-- Mientras no se fije una fecha de vencimiento en el panel Súper Admin, nadie queda bloqueado.

create or replace function public.can_manage_payments() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
    where id = auth.uid() and (role = 'admin' or (role = 'socio' and staff_permissions->>'pagos' = 'true')));
$$;
revoke all on function public.can_manage_payments() from public, anon;
grant execute on function public.can_manage_payments() to authenticated;

-- ---------- Dueño de la app ----------
-- Sin "on delete cascade" a propósito: así nadie puede borrar esta cuenta desde el panel del club.
-- No tiene políticas de escritura: solo se cambia desde el SQL Editor.
create table if not exists public.app_owner (
  user_id uuid primary key references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.app_owner enable row level security;
revoke all on public.app_owner from anon, authenticated;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_owner where user_id = auth.uid());
$$;
revoke all on function public.is_super_admin() from public;
grant execute on function public.is_super_admin() to anon, authenticated;

-- Los administradores del club pueden editar perfiles, pero no el de la cuenta dueña
-- (con su teléfono de recuperación podrían quedarse con ella).
create or replace function public.protect_app_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and auth.uid() <> old.id
     and exists (select 1 from public.app_owner where user_id = old.id) then
    raise exception 'esta cuenta no se puede modificar';
  end if;
  return new;
end $$;
drop trigger if exists protect_app_owner on public.profiles;
create trigger protect_app_owner before update on public.profiles
  for each row execute function public.protect_app_owner();

-- ---------- Estado del alquiler (una sola fila) ----------
create table if not exists public.app_billing (
  id int primary key default 1 check (id = 1),
  paid_until date,                                   -- día en que vence; vacío = todavía no se cobra
  grace_days int not null default 10 check (grace_days between 0 and 60),
  warn_days int not null default 7 check (warn_days between 1 and 60),
  mode text not null default 'auto' check (mode in ('auto', 'paused', 'blocked')),
  updated_at timestamptz not null default now()
);
insert into public.app_billing (id) values (1) on conflict (id) do nothing;

create or replace function public.app_today() returns date
language sql stable as $$ select (now() at time zone 'America/La_Paz')::date $$;

-- 'open' = normal · 'paused' = se puede ver pero nadie anota · 'blocked' = no se entra
create or replace function public.app_mode() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select case
      when mode <> 'auto' then mode
      when paid_until is not null and public.app_today() > paid_until + grace_days then 'blocked'
      else 'open' end
    from public.app_billing where id = 1), 'open');
$$;
create or replace function public.app_can_read() returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_mode() <> 'blocked' or public.is_super_admin();
$$;
create or replace function public.app_can_write() returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_mode() = 'open' or public.is_super_admin();
$$;

-- ---------- Planes (precio total por cantidad de meses) ----------
create table if not exists public.app_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 40),
  months int not null check (months between 1 and 60),
  price numeric(10,2) not null check (price > 0),
  note text check (note is null or length(note) <= 120),
  special boolean not null default false,            -- precio personalizado / oferta
  valid_until date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.app_plans (name, months, price, note)
select * from (values
  ('1 mes',    1,  200::numeric, null),
  ('2 meses',  2,  400::numeric, null),
  ('3 meses',  3,  550::numeric, 'Para empezar a ahorrar'),
  ('6 meses',  6, 1050::numeric, 'Casi un mes gratis'),
  ('1 año',   12, 1900::numeric, '2 meses y medio gratis'),
  ('2 años',  24, 3500::numeric, '6 meses y medio gratis')
) as seed(name, months, price, note)
where not exists (select 1 from public.app_plans);

-- ---------- Pagos del club al dueño ----------
create table if not exists public.app_payments (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid references public.app_plans(id) on delete set null,
  plan_name text not null,
  months int not null check (months between 1 and 60),
  amount numeric(10,2) not null check (amount > 0),
  method text not null check (method in ('qr', 'cash')),
  proof_path text check (proof_path is null or length(proof_path) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_by uuid references auth.users(id) on delete set null,
  payer_name text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  due_before date,                                   -- vencimiento que había al enviar el pago
  period_from date,
  period_to date
);
create unique index if not exists app_payments_one_pending on public.app_payments ((true)) where status = 'pending';

-- ---------- QR del dueño ----------
create table if not exists public.app_qrs (
  id uuid primary key default gen_random_uuid(),
  image_path text not null check (length(image_path) <= 200),
  valid_from date not null default current_date,
  expires_on date not null,
  animation text not null default 'scan' check (animation in ('scan', 'focus', 'orbit', 'mosaic')),
  animation_on boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (expires_on >= valid_from)
);

alter table public.app_billing enable row level security;
alter table public.app_plans enable row level security;
alter table public.app_payments enable row level security;
alter table public.app_qrs enable row level security;
revoke all on public.app_billing, public.app_plans, public.app_payments, public.app_qrs from anon;
grant select, update on public.app_billing to authenticated;
grant select, insert, update, delete on public.app_plans, public.app_qrs to authenticated;
grant select, delete on public.app_payments to authenticated;   -- se crean y aprueban solo con las funciones

drop policy if exists app_billing_read on public.app_billing;
create policy app_billing_read on public.app_billing for select to authenticated
  using (public.can_manage_payments() or public.is_super_admin());
drop policy if exists app_billing_update on public.app_billing;
create policy app_billing_update on public.app_billing for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists app_plans_read on public.app_plans;
create policy app_plans_read on public.app_plans for select to authenticated
  using (public.can_manage_payments() or public.is_super_admin());
drop policy if exists app_plans_write on public.app_plans;
create policy app_plans_write on public.app_plans for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists app_payments_read on public.app_payments;
create policy app_payments_read on public.app_payments for select to authenticated
  using (public.can_manage_payments() or public.is_super_admin());
drop policy if exists app_payments_delete on public.app_payments;
create policy app_payments_delete on public.app_payments for delete to authenticated
  using (public.is_super_admin());

drop policy if exists app_qrs_read on public.app_qrs;
create policy app_qrs_read on public.app_qrs for select to authenticated
  using (public.can_manage_payments() or public.is_super_admin());
drop policy if exists app_qrs_write on public.app_qrs;
create policy app_qrs_write on public.app_qrs for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- ---------- Funciones que usa la app ----------
create or replace function public.app_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b public.app_billing; result jsonb;
begin
  result := jsonb_build_object('mode', public.app_mode());
  if auth.uid() is null or not (public.can_manage_payments() or public.is_super_admin()) then return result; end if;
  select * into b from public.app_billing where id = 1;
  return result || jsonb_build_object(
    'manual', b.mode, 'paid_until', b.paid_until, 'grace_days', b.grace_days, 'warn_days', b.warn_days,
    'today', public.app_today(),
    'pending', exists (select 1 from public.app_payments where status = 'pending'));
end $$;

create or replace function public.submit_app_payment(p_plan uuid, p_method text, p_proof text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare chosen public.app_plans; new_id uuid;
begin
  if not (public.can_manage_payments() or public.is_super_admin()) then raise exception 'solo el equipo que gestiona pagos'; end if;
  select * into chosen from public.app_plans
    where id = p_plan and active and (valid_until is null or valid_until >= public.app_today());
  if not found then raise exception 'ese plan ya no está disponible'; end if;
  if p_method not in ('qr', 'cash') then raise exception 'forma de pago no disponible'; end if;
  if p_method = 'qr' and coalesce(p_proof, '') = '' then raise exception 'falta el comprobante'; end if;
  if exists (select 1 from public.app_payments where status = 'pending') then raise exception 'ya hay un pago en revisión'; end if;
  insert into public.app_payments (plan_id, plan_name, months, amount, method, proof_path, submitted_by, payer_name, due_before)
  values (chosen.id, chosen.name, chosen.months, chosen.price, p_method, case when p_method = 'qr' then p_proof end, auth.uid(),
    (select full_name from public.profiles where id = auth.uid()),
    (select paid_until from public.app_billing where id = 1))
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.review_app_payment(p_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare pay public.app_payments; b public.app_billing; sent date; starts date; ends date;
begin
  if not public.is_super_admin() then raise exception 'solo el dueño de la app'; end if;
  select * into pay from public.app_payments where id = p_id and status = 'pending' for update;
  if not found then raise exception 'ese pago ya fue revisado'; end if;
  if not p_approve then
    update public.app_payments set status = 'rejected', reviewed_at = now() where id = p_id;
    return;
  end if;
  select * into b from public.app_billing where id = 1 for update;
  sent := (pay.created_at at time zone 'America/La_Paz')::date;
  -- Pagando a tiempo (o dentro de los días de gracia) se suma desde el vencimiento;
  -- si ya estaba cortada, los meses empiezan el día en que pagó.
  starts := case when b.paid_until is null or b.paid_until + b.grace_days < sent then sent else b.paid_until + 1 end;
  ends := (starts + make_interval(months => pay.months))::date - 1;
  update public.app_payments set status = 'approved', reviewed_at = now(), period_from = starts, period_to = ends where id = p_id;
  update public.app_billing set paid_until = ends, updated_at = now() where id = 1;
end $$;

revoke all on function public.app_status(), public.app_mode(), public.app_can_read(), public.app_can_write() from public;
grant execute on function public.app_status(), public.app_mode(), public.app_can_read(), public.app_can_write() to anon, authenticated;
revoke all on function public.submit_app_payment(uuid, text, text), public.review_app_payment(uuid, boolean) from public, anon;
grant execute on function public.submit_app_payment(uuid, text, text), public.review_app_payment(uuid, boolean) to authenticated;

-- ---------- Archivos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('app-qr', 'app-qr', true, 5242880, array['image/png'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/png'];
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('app-receipts', 'app-receipts', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

drop policy if exists app_qr_file_read on storage.objects;
create policy app_qr_file_read on storage.objects for select to authenticated using (bucket_id = 'app-qr');
drop policy if exists app_qr_file_insert on storage.objects;
create policy app_qr_file_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'app-qr' and public.is_super_admin());
drop policy if exists app_qr_file_delete on storage.objects;
create policy app_qr_file_delete on storage.objects for delete to authenticated
  using (bucket_id = 'app-qr' and public.is_super_admin());
drop policy if exists app_receipt_read on storage.objects;
create policy app_receipt_read on storage.objects for select to authenticated
  using (bucket_id = 'app-receipts' and (public.can_manage_payments() or public.is_super_admin()));
drop policy if exists app_receipt_insert on storage.objects;
create policy app_receipt_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'app-receipts' and (public.can_manage_payments() or public.is_super_admin())
    and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists app_receipt_delete on storage.objects;
create policy app_receipt_delete on storage.objects for delete to authenticated
  using (bucket_id = 'app-receipts' and public.is_super_admin());

-- ---------- Bloqueo real, en la base de datos ----------
-- Políticas "restrictivas": se suman a las que ya existen y solo pueden quitar acceso.
-- Perfiles, ajustes y las tablas app_* quedan fuera para que se pueda entrar a pagar.
do $$
declare t text;
begin
  foreach t in array array[
    'activities', 'workouts', 'workout_sets', 'training_plans', 'plyo_assessments', 'plyo_routines', 'plyo_plans',
    'athlete_profiles', 'run_plans', 'shared_activities', 'activity_likes', 'activity_comments', 'comment_likes',
    'profile_posts', 'post_reactions', 'post_comments', 'challenge_participants', 'club_challenges', 'club_routes',
    'friendships', 'close_friends', 'body_measurements', 'events', 'event_rsvps', 'event_notifications',
    'user_notifications', 'exercises', 'memberships', 'payment_qr']
  loop
    continue when to_regclass('public.' || t) is null;
    execute format('drop policy if exists app_lock_read on public.%I', t);
    execute format('create policy app_lock_read on public.%I as restrictive for select using ((select public.app_can_read()))', t);
    execute format('drop policy if exists app_lock_insert on public.%I', t);
    execute format('create policy app_lock_insert on public.%I as restrictive for insert with check ((select public.app_can_write()))', t);
    execute format('drop policy if exists app_lock_update on public.%I', t);
    execute format('create policy app_lock_update on public.%I as restrictive for update using ((select public.app_can_write())) with check ((select public.app_can_write()))', t);
    execute format('drop policy if exists app_lock_delete on public.%I', t);
    execute format('create policy app_lock_delete on public.%I as restrictive for delete using ((select public.app_can_write()))', t);
  end loop;
end $$;

drop policy if exists app_lock_file_insert on storage.objects;
create policy app_lock_file_insert on storage.objects as restrictive for insert
  with check (bucket_id in ('app-qr', 'app-receipts') or (select public.app_can_write()));
drop policy if exists app_lock_file_update on storage.objects;
create policy app_lock_file_update on storage.objects as restrictive for update
  using (bucket_id in ('app-qr', 'app-receipts') or (select public.app_can_write()));

notify pgrst, 'reload schema';

-- ---------- PASO FINAL (una sola vez) ----------
-- Cambia el correo por el de TU cuenta (con la que entras a la app) y ejecuta solo esta línea:
--
--   insert into public.app_owner (user_id) select id from auth.users where email = 'TU_CORREO' on conflict do nothing;
