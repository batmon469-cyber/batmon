// Componente único de "Volver" y "Cerrar": su dibujo vive solo aquí; su tamaño, en styles/00-tokens.css.
import { esc } from '../../supabase.js';

const ARROW = '<svg viewBox="0 0 24 24"><path d="M21 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H21z"/></svg>';

/** Interior del botón (flecha + texto). `icon` permite otro dibujo para la flecha. */
export const backContent = (label, icon = ARROW) => `<span class="animated-back-sweep" aria-hidden="true">${icon}</span><span class="animated-back-label">${label}</span>`;

/** Botón "Cerrar" de ventanas y visores. */
export const closeButton = (attrs = 'data-close', cls = '') => `<button type="button" class="animated-back animated-back-compact close-btn${cls ? ` ${cls}` : ''}" ${attrs}>${backContent('Cerrar')}</button>`;

/** Botón "Volver" como texto HTML. */
export const backButton = (label, attrs = '', cls = '', icon = ARROW) => `<button type="button" class="${cls ? `${cls} ` : ''}animated-back animated-back-compact" ${attrs}>${backContent(esc(label), icon)}</button>`;

/** Convierte un botón existente en "Volver". */
export function decorateBackButton(button, label = button.textContent.replace(/^\s*←\s*/, ''), compact = false) {
  if (!button) return;
  button.classList.add('animated-back');
  button.classList.toggle('animated-back-compact', compact);
  button.innerHTML = backContent(esc(label));
}
