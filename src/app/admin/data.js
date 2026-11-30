// Consultas a Supabase de admin. Las pantallas piden datos aquí; no usan el cliente.
import { fetchAll } from '../core/paging.js';
import { cachedSign, forgetSigned } from '../core/media/signed.js';
import { shrinkImage } from '../core/media/shrink.js';
import { supabase } from '../../supabase.js';

export const uploadExerciseImage = async (path, file) => { const small = await shrinkImage(file, 1000); return supabase.storage.from('exercise-media').upload(path, small, { contentType: small.type, upsert: false, cacheControl: '31536000' }); };
export const exerciseImagePublicUrl = (path) => supabase.storage.from('exercise-media').getPublicUrl(path).data.publicUrl;
export const removeExerciseImage = (path) => supabase.storage.from('exercise-media').remove([path]);
export const listExercises = () => fetchAll(() => supabase.from('exercises').select('*').order('name').order('id'));
export const createExercise = (category, adminId, fields) => supabase.from('exercises').insert({ id: 'custom-' + crypto.randomUUID(), category: category, source: 'custom', created_by: adminId, ...fields });
export const updateExercise = (id, fields) => supabase.from('exercises').update(fields).eq('id', id);
export const deleteExercise = (id) => supabase.from('exercises').delete().eq('id', id);
export const createExercises = (rows) => supabase.from('exercises').insert(rows);
export const listEvents = () => supabase.from('events').select('*').order('event_date', { ascending: true });
export const listEventRsvps = () => fetchAll(() => supabase.from('event_rsvps').select('*, profiles(id, full_name, carnet_number)').order('id'));
export const listProfileNames = () => fetchAll(() => supabase.from('profiles').select('id, full_name').order('id'));
export const signedEventImage = (path) => cachedSign(`event-media/${path}`, 3600, (life) => supabase.storage.from('event-media').createSignedUrl(path, life));
export const uploadEventImage = async (path, file) => { forgetSigned(`event-media/${path}`); return supabase.storage.from('event-media').upload(path, await shrinkImage(file), { upsert: true }); };
export const updateEvent = (id, row) => supabase.from('events').update(row).eq('id', id);
export const createEvent = (row) => supabase.from('events').insert(row).select().single();
export const createEventNotifications = (notifs) => supabase.from('event_notifications').insert(notifs);
export const sendEventReminder = (title, eventId, target, customMsg) => supabase.rpc('send_event_reminder', {
        p_event_id: eventId,
        p_target: target,
        p_message: customMsg || `Recordatorio: ${title}`,
      });
