// Consultas a Supabase de features/notifications. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';

export const friendEdgesByDate = (userId) => supabase.from('friendships').select('id,requester,addressee,status,created_at').or(`requester.eq.${userId},addressee.eq.${userId}`).order('created_at',{ascending:false});
export const friendPosts = (friendIds) => supabase.from('profile_posts').select('id,user_id,module_key,media_type,caption,created_at').in('user_id',friendIds).order('created_at',{ascending:false}).limit(30);
export const userNotifications = () => supabase.from('user_notifications').select('id,actor_id,kind,ref_id,payload,is_read,created_at').order('created_at',{ascending:false}).limit(60);
export const eventNotifications = (userId) => supabase.from('event_notifications').select('id,event_id,message,is_read,created_at,events(id,title,event_date)').eq('user_id',userId).order('created_at',{ascending:false}).limit(30);
export const markUserNotificationsRead = () => supabase.from('user_notifications').update({is_read:true}).eq('is_read',false).then(()=>{},()=>{});
