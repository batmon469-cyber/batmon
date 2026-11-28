// Consultas a Supabase de core/notifications. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';

export const markEventNotificationsRead = (userId) => supabase.from('event_notifications').update({ is_read: true }).eq('user_id', userId).eq('is_read', false).then(() => {}, () => {});
export const unreadEventCount = (userId) => supabase.from('event_notifications').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('is_read', false);
export const unreadUserCount = () => supabase.from('user_notifications').select('id',{count:'exact',head:true}).eq('is_read',false);
