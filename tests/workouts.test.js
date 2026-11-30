// Reglas de las sesiones de Pliometría y Gimnasio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { IDLE_LIMIT_MS, latestSetsByExercise, mergeWeekItems, resumeClock } from '../src/app/core/workouts.js';

test('«Antes» usa solo la última sesión de cada ejercicio, en orden de serie', () => {
  const last = latestSetsByExercise([
    { performed_on: '2026-11-29', workout_sets: [{ exercise_id: 'a', set_no: 2, reps: 8 }, { exercise_id: 'a', set_no: 1, reps: 10 }] },
    { performed_on: '2026-11-20', workout_sets: [{ exercise_id: 'a', set_no: 3, reps: 99 }, { exercise_id: 'b', set_no: 1, reps: 5 }] },
  ]);
  assert.deepEqual(last.a.map((s) => s.reps), [10, 8]);
  assert.equal(last.b[0].date, '2026-11-20');
});

test('la duración no cuenta los ratos largos con la sesión cerrada', () => {
  const session = { startedAt: 1000, seenAt: 600000 };
  resumeClock(session, 600000 + 60000);
  assert.equal(session.startedAt, 1000);
  resumeClock(session, session.seenAt + IDLE_LIMIT_MS + 1000);
  assert.equal(session.startedAt, 1000 + IDLE_LIMIT_MS + 1000);
});

test('la semana nueva del plan respeta los pesos y repeticiones cambiados a mano', () => {
  const week = (n, reps) => [{ exercise_id: 'a', target_sets: n, rest_sec: 75, targets: {}, sets: Array.from({ length: n }, () => ({ weight_kg: '', reps })) }];
  const mine = [{ exercise_id: 'a', target_sets: 2, rest_sec: 120, sets: [{ weight_kg: 10, reps: 6 }, { weight_kg: 12, reps: 4 }] }];
  const [out] = mergeWeekItems(mine, week(2, 6), week(3, 6));
  assert.equal(out.target_sets, 3);
  assert.deepEqual(out.sets, [{ weight_kg: 10, reps: 6 }, { weight_kg: 12, reps: 4 }, { weight_kg: 12, reps: 4 }]);
  assert.equal(out.rest_sec, 120);
  const [untouched] = mergeWeekItems(week(2, 6), week(2, 6), week(4, 8));
  assert.deepEqual([untouched.target_sets, untouched.sets[0].reps, untouched.rest_sec], [4, 8, 75]);
});
