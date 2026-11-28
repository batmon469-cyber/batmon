import { logrosPoints, computeLogros } from './logros.js';
import { rankFor } from './ranks.js';
import { challengeLogros, reportChallengeDone, reportRank, sharedActivityCount } from './progress/data.js';

const safeGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

/** Reporta tu rango y los retos completados: la base de datos avisa a quienes te tienen en "mejores amigos". */
export async function reportProgress(ctx, activities = [], workouts = []) {
  try {
    const [shared, ch] = await Promise.all([
      sharedActivityCount(ctx.user.id),
      challengeLogros(),
    ]);
    const items = ch.data || [];
    const total = logrosPoints(computeLogros({ activities, workouts, shared: shared.count || 0 }), items.reduce((n, r) => n + (r.reward || 0), 0));
    const rank = rankFor(total).name, rankKey = `batmon_rank_reported_${ctx.user.id}`;
    if (safeGet(rankKey) !== rank) { const { error } = await reportRank(rank); if (!error) safeSet(rankKey, rank); }
    const seenKey = `batmon_challenges_reported_${ctx.user.id}`;
    let seen; try { seen = new Set(JSON.parse(safeGet(seenKey) || '[]')); } catch { seen = new Set(); }
    for (const r of items) if (!seen.has(r.challenge_id)) { const { error } = await reportChallengeDone(r.challenge_id); if (!error) seen.add(r.challenge_id); }
    safeSet(seenKey, JSON.stringify([...seen]));
  } catch { /* las notificaciones sociales no deben romper la app */ }
}
