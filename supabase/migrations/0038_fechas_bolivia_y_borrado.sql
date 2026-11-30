-- 0038: el día se cuenta con la hora de Bolivia y el panel puede quitar lo compartido al borrar un registro.
-- Se puede ejecutar más de una vez.

create or replace function public.club_today() returns date
language sql stable as $$ select (now() at time zone 'America/La_Paz')::date $$;
grant execute on function public.club_today() to authenticated;

-- 1) Unirse a un reto vale hasta el final del último día (antes se cerraba a las 20:00).
drop policy if exists challenge_participants_join on public.challenge_participants;
create policy challenge_participants_join on public.challenge_participants for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from public.club_challenges c where c.id = challenge_id and c.ends_on >= public.club_today())
);

-- 2) El recordatorio no repite el mismo mensaje en el mismo día de Bolivia.
create or replace function public.send_event_reminder(
  p_event_id uuid, p_target text default 'all', p_message text default null
) returns integer language plpgsql security definer set search_path = public as $$
declare v_count integer := 0; v_event record; v_msg text;
begin
  if not public.is_admin() then raise exception 'Solo administradores pueden enviar recordatorios.'; end if;
  if p_target not in ('all','confirmed','unconfirmed') then raise exception 'Destino no válido.'; end if;
  select * into v_event from public.events where id = p_event_id;
  if not found then raise exception 'Evento no encontrado.'; end if;
  v_msg := left(coalesce(nullif(trim(p_message), ''), 'Recordatorio: ' || v_event.title), 500);

  insert into public.event_notifications (event_id, user_id, type, message)
  select p_event_id, p.id, 'reminder', v_msg
  from public.profiles p
  where case p_target
          when 'confirmed'   then exists (select 1 from public.event_rsvps r where r.event_id = p_event_id and r.user_id = p.id and r.status = 'confirmed')
          when 'unconfirmed' then not exists (select 1 from public.event_rsvps r where r.event_id = p_event_id and r.user_id = p.id and r.status = 'confirmed')
          else true end
    and not exists (select 1 from public.event_notifications n
                    where n.event_id = p_event_id and n.user_id = p.id and n.type = 'reminder'
                      and n.message = v_msg and (n.created_at at time zone 'America/La_Paz')::date = public.club_today());
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.send_event_reminder(uuid, text, text) from public, anon;
grant execute on function public.send_event_reminder(uuid, text, text) to authenticated;

-- 3) Al borrar desde el panel una actividad o sesión: quita su tarjeta del Club y devuelve
--    las fotos que ya nadie usa (las publicadas en un perfil se conservan).
create or replace function public.admin_release_share(p_source uuid, p_photos text[] default '{}')
returns text[] language plpgsql security definer set search_path = public as $$
declare v_paths text[];
begin
  if not public.is_admin() then raise exception 'solo admin'; end if;
  -- Solo si el registro ya no existe: nunca quita lo compartido de algo que sigue guardado.
  if exists (select 1 from public.activities where id = p_source)
     or exists (select 1 from public.workouts where id = p_source) then return '{}'; end if;
  with gone as (delete from public.shared_activities where source_id = p_source returning photos)
  select coalesce(p_photos, '{}') || coalesce(array_agg(f), '{}') into v_paths
  from gone, unnest(gone.photos) f;
  return array(
    select distinct x from unnest(v_paths) x
    where not exists (select 1 from public.profile_posts pp where pp.media_path = x)
      and not exists (select 1 from public.shared_activities s where x = any (s.photos)));
end $$;
revoke all on function public.admin_release_share(uuid, text[]) from public, anon;
grant execute on function public.admin_release_share(uuid, text[]) to authenticated;

notify pgrst, 'reload schema';
