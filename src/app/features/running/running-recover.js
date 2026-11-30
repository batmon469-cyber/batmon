// Rescata carreras guardadas en el teléfono por la versión anterior, que cortaba la ruta con cada
// lectura mala del GPS y por eso no sumaba esos metros aunque los puntos sí quedaban guardados.
import { distanceBetween } from '../../core/geo.js';

const MAX_GAP_MS = 45000;
const MAX_SPEED_MPS = 12;

/** { segments, meters } uniendo los puntos reales seguidos en el tiempo; los tramos estimados se respetan. */
export function rejoin(segments = []) {
  const estimated = segments.filter((s) => s[0]?.est);
  const real = segments.flat().filter((p) => !p.est).sort((a, b) => a.at - b.at);
  const joined = [];
  let meters = 0, anchor = null;
  for (const point of real) {
    const step = anchor ? distanceBetween(anchor, point) : 0;
    const seconds = anchor ? (point.at - anchor.at) / 1000 : 0;
    if (!anchor || point.at - anchor.at >= MAX_GAP_MS || step / Math.max(.2, seconds) > MAX_SPEED_MPS) {
      joined.push([point]); anchor = point; continue;
    }
    if (step < Math.max(2, Math.min((point.accuracy || 10) * .4, 8))) continue; // temblor del GPS
    joined.at(-1).push(point); meters += step; anchor = point;
  }
  return { segments: [...joined, ...estimated].sort((a, b) => a[0].at - b[0].at), meters };
}

/** Aplica el rescate una sola vez; solo cambia la carrera si aparecen más metros. Devuelve true si cambió algo. */
export function recoverState(state) {
  if (!state || state.v === 2) return false;
  state.v = 2;
  const { segments, meters } = rejoin(state.segments || []);
  const total = meters + (state.est_m || 0);
  if (total <= (state.distance_m || 0) + 20) return true;
  state.recovered_m = Math.round(total - (state.distance_m || 0));
  state.distance_m = total;
  state.segments = state.status === 'finished' ? segments : [...segments, []];
  return true;
}
