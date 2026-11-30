// Cálculos de una carrera a partir de sus puntos GPS: tramos, parciales, desnivel y mejores marcas.
import { distanceBetween } from '../../core/geo.js';

export function routeSegments(activity) {
  if (Array.isArray(activity?.route_segments) && activity.route_segments.length) return activity.route_segments;
  if (Array.isArray(activity?.route_points) && activity.route_points.length) return [activity.route_points];
  return [];
}

export function splitRuns(points) {
  const segments = Array.isArray(points?.[0]) ? points : [points || []];
  const splits = []; let distance = 0, seconds = 0, lapDistance = 0, lapSeconds = 0, index = 1;
  for (const seg of segments) for (let i = 1; i < seg.length; i++) {
    const a = seg[i - 1], b = seg[i], step = distanceBetween(a,b);
    const elapsed = Math.max(0, (b.at-a.at)/1000);
    if (!Number.isFinite(step) || !Number.isFinite(elapsed) || step < 2 || step > 250 || elapsed <= 0) continue;
    let remain = step, timeRemain = elapsed;
    while (remain > 0) {
      const target = 1000 - lapDistance, part = Math.min(remain, target), partTime = elapsed * part / step;
      distance += part; seconds += partTime; lapDistance += part; lapSeconds += partTime; remain -= part; timeRemain -= partTime;
      if (lapDistance >= 999.99) { splits.push({ km: index++, distance_m: 1000, seconds: lapSeconds }); lapDistance = 0; lapSeconds = 0; }
    }
  }
  if (lapDistance >= 80) splits.push({ km: 'Final', distance_m: lapDistance, seconds: lapSeconds });
  return { splits, distance_m: distance, moving_sec: seconds };
}

/** Desnivel positivo. La altitud del GPS salta varios metros: se promedia y solo cuentan subidas de 4 m o más. */
export function elevationGain(segments) {
  const groups = Array.isArray(segments?.[0]) ? segments : [segments || []];
  let samples = 0, total = 0;
  for (const segment of groups) {
    const raw = segment.map((p) => p.elevation).filter(Number.isFinite);
    samples += raw.length;
    const soft = raw.map((_, i) => { const near = raw.slice(Math.max(0, i - 7), i + 8); return near.reduce((a, b) => a + b, 0) / near.length; });
    let base = soft[0];
    for (const value of soft) {
      if (value - base >= 4) { total += value - base; base = value; }
      else if (base - value >= 4) base = value;
    }
  }
  return samples >= 6 ? Math.round(total) : null;
}

/** Tramos que se estimaron por falta de señal: de qué punto a qué punto, cuántos metros y en qué kilómetro. */
export function estimatedStretches(segments = []) {
  const list = [];
  let covered = 0;
  for (const segment of segments) {
    if (!segment?.length) continue;
    const length = segment.reduce((n, p, i) => n + (i ? distanceBetween(segment[i - 1], p) : 0), 0);
    if (!segment[0].est) { covered += length; continue; }
    const from = segment[0], to = segment.at(-1), meters = Number.isFinite(from.m) ? from.m : Math.round(length);
    list.push({ from, to, meters, seconds: Math.max(0, Math.round((to.at - from.at) / 1000)), from_km: covered / 1000, to_km: (covered + meters) / 1000 });
    covered += meters;
  }
  return list;
}

export function bestSplit(list, targetKm){let best=null;for(const activity of list){for(const segment of routeSegments(activity)){if(segment.length<2||segment[0].est)continue;   /* un récord no puede salir de un tramo estimado */const distances=[0];for(let i=1;i<segment.length;i++){const step=distanceBetween(segment[i-1],segment[i]),sec=(segment[i].at-segment[i-1].at)/1000;distances.push(distances.at(-1)+(step>=2&&step<=250&&sec>0&&step/sec<=12?step:0));}for(let i=0;i<segment.length;i++){const target=distances[i]+targetKm*1000;let j=i+1;while(j<segment.length&&distances[j]<target)j++;if(j>=segment.length)continue;const span=distances[j]-distances[j-1];if(span<=0)continue;const fraction=(target-distances[j-1])/span,endAt=segment[j-1].at+(segment[j].at-segment[j-1].at)*fraction,seconds=(endAt-segment[i].at)/1000;if(seconds>0&&(!best||seconds<best.seconds))best={seconds,date:activity.performed_on};}}}return best;}
