import { saveAvatarUrl } from './profile/data.js';
import { signedMediaUrl } from './media/data.js';

/** URL mostrable de una persona ({avatar_path, avatar_url}); '' si no tiene foto. */
export async function avatarSrc(person, seconds = 3600) {
  if (!person) return '';
  if (person.avatar_path) {
    const { data } = await signedMediaUrl(person.avatar_path, seconds);
    if (data?.signedUrl) return data.signedUrl;
  }
  return person.avatar_url || '';
}

/** Guarda la foto de Google en el perfil la primera vez, para que los demás socios también la vean. */
export async function syncGoogleAvatar(user, profile) {
  const url = user?.user_metadata?.avatar_url || user?.user_metadata?.picture;
  if (!url || !profile || profile.avatar_path || profile.avatar_url === url) return;
  const { error } = await saveAvatarUrl(user.id, url);
  if (!error) profile.avatar_url = url; // sin la migración 0024 falla en silencio y se usa la URL local
  else profile.avatar_url = profile.avatar_url || url;
}
