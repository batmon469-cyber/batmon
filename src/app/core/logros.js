import { TIER_POINTS, rankFor } from './ranks.js';
import { esc } from './dom.js';
import { ICON } from './icons.js';
import { fmt } from './common.js';

/* ───────────── Logros ───────────── */

const mondayKey = (iso) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); };

/** Logros de la cuenta, calculados con los datos reales del socio (sin tabla propia). */
export function computeLogros({ activities = [], workouts = [], shared = 0 }) {
  const runs = activities.filter((a) => a.discipline === 'running');
  const plyo = workouts.filter((w) => w.kind === 'plyometrics');
  const km = runs.reduce((n, a) => n + Number(a.distance_km || 0), 0);
  const maxKm = Math.max(0, ...runs.map((a) => Number(a.distance_km || 0)));
  const weeks = new Map();
  runs.forEach((a) => weeks.set(mondayKey(a.performed_on), (weeks.get(mondayKey(a.performed_on)) || 0) + 1));
  const bestWeek = Math.max(0, ...weeks.values());
  const days = [...new Set([...runs, ...workouts].map((x) => x.performed_on))].sort();
  let streak = 0, best = 0, prev = null;
  for (const d of days) {
    const gap = prev ? Math.round((new Date(`${d}T12:00:00`) - new Date(`${prev}T12:00:00`)) / 86400000) : 0;
    streak = prev && gap === 1 ? streak + 1 : 1; best = Math.max(best, streak); prev = d;
  }
  const list = [];
  const add = (id, title, desc, tier, have, need, unit = '') => list.push({ id, title, desc, tier, have: Math.min(have, need), need, unit, earned: have >= need });
  add('run1', 'Primer paso', 'Registra tu primera carrera', 'bronze', runs.length, 1);
  add('run10', 'Corredor constante', '10 carreras registradas', 'silver', runs.length, 10);
  add('run50', 'Fondista', '50 carreras registradas', 'gold', runs.length, 50);
  add('km25', '25 kilómetros', 'Acumula 25 km corriendo', 'bronze', km, 25, 'km');
  add('km100', '100 kilómetros', 'Acumula 100 km corriendo', 'silver', km, 100, 'km');
  add('km500', '500 kilómetros', 'Acumula 500 km corriendo', 'gold', km, 500, 'km');
  add('d5', 'Cinco mil', 'Una carrera de 5 km o más', 'bronze', maxKm, 5, 'km');
  add('d10', 'Diez mil', 'Una carrera de 10 km o más', 'silver', maxKm, 10, 'km');
  add('d21', 'Media maratón', 'Una carrera de 21 km o más', 'gold', maxKm, 21, 'km');
  add('week3', 'Semana activa', '3 carreras en una misma semana', 'bronze', bestWeek, 3);
  add('streak7', 'Racha de 7 días', 'Entrena 7 días seguidos', 'gold', best, 7);
  add('plyo1', 'Primer salto', 'Primera sesión de pliometría', 'bronze', plyo.length, 1);
  add('plyo10', 'Explosivo', '10 sesiones de pliometría', 'silver', plyo.length, 10);
  add('plyo30', 'Potencia total', '30 sesiones de pliometría', 'gold', plyo.length, 30);
  add('plyo100', 'Leyenda explosiva', '100 sesiones de pliometría', 'gold', plyo.length, 100);
  const bike = activities.filter((a) => a.discipline === 'cycling'), swim = activities.filter((a) => a.discipline === 'swimming'), gym = workouts.filter((w) => w.kind === 'training');
  const sum = (l) => l.reduce((n, a) => n + Number(a.distance_km || 0), 0);
  add('bike1', 'Primera pedalada', 'Registra tu primera salida en bici', 'bronze', bike.length, 1);
  add('bike100', 'Cien en bici', 'Acumula 100 km en bicicleta', 'silver', sum(bike), 100, 'km');
  add('bike500', 'Rutero', 'Acumula 500 km en bicicleta', 'gold', sum(bike), 500, 'km');
  add('swim1', 'Al agua', 'Registra tu primera sesión de natación', 'bronze', swim.length, 1);
  add('swim10', 'Diez kilómetros nadados', 'Acumula 10 km de natación', 'silver', sum(swim), 10, 'km');
  add('swim50', 'Delfín', 'Acumula 50 km de natación', 'gold', sum(swim), 50, 'km');
  add('gym1', 'Primera serie', 'Primer entrenamiento de fuerza', 'bronze', gym.length, 1);
  add('gym25', 'Hierro constante', '25 entrenamientos de fuerza', 'silver', gym.length, 25);
  add('gym100', 'Rutina de acero', '100 entrenamientos de fuerza', 'gold', gym.length, 100);
  add('multi', 'Atleta completo', 'Entrena running, pliometría y fuerza o bici/natación', 'silver', [runs.length, plyo.length, gym.length + bike.length + swim.length].filter((n) => n > 0).length, 3);
  add('share1', 'Compartido', 'Comparte tu primera actividad', 'bronze', shared, 1);
  add('share10', 'Referente del club', 'Comparte 10 actividades', 'silver', shared, 10);
  return list;
}

