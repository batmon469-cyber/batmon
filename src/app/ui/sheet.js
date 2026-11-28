// Componente único de ventanas emergentes. Toda ventana nueva se abre desde aquí:
//
//   const m = openSheet(`<div class="sheet-h"><b>Título</b>${closeButton()}</div> …contenido…`);
//
// Ya viene con: fondo oscuro, cierre al tocar fuera y cierre con el botón "Cerrar" (data-close).
// Para cerrarla desde el código: m.remove().

/**
 * Fondo oscuro con el contenido tal cual.
 * @param {object} [options]
 * @param {string} [options.className] clase extra del fondo
 * @param {boolean|Function} [options.backdrop] true: tocar fuera la cierra; false: no; función: se llama en su lugar
 */
export function openOverlay(html, { className = '', backdrop = true } = {}) {
  const el = document.createElement('div');
  el.className = className ? `modal ${className}` : 'modal';
  el.innerHTML = html;
  if (backdrop) el.onclick = (e) => { if (e.target === el) (typeof backdrop === 'function' ? backdrop() : el.remove()); };
  el.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) el.remove(); });
  document.body.append(el);
  return el;
}

/**
 * Ventana estándar (hoja).
 * @param {object} [options] además de las de openOverlay
 * @param {string} [options.tag] etiqueta de la hoja
 * @param {string} [options.sheetClass] clase extra de la hoja
 * @param {boolean} [options.dialog] la anuncia como diálogo a los lectores de pantalla
 * @param {string} [options.label] nombre accesible (ya escapado)
 */
export function openSheet(html, { tag = 'div', sheetClass = '', dialog = false, label = '', ...overlay } = {}) {
  const cls = sheetClass ? `sheet ${sheetClass}` : 'sheet';
  const attrs = `${dialog ? ' role="dialog" aria-modal="true"' : ''}${label ? ` aria-label="${label}"` : ''}`;
  return openOverlay(`<${tag} class="${cls}"${attrs}>${html}</${tag}>`, overlay);
}
