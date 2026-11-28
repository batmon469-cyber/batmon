import { closeButton } from '../core/common.js';
import { openOverlay } from './sheet.js';
import { esc } from '../core/dom.js';

export const initialsOf = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((x) => x[0] || '').join('').toUpperCase() || 'BC';

/** <img> de avatar (los enlaces de Google exigen no enviar referrer). */
export const avatarImg = (src, alt = '') => `<img src="${esc(src)}" alt="${esc(alt)}" referrerpolicy="no-referrer" loading="lazy">`;

/** Visor grande de la foto, como en Instagram. */
export function openPhotoViewer(src, name = '') {
  if (!src) return;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { modal.remove(); document.removeEventListener('keydown', onKey); };
  const modal = openOverlay(`<section class="photo-viewer__box" role="dialog" aria-modal="true" aria-label="Foto de ${esc(name)}">${closeButton('', 'photo-viewer__close')}<img src="${esc(src)}" alt="Foto de ${esc(name)}" referrerpolicy="no-referrer">${name ? `<p>${esc(name)}</p>` : ''}</section>`, { className: 'photo-viewer', backdrop: false });
  modal.onclick = (e) => { if (e.target === modal || e.target.closest('.photo-viewer__close')) close(); };
  document.addEventListener('keydown', onKey);
  modal.querySelector('.photo-viewer__close').focus();
}
