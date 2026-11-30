// «Tramos estimados»: de qué punto a qué punto no hubo señal, cuántos metros se sumaron y en qué momento.
import { reverseStreet } from '../../core/route-tools.js';
import { fmt } from '../../core/common.js';
import { esc } from '../../core/dom.js';
import { estimatedStretches } from './run-metrics.js';

const clock = (at) => new Intl.DateTimeFormat('es-BO', { hour: '2-digit', minute: '2-digit' }).format(new Date(at));
const span = (sec) => (sec >= 60 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : `${sec} s`);
const coords = (p) => `${(+p.lat).toFixed(5)}, ${(+p.lon).toFixed(5)}`;

/** Tarjeta con la lista de tramos estimados; cadena vacía si toda la carrera tuvo señal. */
export function estimatesMarkup(segments) {
  const list = estimatedStretches(segments);
  if (!list.length) return '';
  const total = list.reduce((n, s) => n + s.meters, 0);
  return `<details class="card run-splits run-estimates" open><summary>Tramos estimados (${list.length}) · ${total} m sin señal</summary>${list.map((s, i) => `<div data-estimate="${i}">
    <span>${s.meters ? `Del km ${fmt(s.from_km, 2)} al km ${fmt(s.to_km, 2)}` : `En el km ${fmt(s.from_km, 2)}`}</span>
    <b>${s.meters ? `${s.meters} m estimados` : 'no suma distancia'}</b>
    <small>${clock(s.from.at)} – ${clock(s.to.at)} · ${span(s.seconds)} sin señal</small>
    <small><b>Desde:</b> <span data-from>${coords(s.from)}</span></small>
    <small><b>Hasta:</b> <span data-to>${coords(s.to)}</span></small>
  </div>`).join('')}<p class="muted">En el mapa aparecen con línea punteada.</p></details>`;
}

/** Cambia las coordenadas por el nombre de la calle cuando hay internet. */
export async function nameEstimates(root, segments) {
  const list = estimatedStretches(segments).slice(0, 8);
  for (const [i, stretch] of list.entries()) {
    const row = root.querySelector(`[data-estimate="${i}"]`);
    for (const [selector, point] of [['[data-from]', stretch.from], ['[data-to]', stretch.to]]) {
      const street = await reverseStreet(point.lat, point.lon);
      if (!row?.isConnected) return;
      if (street) row.querySelector(selector).innerHTML = `${esc(street)} <i>(${coords(point)})</i>`;
    }
  }
}