export const removeEventImage = (path) => supabase.storage.from('event-media').remove([path]);
export const deleteEvent = (id) => supabase.from('events').delete().eq('id', id);
export const saveThemePolicy = (policy, adminId) => supabase.from('site_settings').upsert({ id: true, theme_policy: policy, updated_by: adminId, updated_at: new Date().toISOString() }, { onConflict: 'id' });
export const saveAppModule = (moduleKey, enabled, adminId) => supabase.from('app_modules').upsert({ module_key: moduleKey, enabled: enabled, updated_by: adminId, updated_at: new Date().toISOString() }, { onConflict: 'module_key' });
export const updateMembership = (month, method, approvedAt, adminId, id, st, x) => supabase.from('memberships').update({ period: month + '-01', payment_method: method, status: st, approved_at: st === 'approved' ? (approvedAt || new Date().toISOString()) : null, approved_by: st === 'approved' ? (x.approved_by || adminId) : null }).eq('id', id);
export const deleteMembership = (id) => supabase.from('memberships').delete().eq('id', id);
export const setMembershipStatus = (status, adminId, id) => supabase.from('memberships').update({ status: status, approved_at: status === 'approved' ? new Date().toISOString() : null, approved_by: status === 'approved' ? adminId : null }).eq('id', id);
export const signedReceipt = (path) => supabase.storage.from('receipts').createSignedUrl(path, 3600);
export const listMemberships = () => fetchAll(() => supabase.from('memberships').select('*').order('created_at', { ascending: false }).order('id'));
export const memberOverview = () => fetchAll(() => supabase.rpc('admin_member_overview'));
export const setStaffPermissions = (userId, perms) => supabase.rpc('admin_set_permissions', { target: userId, perms });
export const setRole = (userId, role) => supabase.rpc('admin_set_role', { target: userId, new_role: role });
export const userActivities = (userId) => fetchAll(() => supabase.from('activities').select('id,discipline,run_type,distance_km,duration_min,performed_on,activity_photos').eq('user_id', userId).order('performed_on', { ascending: false }).order('id'));
export const userWorkouts = (userId) => fetchAll(() => supabase.from('workouts').select('*, workout_sets(id)').eq('user_id', userId).order('performed_on', { ascending: false }).order('id'));
export const userMemberships = (userId) => supabase.from('memberships').select('*').eq('user_id', userId).order('period', { ascending: false }).order('created_at', { ascending: false });
export const setAccess = (userId, override, until) => supabase.rpc('admin_set_access', { target: userId, p_override: override, p_until: until });
// Tras borrar un registro se quita su tarjeta del Club y las fotos sin uso (función de la migración 0038).
async function releaseShare(result, sourceId, photos = []) {
  if (result.error) return result;
  const { data, error } = await supabase.rpc('admin_release_share', { p_source: sourceId, p_photos: photos || [] });
  if (error) return { ...result, cleanupError: error };
  const removed = data?.length ? await removeFiles('profile-media', data) : { error: null };
  return { ...result, cleanupError: removed.error };
}
export const deleteActivity = async (id, photos) => releaseShare(await supabase.from('activities').delete().eq('id', id), id, photos);
export const deleteWorkout = async (id) => releaseShare(await supabase.from('workouts').delete().eq('id', id), id);
export const saveUserModule = (userId, moduleKey, enabled, adminId) => supabase.from('profile_modules').upsert({ user_id: userId, module_key: moduleKey, enabled: enabled, updated_by: adminId, updated_at: new Date().toISOString() }, { onConflict: 'user_id,module_key' });
/** Rutas de todos los archivos de una carpeta, incluidas las subcarpetas. Devuelve { paths, error }. */
export async function listUserFiles(folder, bucket) {
  const paths = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(bucket).list(folder, { limit: 1000, offset });
    if (error) return { paths, error };
    for (const item of data) {
      if (item.id) { paths.push(`${folder}/${item.name}`); continue; }
      const sub = await listUserFiles(`${folder}/${item.name}`, bucket); // sin id = es una carpeta
      if (sub.error) return { paths, error: sub.error };
      paths.push(...sub.paths);
    }
    if (data.length < 1000) return { paths, error: null };
  }
}
export const removeFiles = (bucket, paths) => supabase.storage.from(bucket).remove(paths);
export const resetPassword = (userId, password) => supabase.functions.invoke('account-recovery', { body: { action: 'reset', user_id: userId, new_password: password } });
export const deleteUser = (userId) => supabase.rpc('admin_delete_user', { target: userId });
export const listChallenges = () => supabase.from('club_challenges').select('*').order('starts_on', { ascending: false });
export const updateChallenge = (payload, id) => supabase.from('club_challenges').update(payload).eq('id', id);
export const createChallenge = (adminId, payload) => supabase.from('club_challenges').insert({ ...payload, created_by: adminId });
export const deleteChallenge = (id) => supabase.from('club_challenges').delete().eq('id', id);
export const uploadQrImage = (blob, path) => supabase.storage.from('payment-qr').upload(path, blob, { contentType: 'image/png' });
export const savePaymentQr = (expiresOn, animation, animationOn, path) => supabase.from('payment_qr').upsert({ id: 1, image_path: path, expires_on: expiresOn, animation: animation, animation_on: animationOn, updated_at: new Date().toISOString() });
export const removeQrImages = (paths) => supabase.storage.from('payment-qr').remove(paths);
