// Consultas a Supabase de core/social. Las pantallas piden datos aquí; no usan el cliente.
import { fetchAll } from '../paging.js';
import { supabase } from '../../../supabase.js';

export const acceptedFriends = (userId) => supabase.from('friendships')
    .select('requester,addressee,status').eq('status','accepted')
    .or(`requester.eq.${userId},addressee.eq.${userId}`);
export const commentLikes = (kind, ids) => fetchAll(() => supabase.from('comment_likes').select('comment_id,user_id').eq('kind',kind).in('comment_id',ids).order('comment_id').order('user_id'));
export const likeComment = (kind, id) => supabase.from('comment_likes').insert({ kind: kind, comment_id: id });
export const unlikeComment = (kind, userId, id) => supabase.from('comment_likes').delete().eq('kind',kind).eq('comment_id',id).eq('user_id',userId);
export const closeFriends = () => supabase.from('close_friends').select('friend');
export const friendEdges = (userId) => supabase.from('friendships').select('id,requester,addressee,status,created_at').or(`requester.eq.${userId},addressee.eq.${userId}`);
export const removeCloseFriend = (userId, id) => supabase.from('close_friends').delete().eq('owner',userId).eq('friend',id);
export const addCloseFriend = (id) => supabase.from('close_friends').insert({friend:id});
export const sendFriendRequest = (userId, personId) => supabase.from('friendships').insert({requester:userId,addressee:personId,status:'pending'});
export const acceptFriendRequest = (edgeId, userId) => supabase.from('friendships').update({status:'accepted'}).eq('id',edgeId).eq('addressee',userId);
export const removeFriendship = (edgeId) => supabase.from('friendships').delete().eq('id',edgeId);
