import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRunningTracker } from '../src/app/features/running/running-tracker.js';
import { distanceBetween } from '../src/app/core/geo.js';

const descriptors = {};
const saved = {};
const watches = new Map();
let nextWatch = 1;
let previous = {};

beforeEach(() => {
  for (const key of ['window', 'navigator', 'localStorage']) previous[key] = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { isSecureContext: true } });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => saved[k] ?? null, setItem: (k,v) => { saved[k] = v; }, removeItem: (k) => { delete saved[k]; } } });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { geolocation: {
    watchPosition: (success, error) => { const id = nextWatch++; watches.set(id, { success, error }); return id; },
    clearWatch: (id) => watches.delete(id),
  } } });
});

afterEach(() => {
  for (const id of watches.keys()) watches.delete(id);
  for (const key of ['window', 'navigator', 'localStorage']) {
    if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
    else delete globalThis[key];
  }
});

test('calcula distancia geográfica entre puntos GPS', () => {
  assert.ok(distanceBetween({ lat: 0, lon: 0 }, { lat: 0, lon: 0.001 }) > 110);
  assert.equal(distanceBetween({ lat: -19, lon: -65 }, { lat: -19, lon: -65 }), 0);
});

test('pausa, reanuda en un tramo separado y conserva la sesión local', () => {
  const tracker = createRunningTracker('runner-test');
  assert.equal(tracker.start(), true);
  const send = (point) => [...watches.values()].at(-1).success({ coords: { latitude: point.lat, longitude: point.lon, accuracy: point.accuracy ?? 5, altitude: null }, timestamp: point.at });
  send({ lat: -19, lon: -65, at: 100000 });
  send({ lat: -19, lon: -64.9999, at: 105000 });
  const distanceBeforePause = tracker.distanceKm();
  assert.ok(distanceBeforePause > 0.007 && distanceBeforePause < 0.012); // el suavizado recorta un poco el primer paso
  tracker.pause();
  assert.equal(watches.size, 0);
  tracker.resume();
  send({ lat: -19, lon: -64.9998, at: 110000 });
  send({ lat: -19, lon: -64.9997, at: 115000 });
  const result = tracker.finish();
  assert.equal(result.route_segments.length, 2);
  assert.ok(result.distance_km > distanceBeforePause * 1.9);
  assert.equal(createRunningTracker('another-user').state, null);
  tracker.discard();
  assert.equal(createRunningTracker('runner-test').state, null);
});

const feed = (point) => [...watches.values()].at(-1).success({ coords: { latitude: point.lat, longitude: point.lon, accuracy: point.accuracy ?? 5, altitude: null }, timestamp: point.at });
// Corredor hacia el este a ~2,1 m/s: una lectura por segundo.
const jog = (from, to, accuracy = () => 8) => { for (let s = from; s <= to; s++) feed({ lat: -19, lon: -65 + s * 0.00002, at: 100000 + s * 1000, accuracy: accuracy(s) }); };
const TRUE_KM = distanceBetween({ lat: -19, lon: -65 }, { lat: -19, lon: -65 + 600 * 0.00002 }) / 1000;
const near = (km) => assert.ok(Math.abs(km - TRUE_KM) < TRUE_KM * 0.08, `${km} km frente a ${TRUE_KM}`);

test('las lecturas malas intercaladas no hacen perder kilómetros', () => {
  const tracker = createRunningTracker('runner-weak');
  tracker.start();
  jog(0, 600, (s) => (s % 2 ? 120 : 12));
  const result = tracker.finish();
  assert.equal(result.route_segments.length, 1);
  near(result.distance_km);
  tracker.discard();
});

test('suma kilómetros con un GPS modesto (40 m de precisión)', () => {
  const tracker = createRunningTracker('runner-modest');
  tracker.start();
  jog(0, 600, () => 40);
  near(tracker.finish().distance_km);
  tracker.discard();
});

test('un corte corto sin lecturas se une y uno largo se estima aparte', () => {
  const tracker = createRunningTracker('runner-gaps');
  tracker.start();
  jog(0, 100);
  tracker.refresh();
  jog(130, 300);
  jog(500, 600);
  const result = tracker.finish();
  near(result.distance_km);
  assert.ok(result.estimated_m > 300);
  tracker.discard();
});

test('rescata los metros de una carrera guardada por la versión anterior sin perder la copia', () => {
  const segments = Array.from({ length: 121 }, (_, i) => [{ lat: -19, lon: -65 + i * 5 * 0.00002, at: 100000 + i * 5000, accuracy: 10 }]);
  localStorage.setItem('batmon_running_live_runner-old', JSON.stringify({ user_id: 'runner-old', started_at: 100000, segment_started_at: 100000, elapsed_before_pause: 600, distance_m: 0, segments, status: 'finished' }));
  const result = createRunningTracker('runner-old').finish();
  near(result.distance_km);
  assert.equal(result.duration_sec, 600);
  assert.equal(result.route_segments.length, 1);
  assert.ok(localStorage.getItem('batmon_running_live_runner-old_copia'));
  near(createRunningTracker('runner-old').distanceKm());
});

test('una carrera olvidada días en el teléfono sigue pudiendo guardarse', () => {
  localStorage.setItem('batmon_running_live_runner-days', JSON.stringify({ user_id: 'runner-days', started_at: 1, segment_started_at: 1, elapsed_before_pause: 900000, distance_m: 2000, segments: [], status: 'paused', v: 2 }));
  assert.ok(createRunningTracker('runner-days').finish().duration_sec / 60 < 5000);
});
