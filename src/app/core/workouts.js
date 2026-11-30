// Reglas puras de las sesiones de Pliometría y Gimnasio (sin interfaz ni base de datos).
export const IDLE_LIMIT_MS = 30 * 60000;

/** Series de la última sesión en la que aparece cada ejercicio. `workouts` llega de la más nueva a la más vieja. */
export function latestSetsByExercise(workouts) {
  const out = {};
  (workouts || []).forEach((workout) => {
    const found = {};
    (workout.workout_sets || []).forEach((set) => { if (!out[set.exercise_id]) (found[set.exercise_id] ||= []).push({ ...set, date: workout.performed_on }); });
    Object.entries(found).forEach(([id, sets]) => { out[id] = sets.sort((a, b) => (a.position || 0) - (b.position || 0) || (a.set_no || 0) - (b.set_no || 0)); });
  });
  return out;
}

/**
 * Descuenta de la duración los ratos largos sin la sesión abierta. Se llama mientras se ve la sesión.
 * Devuelve true si conviene guardar el borrador.
 */
export function resumeClock(session, now = Date.now()) {
  const gap = session.seenAt ? now - session.seenAt : 0;
  if (gap > IDLE_LIMIT_MS && session.startedAt) session.startedAt += gap;
  if (session.seenAt && gap < 15000) return false;
  session.seenAt = now;
  return true;
}

const filled = (v) => v !== '' && v != null;

/**
 * Pasa a la semana nueva del plan guiado sin pisar lo que la persona cambió a mano.
 * `current` es la rutina guardada, `previous` lo que generó el plan la semana anterior y `next` lo de la nueva.
 */
export function mergeWeekItems(current, previous, next) {
  return next.map((item) => {
    const mine = (current || []).find((x) => x.exercise_id === item.exercise_id);
    if (!mine) return item;
    const old = (previous || []).find((x) => x.exercise_id === item.exercise_id);
    const own = mine.sets?.length ? mine.sets : Array.from({ length: mine.target_sets || item.sets.length }, () => ({ weight_kg: mine.targets?.weight_kg ?? '', reps: mine.targets?.reps ?? '' }));
    const length = old && own.length !== old.sets.length ? own.length : item.sets.length;
    let changedReps = false;
    const sets = Array.from({ length }, (_, i) => {
      const a = own[i] || own[own.length - 1], base = item.sets[i] || item.sets[item.sets.length - 1];
      const before = old ? (old.sets[i] || old.sets[old.sets.length - 1]).reps : null;
      const keepReps = Boolean(old) && filled(a.reps) && Number(a.reps) !== Number(before);
      changedReps ||= keepReps;
      return { weight_kg: filled(a.weight_kg) ? a.weight_kg : base.weight_kg, reps: keepReps ? a.reps : base.reps };
    });
    const targets = { ...item.targets };
    if (filled(sets[0].weight_kg)) targets.weight_kg = Number(sets[0].weight_kg);
    if (changedReps) targets.reps = Number(sets[0].reps);
    const out = { ...item, target_sets: length, sets, targets };
    if (old && filled(mine.rest_sec) && mine.rest_sec !== old.rest_sec) out.rest_sec = mine.rest_sec;
    if (mine.note) out.note = mine.note;
    if (mine.solo_reps) out.solo_reps = true;
    return out;
  });
}
