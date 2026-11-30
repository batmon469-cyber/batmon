-- Descripción breve del perfil y fin de las subidas de video.
alter table public.profiles add column if not exists bio text;
alter table public.profiles drop constraint if exists profiles_bio_length;
alter table public.profiles add constraint profiles_bio_length check (bio is null or char_length(bio) <= 150);
grant update (bio) on public.profiles to authenticated;

-- Perfil de otro socio: ahora con la descripción y contando solo fotos.
create or replace function public.public_profile(p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'avatar_url', p.avatar_url, 'rank_name', p.rank_name,
    'bio', p.bio,
    'privacy', p.profile_privacy,
    'is_friend', (p.id = auth.uid() or public.are_friends(auth.uid(), p.id)),
    'friends', (select count(*) from public.friendships f where f.status = 'accepted' and (f.requester = p.id or f.addressee = p.id)),
    'posts', (select count(*) from public.profile_posts x where x.user_id = p.id and x.media_type = 'image' and public.can_see_post(x.user_id, x.media_type, x.visibility, x.published))
  ) from public.profiles p where p.id = p_user;
$$;
revoke all on function public.public_profile(uuid) from public, anon;
grant execute on function public.public_profile(uuid) to authenticated;

-- El almacén ya no acepta videos nuevos. Los que ya estaban no se borran.
update storage.buckets set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'profile-media';

notify pgrst, 'reload schema';
