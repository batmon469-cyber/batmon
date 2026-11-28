// Consultas a Supabase de core/qr. Las pantallas piden datos aquí; no usan el cliente.
import { supabase } from '../../../supabase.js';

export const paymentQrRow = () => supabase.from('payment_qr').select('image_path, expires_on, animation, animation_on').eq('id', 1).maybeSingle();
export const paymentQrPublicUrl = (path) => supabase.storage.from('payment-qr').getPublicUrl(path).data.publicUrl;
