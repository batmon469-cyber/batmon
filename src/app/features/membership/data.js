// Consultas a Supabase de features/membership. Las pantallas piden datos aquí; no usan el cliente.
import { shrinkImage } from '../../core/media/shrink.js';
import { supabase } from '../../../supabase.js';
import { monthStart } from '../../core/common.js';

export const myMemberships = (userId) => supabase.from('memberships').select('*').eq('user_id', userId).order('period', { ascending: false }).order('created_at', { ascending: false });
export const uploadReceipt = async (path, file) => supabase.storage.from('receipts').upload(path, await shrinkImage(file, 1600, 0.82)); // el comprobante debe poder leerse
export const createQrPayment = (path) => supabase.from('memberships').insert({period:monthStart(),payment_method:'qr',proof_path:path});
export const createCashPayment = () => supabase.from('memberships').insert({period:monthStart(),payment_method:'cash'});
