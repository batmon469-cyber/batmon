// Consultas a Supabase del alquiler de la app. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';

/** null si la migración 0035 todavía no está aplicada (la app sigue como siempre). */
export async function appStatus() {
  try {
    const { data, error } = await supabase.rpc('app_status');
    return !error && data?.mode ? data : null;
  } catch { return null; }
}
export async function isSuperAdmin() {
  try {
    const { data, error } = await supabase.rpc('is_super_admin');
    return !error && data === true;
  } catch { return false; }
}

export const listAppPlans = () => supabase.from('app_plans').select('*').order('months');
export const saveAppPlan = (row) => (row.id ? supabase.from('app_plans').update(row).eq('id', row.id) : supabase.from('app_plans').insert(row));
export const deleteAppPlan = (id) => supabase.from('app_plans').delete().eq('id', id);

export const listAppPayments = () => supabase.from('app_payments').select('*').order('created_at', { ascending: false });
export const submitAppPayment = (planId, method, proof = null) => supabase.rpc('submit_app_payment', { p_plan: planId, p_method: method, p_proof: proof });
export const reviewAppPayment = (id, approve) => supabase.rpc('review_app_payment', { p_id: id, p_approve: approve });
export const deleteAppPayment = (id) => supabase.from('app_payments').delete().eq('id', id);
export const uploadAppReceipt = (path, file) => supabase.storage.from('app-receipts').upload(path, file, { contentType: file.type });
/** Anota, aprueba o corrige un pago (migración 0036). Solo el dueño. */
export const saveAppPayment = (values) => supabase.rpc('save_app_payment', values);
export const removeAppReceipts = (paths) => supabase.storage.from('app-receipts').remove(paths);
export const signedAppReceipt = (path) => supabase.storage.from('app-receipts').createSignedUrl(path, 3600);

export const updateBilling = (changes) => supabase.from('app_billing').update({ ...changes, updated_at: new Date().toISOString() }).eq('id', 1);

export const listAppQrs = () => supabase.from('app_qrs').select('*').order('expires_on', { ascending: false });
export const createAppQr = (row) => supabase.from('app_qrs').insert(row);
export const updateAppQr = (id, changes) => supabase.from('app_qrs').update(changes).eq('id', id);
export const deleteAppQr = (id) => supabase.from('app_qrs').delete().eq('id', id);
export const uploadAppQrImage = (blob, path) => supabase.storage.from('app-qr').upload(path, blob, { contentType: 'image/png' });
export const removeAppQrImages = (paths) => supabase.storage.from('app-qr').remove(paths);
export const appQrPublicUrl = (path) => supabase.storage.from('app-qr').getPublicUrl(path).data.publicUrl;
