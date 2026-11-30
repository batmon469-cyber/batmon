// Memoria corta de las lecturas: menos peticiones sin mostrar datos viejos tras un cambio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cachedFetch } from '../src/app/core/http-cache.js';

const API = 'https://x.supabase.co';
const setup = (status = 200) => {
  let calls = 0, time = 0;
  const get = cachedFetch(async () => new Response(String(++calls), { status }), { ttl: 1000, catalogTtl: 5000, now: () => time });
  const read = async (path, init) => (await get(API + path, init)).text();
  return { read, wait: (ms) => { time += ms; }, calls: () => calls };
};

test('la misma lectura se reutiliza hasta que vence', async () => {
  const { read, wait } = setup();
  assert.equal(await read('/rest/v1/events?select=*'), '1');
  assert.equal(await read('/rest/v1/events?select=*'), '1');
  wait(1001);
  assert.equal(await read('/rest/v1/events?select=*'), '2');
});

test('dos peticiones iguales a la vez hacen un solo viaje', async () => {
  const { read, calls } = setup();
  await Promise.all([read('/rest/v1/events'), read('/rest/v1/events')]);
  assert.equal(calls(), 1);
});

test('cada persona y cada tramo de la lista tienen su propia memoria', async () => {
  const { read, calls } = setup();
  await read('/rest/v1/activities', { headers: { Authorization: 'a' } });
  await read('/rest/v1/activities', { headers: { Authorization: 'b' } });
  await read('/rest/v1/activities', { headers: { Authorization: 'b', Range: '1000-1999' } });
  assert.equal(calls(), 3);
});

test('guardar algo vacía la memoria; consultar el estado o pedir una foto, no', async () => {
  const { read } = setup();
  const first = await read('/rest/v1/events');
  await read('/rest/v1/rpc/app_status', { method: 'POST' });
  await read('/storage/v1/object/sign/profile-media/a.jpg', { method: 'POST' });
  await read('/auth/v1/token?grant_type=refresh_token', { method: 'POST' });
  assert.equal(await read('/rest/v1/events'), first);
  await read('/rest/v1/activities', { method: 'POST' });
  assert.notEqual(await read('/rest/v1/events'), first);
});

test('los errores y lo que no es la base de datos no se recuerdan', async () => {
  const failing = setup(500);
  await failing.read('/rest/v1/events');
  await failing.read('/rest/v1/events');
  assert.equal(failing.calls(), 2);
  const auth = setup();
  await auth.read('/auth/v1/user');
  await auth.read('/auth/v1/user');
  assert.equal(auth.calls(), 2);
});

test('el catálogo de ejercicios dura más', async () => {
  const { read, wait } = setup();
  await read('/rest/v1/exercises?select=*');
  wait(4000);
  assert.equal(await read('/rest/v1/exercises?select=*'), '1');
});