/** Total de logros (la moneda): logros de cuenta conseguidos + logros ganados en retos. */
export const logrosPoints = (list, challengePoints = 0) => list.filter((l) => l.earned).reduce((n, l) => n + (TIER_POINTS[l.tier] || 0), 0) + challengePoints;

export function logrosMarkup(list, extra = { points: 0, items: [] }, { whose = '' } = {}) {
  const done = list.filter((l) => l.earned).length, account = logrosPoints(list, 0), total = account + extra.points, rank = rankFor(total);
  const tone = `color-mix(in srgb, ${rank.tier.color} 52%, #000)`;
  const coin = (n) => `<span class="lg-pts"><img src="/logro-coin.webp" alt="" width="18" height="18">+${n}</span>`;
  const summary = `<section class="lg-sum" style="--tone:${tone}">
    <p class="lg-sum__who">${whose ? `Logros de ${esc(whose)}` : 'Tus logros'}</p>
    <div class="lg-sum__row"><img class="lg-sum__coin" src="/logro-coin.webp" alt="" width="44" height="44"><b class="lg-sum__n">${total}</b><span class="lg-sum__unit">${total === 1 ? 'moneda' : 'monedas'}</span><span class="lg-sum__rank"><img src="${rank.icon}" alt="" width="26" height="26">${esc(rank.name)}</span></div>
    <i class="lg-bar lg-bar--rank"><u style="width:${Math.max(3, Math.round(rank.progress * 100))}%"></u></i>
    <p class="lg-sum__next">${rank.next ? `${whose ? 'Faltan' : 'Te faltan'} <b>${rank.missing}</b> para ${esc(rank.nextName)}` : 'Rango máximo'}</p>
    <small>Cuenta: ${account} · Retos: ${extra.points}</small></section>`;
  const items = list.map((l) => `<article class="lg-item lg-item--${l.tier} ${l.earned ? 'is-earned' : ''}" title="${esc(l.desc)}"><span class="lg-ico">${ICON.trophy}</span><div class="lg-body"><b>${esc(l.title)}</b><small>${esc(l.desc)}</small>${l.earned ? '<em>Conseguido</em>' : `<i class="lg-bar"><u style="width:${Math.max(2, Math.round(l.have / l.need * 100))}%"></u></i><em>${fmt(l.have, l.unit ? 1 : 0)} / ${l.need}${l.unit ? ' ' + l.unit : ''}</em>`}</div>${coin(TIER_POINTS[l.tier])}</article>`).join('');
  const retos = extra.items.length ? `<section class="lg-list"><h3 class="lg-h">Retos completados</h3>${extra.items.map((r) => `<article class="lg-item is-earned"><span class="lg-ico">${ICON.trophy}</span><div class="lg-body"><b>${esc(r.title)}</b></div>${coin(r.reward)}</article>`).join('')}</section>` : '';
  return `${summary}<section class="lg-list"><h3 class="lg-h">Logros <small>${done} de ${list.length}</small></h3>${items}</section>${retos}`;
}

/** Logros de una sola actividad (se guardan al compartir y salen en la tarjeta). */
export function activityLogros({ kind, distanceKm = 0, durationMin = 0, previous = [] }) {
  const out = [];
  if (kind === 'running') {
    const before = previous.filter((a) => a.discipline === 'running');
    if (!before.length) out.push({ tier: 'gold', text: '¡Tu primera carrera registrada!' });
    const prevMax = Math.max(0, ...before.map((a) => Number(a.distance_km || 0)));
    if (before.length && distanceKm > prevMax) out.push({ tier: 'gold', text: '¡Tu carrera más larga hasta hoy!' });
    const pace = distanceKm >= 1 && durationMin > 0 ? durationMin / distanceKm : 0;
    const prevPaces = before.filter((a) => Number(a.distance_km) >= 1 && Number(a.duration_min) > 0).map((a) => a.duration_min / a.distance_km);
    if (pace && prevPaces.length && pace < Math.min(...prevPaces)) out.push({ tier: 'silver', text: '¡Tu ritmo medio más rápido!' });
    for (const k of [5, 10, 21]) if (distanceKm >= k && !before.some((a) => Number(a.distance_km) >= k)) out.push({ tier: 'bronze', text: `¡Tu primera carrera de ${k} km!` });
  } else if (kind === 'plyo') {
    const n = previous.filter((w) => w.kind === 'plyometrics').length + 1;
    if (n === 1) out.push({ tier: 'gold', text: '¡Tu primera sesión de pliometría!' });
    else if ([10, 25, 50, 100].includes(n)) out.push({ tier: 'silver', text: `¡Sesión ${n} de pliometría!` });
  }
  return out.slice(0, 3);
}
