// Consultas a Supabase de core/media. Las pantallas piden datos aquí; no usan el cliente.
import { cachedSign, forgetSigned } from './signed.js';
import { shrinkImage } from './shrink.js';
import { supabase } from '../../../supabase.js';

export const signedMediaUrl = (path, seconds) => cachedSign(`profile-media/${path}`, seconds, () => supabase.storage.from('profile-media').createSignedUrl(path,seconds));
export const removeMedia = (paths) => { forgetSigned(...paths.map((path) => `profile-media/${path}`)); return supabase.storage.from('profile-media').remove(paths); };
export const uploadMedia = async (path, file) => { const small = await shrinkImage(file); return supabase.storage.from('profile-media').upload(path, small, { contentType: small.type, upsert: false }); };
export const uploadPhoto = async (path, file) => { const small = await shrinkImage(file); return supabase.storage.from('profile-media').upload(path, small, { contentType: small.type }); };
export const createSessionMediaPost = (userId, sm, path, file, kind, ref) => supabase.from('profile_posts').insert({ user_id: userId, module_key: sm.category, media_path: path, media_type: file.type.startsWith('video/') ? 'video' : 'image', caption: '', published: sm.publish, source: 'session', session_kind: kind, session_ref: ref || null });
