// Consultas a Supabase de features/profile. Las pantallas piden datos aquí; no usan el cliente.
import { myId } from '../../core/session/data.js';
import { supabase } from '../../../supabase.js';
import { fetchAll } from '../../core/paging.js';

export const profileActivities = async () => { const id = await myId(); return fetchAll(() => supabase.from('activities').select('discipline,distance_km,duration_min,performed_on').eq('user_id', id).order('performed_on', { ascending: false }).order('id')); };
export const profileWorkouts = async () => { const id = await myId(); return fetchAll(() => supabase.from('workouts').select('kind,performed_on,duration_min').eq('user_id', id).order('performed_on', { ascending: false }).order('id')); };
export const friendshipStatuses = (userId) => supabase.from('friendships').select('id,status,requester,addressee').or(`requester.eq.${userId},addressee.eq.${userId}`);
export const myPosts = (userId) => supabase.from('profile_posts').select('*').eq('user_id',userId).order('created_at',{ascending:false}).limit(150);
export const setMyUsername = (uname) => supabase.rpc('set_my_username',{p_username:uname});
export const createSessionPost = (userId, post, fields) => supabase.from('profile_posts').insert({ user_id: userId, media_path: post.media_path, media_type: post.media_type || 'image', source: 'session', session_kind: post.session_kind || null, session_ref: post.session_ref || null, ...fields });
export const updatePost = (postId, userId, fields) => supabase.from('profile_posts').update(fields).eq('id', postId).eq('user_id', userId);
export const deletePost = (postId, userId) => supabase.from('profile_posts').delete().eq('id', postId).eq('user_id', userId);
export const myMediaPosts = (userId) => supabase.from('profile_posts').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(120);
export const activityPhotos = async () => supabase.from('activities').select('id,discipline,activity_photos,performed_on').eq('user_id', await myId()).order('performed_on', { ascending: false }).limit(80);
export const createManualPost = (moduleKey, userId, path, file) => supabase.from('profile_posts').insert({ user_id: userId, module_key: moduleKey, media_path: path, media_type: file.type.startsWith('video/') ? 'video' : 'image', caption: '', published: false, source: 'manual' });
export const setProfilePrivacy = (next) => supabase.rpc('set_profile_privacy', { p: next });
export const publicProfile = (personId) => supabase.rpc('public_profile', { p_user: personId });
export const friendshipsOf = (me) => supabase.from('friendships').select('id,requester,addressee,status').or(`requester.eq.${me},addressee.eq.${me}`);
export const publicPosts = (personId, tab) => supabase.from('profile_posts').select('*').eq('user_id', personId).eq('media_type', tab === 'videos' ? 'video' : 'image').order('created_at', { ascending: false }).limit(60);
export const profileStats = (personId) => supabase.rpc('profile_stats', { p_user: personId });
export const notifyProfileView = (personId) => supabase.rpc('notify_profile_view', { p_target: personId }).then(() => {}, () => {});
