// Si el servicio está cortado por falta de pago, la página de inicio tampoco se muestra.
// Se pregunta con una petición simple para no cargar todo el cliente de Supabase en la portada.
export async function checkCorte() {
  const base = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!base || !key) return;
  try {
    const response = await fetch(`${base}/rest/v1/rpc/app_status`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}' });
    if (!response.ok || (await response.json())?.mode !== 'blocked') return; // sin la migración 0035 no pasa nada
  } catch { return; }
  const cover = document.createElement('div');
  cover.setAttribute('role', 'alertdialog');
  cover.setAttribute('aria-label', 'Página no disponible');
  cover.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:#0b0b0a;color:#fff;text-align:center;font-family:Inter,system-ui,sans-serif';
  cover.innerHTML = '<b style="font:400 clamp(34px,10vw,64px)/1.05 Anton,Impact,sans-serif;text-transform:uppercase">Batmon Crowd<br>no disponible</b><p style="max-width:340px;margin:0;color:#cfcfca;line-height:1.5">El servicio está suspendido por ahora. Vuelve pronto.</p><a href="/admin.html" style="color:#fff;font-size:13px">Soy administrador</a>';
  document.body.append(cover);
  document.documentElement.style.overflow = 'hidden';
}
