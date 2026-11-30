// Consultas a Supabase de core/media. Las pantallas piden datos aquí; no usan el cliente.
import { cachedSign, forgetSigned } from './signed.js';
import { shrinkImage } from './shrink.js';
import { supabase } from '../../../supabase.js';

const LONG = '31536000'; // cada archivo tiene nombre propio: el teléfono lo puede guardar un año

export const signedMediaUrl = (path, seconds) => cachedSign(`profile-media/${path}`, seconds, (life) => supabase.storage.from('profile-media').createSignedUrl(path, life));
export const removeMedia = (paths) => { forgetSigned(...paths.map((path) => `profile-media/${path}`)); return supabase.storage.from('profile-media').remove(paths); };
export const uploadMedia = async (path, file) => { const small = await shrinkImage(file); return supabase.storage.from('profile-media').upload(path, small, { contentType: small.type, upsert: false, cacheControl: LONG }); };
export const uploadPhoto = async (path, file) => { const small = await shrinkImage(file); return supabase.storage.from('profile-media').upload(path, small, { contentType: small.type, cacheControl: LONG }); };
export const createSessionMediaPost = (userId, sm, path, file, kind, ref) => supabase.from('profile_posts').insert({ user_id: userId, module_key: sm.category, media_path: path, media_type: file.type.startsWith('video/') ? 'video' : 'image', caption: '', published: sm.publish, source: 'session', session_kind: kind, session_ref: ref || null });
