// Consultas a Supabase de core/media. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';

export const signedMediaUrl = (path, seconds) => supabase.storage.from('profile-media').createSignedUrl(path,seconds);
export const removeMedia = (paths) => supabase.storage.from('profile-media').remove(paths);
export const uploadMedia = (path, file) => supabase.storage.from('profile-media').upload(path, file, { contentType: file.type, upsert: false });
export const uploadPhoto = (path, file) => supabase.storage.from('profile-media').upload(path,file,{contentType:file.type});
export const createSessionMediaPost = (userId, sm, path, file, kind, ref) => supabase.from('profile_posts').insert({ user_id: userId, module_key: sm.category, media_path: path, media_type: file.type.startsWith('video/') ? 'video' : 'image', caption: '', published: sm.publish, source: 'session', session_kind: kind, session_ref: ref || null });
