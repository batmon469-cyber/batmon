import { closeButton } from '../../core/common.js';
import { openSheet } from '../../ui/sheet.js';
import { TIERS, rankIcon } from '../../core/ranks.js';

const escHtml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Ventana con la explicación de los rangos (se abre al tocar el icono del perfil). */
export function openRankInfo(rank, account = 0, challenges = 0) {
  const modal = openSheet(`<div class="sheet-h"><h2>Rangos</h2>${closeButton()}</div>
    <div class="rank-info__me"><img src="${rank.iconBig}" alt=""><div><b>${escHtml(rank.name)}</b><p class="muted">${rank.points} logros${rank.next ? ` · faltan ${rank.missing} para ${escHtml(rank.nextName)}` : ' · rango máximo'}</p><small class="muted">Cuenta: ${account} · Retos: ${challenges}</small></div></div>
    <p><b>¿Qué son los logros?</b> Son la moneda para subir de rango. Se ganan con los logros de tu cuenta (bronce +10, plata +25, oro +60) y completando retos del club.</p>
    <p><b>¿Cómo subo?</b> Entrena con constancia en Running, Ciclismo, Natación, Pliometría y Fuerza, comparte tus entrenamientos y completa retos.</p>
    <p><b>¿Es justo?</b> Sí: el rango no depende de tu físico, peso ni medidas, solo de tu constancia y esfuerzo registrado.</p>
    <div class="rank-info__ladder">${TIERS.map((t) => `<span class="${t.key === rank.tier.key ? 'on' : ''}"><img src="${rankIcon(t, 1)}" alt="" loading="lazy"><small>${t.name}</small><em>${t.start}+</em></span>`).join('')}</div>`, { className: 'rank-info', tag: 'section', dialog: true, label: 'Rangos' });
}
