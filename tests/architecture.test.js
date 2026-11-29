// Guardas de arquitectura: si algo vuelve a copiarse o a quedar suelto, estas pruebas lo dicen.
// Se ejecutan con `npm run check`. La explicación de cada regla está en ARQUITECTURA.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from './lib/scope.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
const read = (file) => readFileSync(join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const files = walk('src');
const JS = files.filter((f) => f.endsWith('.js'));
const APP_JS = JS.filter((f) => f.startsWith('src/app/'));
const APP_CSS = files.filter((f) => f.startsWith('src/app/') && f.endsWith('.css'));
const TOKENS = 'src/app/styles/00-tokens.css';
const css = (file) => read(file).replace(/\/\*[\s\S]*?\*\//g, '');

/** Lista "archivo: coincidencia" de lo que no debería estar. */
const offenders = (list, regex, allowed = []) => list.filter((f) => !allowed.includes(f)).flatMap((f) => [...(f.endsWith('.css') ? css(f) : read(f)).matchAll(regex)].map((m) => `${f}: ${m[0]}`));

test('ningún módulo usa nombres sin declarar ni reasigna algo importado', () => {
  const problems = JS.flatMap((f) => {
    const r = analyze(read(f));
    return [...r.undefinedNames.map((n) => `${f}: "${n}" no está declarado ni importado`), ...r.importWrites.map((n) => `${f}: reasigna el import "${n}"`)];
  });
  assert.deepEqual(problems, []);
});

test('las ventanas se abren solo con ui/sheet.js', () => {
  assert.deepEqual(offenders(APP_JS, /className\s*=\s*['"`]modal\b|class=\\?"modal[ "]/g, ['src/app/ui/sheet.js']), []);
});

test('el botón Volver / Cerrar se dibuja solo en ui/back-button.js', () => {
  assert.deepEqual(offenders(APP_JS, /animated-back-sweep/g, ['src/app/ui/back-button.js']), []);
});

test('las variables de card, tipografía y color se definen solo en 00-tokens.css', () => {
  assert.deepEqual(offenders(APP_CSS, /--(card-(radius|surface|shadow[\w-]*|border-color|pad|gap)|font-(title|body)|radius-[\w-]+|control-radius|back-(height|icon|font|radius))\s*:/g, [TOKENS]), []);
});

test('no se escriben a mano valores que ya tienen variable', () => {
  assert.deepEqual(offenders(APP_CSS, /border-radius:\s*(8|10|12|14|16|18|20|99)px\s*(!important)?\s*(?=[;}])/g, [TOKENS]), [], 'usa var(--radius-…)');
  assert.deepEqual(offenders(APP_CSS, /font(-family)?:[^;}]*\b(Anton|Inter)\b[^;}]*/g, [TOKENS]), [], 'usa var(--font-title) o var(--font-body)');
  assert.deepEqual(offenders(APP_CSS, /#(a3162e|7d1226)(?![0-9a-f])/gi, [TOKENS]), [], 'usa var(--danger) o var(--danger-strong)');
});

test('cada hoja de styles/ está en app.css y en orden', () => {
  const imported = [...read('src/app/app.css').matchAll(/@import '\.\/styles\/([^']+)'/g)].map((m) => m[1]);
  const present = readdirSync(join(ROOT, 'src/app/styles')).filter((f) => f.endsWith('.css')).sort();
  assert.deepEqual(imported, present);
});

test('cada sección del panel tiene su pantalla', () => {
  const keys = [...read('src/app/admin/sections.js').matchAll(/^\s*\['([\w-]+)',/gm)].map((m) => m[1]);
  const pages = read('src/app/admin.js').match(/const PAGES = \{([^}]*)\}/)[1].split(',').map((s) => s.trim().split(':')[0]).filter(Boolean);
  assert.ok(keys.length > 0);
  assert.deepEqual([...pages].sort(), [...keys].sort());
});

test('las rutas de import apuntan a archivos que existen', () => {
  const broken = [...JS, ...APP_CSS].flatMap((f) => [...read(f).matchAll(/(?:from\s*|import\s*\(?\s*|@import\s+)['"](\.{1,2}\/[^'"]+)['"]/g)].filter((m) => !existsSync(join(ROOT, dirname(f), m[1]))).map((m) => `${f}: ${m[1]}`));
  assert.deepEqual(broken, []);
});

/** Rutas a las que apunta cada import de un módulo, ya resueltas desde la raíz. */
const targets = (f) => [...read(f).matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => posix.join(posix.dirname(f), m[1]));
const featureOf = (f) => f.match(/^src\/app\/features\/([\w-]+)\//)?.[1];

test('solo los data.js hablan con Supabase', () => {
  const direct = APP_JS.filter((f) => !f.endsWith('/data.js')).flatMap((f) => targets(f).filter((t) => t === 'src/supabase.js').map(() => `${f}: pide los datos a un data.js`));
  assert.deepEqual(direct, []);
});

test('una feature no importa archivos de otra: lo compartido pasa por core/ o ui/', () => {
  const crossed = APP_JS.filter(featureOf).flatMap((f) => targets(f).filter((t) => featureOf(t) && featureOf(t) !== featureOf(f)).map((t) => `${f} → ${t}`));
  assert.deepEqual(crossed, []);
});

test('core/, ui/ y el panel no dependen de ninguna feature', () => {
  const upward = APP_JS.filter((f) => /^src\/app\/(core|ui|admin)\//.test(f)).flatMap((f) => targets(f).filter(featureOf).map((t) => `${f} → ${t}`));
  assert.deepEqual(upward, []);
});

// Los archivos no deben seguir creciendo. Los grandes que ya existían tienen su tope actual: solo puede bajar.
test('ningún archivo nuevo pasa de 400 líneas', () => {
  const CEILING = { 'src/app/features/plyo/ui.js': 1070, 'src/app/features/running/ui.js': 850, 'src/complex-carousel.js': 500 };
  const long = JS.map((f) => [f, read(f).split('\n').length]).filter(([f, n]) => n > (CEILING[f] || 400)).map(([f, n]) => `${f}: ${n} líneas`);
  assert.deepEqual(long, [], 'divide el archivo por pantalla o responsabilidad');
});

test('las consultas personales filtran por usuario (el equipo del club puede leer los datos de todos)', () => {
  const personal = ['recentActivities', 'recentWorkouts', 'monthMemberships', 'profileActivities', 'profileWorkouts', 'activityPhotos', 'runActivities', 'disciplineActivities', 'otherPlyoWorkouts', 'recentPlyoWorkouts', 'plyoHistory', 'recentTrainingWorkouts', 'trainingHistory'];
  const lines = APP_JS.filter((f) => f.endsWith('/data.js')).flatMap((f) => read(f).split('\n'));
  assert.deepEqual(personal.filter((name) => !lines.some((l) => l.startsWith(`export const ${name} =`) && l.includes(".eq('user_id'"))), []);
});
