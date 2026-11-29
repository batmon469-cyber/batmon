-- 0037: preparación para producción: índices para las consultas frecuentes, límites de tamaño de archivos
-- y registro de intentos de recuperación de cuenta. No cambia ni borra datos. Se puede ejecutar varias veces.

create index if not exists memberships_period_idx on public.memberships (period, created_at desc);
create index if not exists friendships_requester_idx on public.friendships (requester, status);
create index if not exists friendships_addressee_idx on public.friendships (addressee, status);
create index if not exists profile_posts_user_date_idx on public.profile_posts (user_id, created_at desc);
create index if not exists challenge_participants_user_idx on public.challenge_participants (user_id);

-- Hasta 10 MB por comprobante, imagen de evento o de ejercicio.
update storage.buckets set file_size_limit = 10485760 where id in ('receipts', 'event-media', 'exercise-media');

-- Intentos de «olvidé mi contraseña» (los usa la función account-recovery; nadie más puede leerlos).
create table if not exists public.recovery_attempts (
  id bigint generated always as identity primary key,
  username text not null check (length(username) <= 64),
  at timestamptz not null default now()
);
create index if not exists recovery_attempts_user_idx on public.recovery_attempts (username, at desc);
alter table public.recovery_attempts enable row level security;
revoke all on public.recovery_attempts from anon, authenticated;

notify pgrst, 'reload schema';
