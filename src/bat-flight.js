// Murciélago 3D que acompaña el scroll de la landing: vuela, cae en picada en Indumentaria y aterriza sobre su póster final.
import {
  AmbientLight, AnimationMixer, DirectionalLight, HemisphereLight, LoopRepeat, MathUtils, OrthographicCamera, Scene, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const MODEL_SPAN = 1.83;            // envergadura del modelo (unidades)
// Dónde está el murciélago impreso (fracciones de la imagen), medido sobre su silueta para que el 3D calce encima.
const EMBLEM = { cx: 0.492, cy: 0.561, w: 0.793, tall: 1.015, tail: 0.65 };   // tall: alto relativo · tail: largo de la cola
const LEAN = 0.92;                  // en vuelo se inclina hacia delante (rad): así el aleteo se ve en profundidad
const LAYER_TIME = 0.7;             // segundos que tarda en pasar delante o detrás del contenido
const rad = MathUtils.degToRad;
const ss = (a, b, x) => { const t = MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const { clamp } = MathUtils;

export async function mountBatFlight() {
  const restoreHero = () => { const h = document.querySelector('.bc-mark-frame img'); if (h) h.src = '/hero-batmon.webp'; };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { restoreHero(); return () => {}; }
  const poster = document.getElementById('bat-poster');
  const hero = document.querySelector('.bc-mark-frame img');   // la imagen de la portada, de donde despega
  const secs = { com: '#comunidad', cpl: '#complejos', ind: '#indumentaria', app: '#app', fin: '#final' };

  const canvas = document.createElement('canvas');
  canvas.id = 'bat-canvas'; canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, -3000, 3000);
  camera.position.z = 1000;
  scene.add(new AmbientLight(0xffffff, 0.45), new HemisphereLight(0xffffff, 0x222222, 0.7));
  const key = new DirectionalLight(0xffffff, 1.5); key.position.set(-300, 500, 800); scene.add(key);
  const rim = new DirectionalLight(0xffffff, 1.1); rim.position.set(400, 200, -600); scene.add(rim);

  const gltf = await new GLTFLoader().loadAsync('/bat/murcielago.glb');
  const bat = gltf.scene; scene.add(bat);
  bat.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; if (o.material) o.material.envMapIntensity = 0.4; } });
  const tail = bat.getObjectByName('Cola1');
  const mats = new Set();
  bat.traverse((o) => { if (o.isMesh && o.material) mats.add(o.material); });
  const mixer = new AnimationMixer(bat);
  const act = {};
  for (const clip of gltf.animations) { const a = mixer.clipAction(clip); a.setLoop(LoopRepeat, Infinity); a.play(); a.setEffectiveWeight(0); act[clip.name] = a; }
  act.Volar.setEffectiveWeight(1);
  const weights = { Volar: 1, Picada: 0, Planear: 0, Reposo: 0 };

  let W = 0, H = 0, K = 1, box = 0, dpr = 1;
  let hideA = 1e9, hideB = 1e9, dives = [], glides = [0, 1, 2, 3], waypoints = [], finalTop = 0, landStart = 0, landEnd = 0, diveA = 0, diveB = 0;
  const top = (sel) => { const el = document.querySelector(sel); return el ? el.getBoundingClientRect().top + scrollY : 0; };
  const hgt = (sel) => document.querySelector(sel)?.offsetHeight || 0;

  function layout() {
    W = innerWidth; H = innerHeight;
    K = W < 768 ? 0.95 : 1.1;
    // El lienzo es solo un cuadro alrededor del murciélago (no toda la pantalla): mucho menos trabajo para el teléfono.
    const biggest = Math.max(0.36 * Math.min(W, 1100) * K, (hero?.offsetWidth || 0) * EMBLEM.w, (poster?.offsetWidth || 0) * EMBLEM.w);
    const side = Math.ceil(biggest * 1.5), ratio = Math.min(devicePixelRatio || 1, W < 768 ? 1.75 : 2);
    if (side !== box || ratio !== dpr) {
      box = side; dpr = ratio;
      renderer.setPixelRatio(dpr); renderer.setSize(box, box, false);
      canvas.style.width = canvas.style.height = box + 'px';
      camera.left = -box / 2; camera.right = box / 2; camera.top = box / 2; camera.bottom = -box / 2; camera.updateProjectionMatrix();
    }
    const T = Object.fromEntries(Object.entries(secs).map(([k, s]) => [k, top(s)]));
    const hCom = hgt(secs.com), hCpl = hgt(secs.cpl), hApp = hgt(secs.app), hInd = hgt(secs.ind);
    const Rn = Math.max(1, hInd - H);                 // recorrido fijo de Indumentaria (las poleras suben)
    // [scrollY, x, y, ancho (fracción de pantalla)] · el rumbo y el alabeo salen del propio movimiento
    waypoints = [
      // despegue: sale recto desde la imagen hasta el centro y recién después empieza a serpentear
      [0, 0.50, 0.42, 0.29],
      [H, 0.50, 0.42, 0.28],
      [Math.max(T.com + hCom * 0.1, H * 1.55), 0.74, 0.34, 0.25],
      [Math.max(T.com + hCom * 0.7, H * 2.15), 0.24, 0.50, 0.26],
      [T.cpl + hCpl * 0.15, 0.74, 0.30, 0.25],
      [T.cpl + hCpl * 0.8, 0.28, 0.50, 0.26],
      [T.ind - H * 0.55, 0.50, 0.30, 0.27],
    ];
    // Indumentaria: al llegar baja en picada; dentro de la galería va como una foto más de la espiral (la dibuja la propia galería).
    // Al salir vuelve a aparecer arriba y desciende planeando, sin voltearse, hasta la sección App.
    const indEnd = T.ind + Rn;
    dives = [[T.ind - H * 0.8, T.ind - H * 0.4, T.ind, T.ind + H * 0.4]];
    waypoints.push([T.ind - H * 0.4, 0.50, 0.45, 0.30], [T.ind + H * 0.3, 0.50, 1.35, 0.34]);
    hideA = T.ind + H * 0.35; hideB = indEnd + H * 0.2;
    glides = [hideB - H * 0.2, hideB, T.app, T.app + H * 0.5];
    waypoints.push([hideB, 0.68, -0.35, 0.24], [T.app + H * 0.6, 0.50, 0.48, 0.28]);
    // App (fija): vuela por detrás de los celulares
    waypoints.push([T.app + hApp * 0.35, 0.20, 0.50, 0.25], [T.app + hApp * 0.55, 0.80, 0.42, 0.25]);
    finalTop = poster ? poster.getBoundingClientRect().top + scrollY : T.fin;
    const ph = poster ? poster.offsetHeight : H;
    landEnd = finalTop - (H - ph) / 2;                // póster centrado en pantalla
    landStart = landEnd - H * 1.7;                    // aproximación larga: baja y crece sin tirones
    waypoints.push([landStart, 0.58, 0.30, 0.26]);
    waypoints.sort((a, b) => a[0] - b[0]);
  }

  function pathAt(y) {
    const w = waypoints;
    if (y <= w[0][0]) return w[0].slice(1);
    for (let i = 0; i < w.length - 1; i++) {
      if (y <= w[i + 1][0]) { const t = ss(0, 1, (y - w[i][0]) / Math.max(1, w[i + 1][0] - w[i][0])); return w[i].slice(1).map((v, k) => mix(v, w[i + 1][k + 1], t)); }
    }
    return w[w.length - 1].slice(1);
  }

  // estado: posición con inercia (muelle amortiguado) y orientación suavizada
  const S = { x: 0, y: 0, vx: 0, vy: 0, span: 0, yaw: 0, roll: 0, pitch: 0, ready: false, boost: 0, glide: 0 };
  let layer = 1, fadeV = 0, frontNow = true, shown = true, last = performance.now(), raf = 0, running = true, lastY = scrollY, t0 = last;
  const follow = (dt, rate) => 1 - Math.exp(-dt * rate);

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000)); last = now;
    const t = (now - t0) / 1000;
    const y = scrollY;
    const [px, py, pw] = pathAt(y);
    let X = px * W, Y = py * H, span = pw * Math.min(W, 1100) * K;

    // picada: cabeza abajo y alas recogidas
    let dive = 0;
    for (const [a, b, c, d] of dives) dive = Math.max(dive, ss(a, b, y) * (1 - ss(c, d, y)));
    // aterrizaje exacto sobre el murciélago del póster y despegue exacto desde el de la portada
    const land = poster ? ss(landStart, landEnd, y) : 0;
    const take = hero ? 1 - clamp(y / H, 0, 1) : 0;   // 1 posado en la portada · 0 ya en vuelo (una pantalla de recorrido)
    let rest = 0, perch = 0;
    for (const [amount, el] of [[land, poster], [take, hero]]) {
      if (!el || amount <= 0) continue;
      const r = el.getBoundingClientRect();
      const e = amount * amount * (3 - 2 * amount);
      X = mix(X, r.left + r.width * EMBLEM.cx, e); Y = mix(Y, r.top + r.height * EMBLEM.cy, e); span = mix(span, r.width * EMBLEM.w, e);
      // al aterrizar la pose de reposo se completa antes de llegar; al despegar abre las alas enseguida y se inclina de a poco
      const leaving = el === hero;
      perch = Math.max(perch, leaving ? ss(0.45, 0.95, amount) : ss(0.3, 0.88, amount));
      rest = Math.max(rest, leaving ? ss(0.75, 0.97, amount) : ss(0.55, 0.9, amount));
    }
    span *= 1 + 0.2 * Math.sin(Math.PI * (1 - take)) * (take > 0 ? 1 : 0);   // al salir de la imagen viene hacia el frente

    // vuelo errático de murciélago: quiebros cortos sobre la trayectoria
    const free = (1 - dive * 0.7) * (1 - perch);
    const wander = span * free;
    X += wander * (Math.sin(t * 1.7) * 0.16 + Math.sin(t * 3.9 + 2) * 0.07);
    Y += wander * (Math.sin(t * 2.3 + 1) * 0.11 + Math.sin(t * 5.3) * 0.045);

    const scrollV = (y - lastY) / dt; lastY = y;
    const snap = perch > 0.6 || take > 0.02;
    if (!S.ready) Object.assign(S, { x: X, y: Y, span, ready: true });
    if (snap) {
      const k = perch > 0.97 ? 1 : follow(dt, 8 + 8 * perch);   // ya posado: pegado a la imagen, sin retraso
      S.vx = (X - S.x) * k / dt; S.vy = (Y - S.y) * k / dt; S.x += (X - S.x) * k; S.y += (Y - S.y) * k;
    } else {
      S.vx += ((X - S.x) * 30 - S.vx * 9.5) * dt; S.vy += ((Y - S.y) * 30 - S.vy * 9.5) * dt;
      S.x += S.vx * dt; S.y += S.vy * dt;
    }
    S.span += (span - S.span) * (perch > 0.97 ? 1 : follow(dt, snap ? 16 : 5));

    // el cuerpo apunta hacia donde vuela y se ladea en los giros
    const heading = clamp(S.vx / (W * 1.1), -1, 1), climb = clamp(-S.vy / (H * 1.1), -1, 1);
    const roll = mix(-heading * 0.55 * free, Math.PI, dive * (1 - perch));
    const yaw = (heading * 0.5 + Math.sin(t * 0.9) * 0.12) * free;
    const pitch = (LEAN - climb * 0.35) * (1 - perch) * (1 - dive);
    const q = follow(dt, snap ? 16 : 6);
    S.roll += (roll - S.roll) * q; S.yaw += (yaw - S.yaw) * q; S.pitch += (pitch - S.pitch) * q;

    // planeos cortos entre tandas de aleteo, solo cuando vuela tranquilo
    const calm = Math.abs(scrollV) < 120 && Math.abs(climb) < 0.25;
    const descending = ss(glides[0], glides[1], y) * (1 - ss(glides[2], glides[3], y));
    S.glide += (Math.max(calm && Math.sin(t * 0.95) > 0.86 ? 1 : 0, descending) - S.glide) * follow(dt, 4);
    const wantDive = dive > 0.5 ? 1 : 0, awake = 1 - rest;
    const target = { Volar: (1 - wantDive) * (1 - S.glide * 0.85) * awake, Planear: (1 - wantDive) * S.glide * 0.85 * awake, Picada: wantDive * awake };
    for (const n of ['Volar', 'Picada', 'Planear']) { weights[n] += (target[n] - weights[n]) * follow(dt, 7 + 10 * rest); act[n]?.setEffectiveWeight(weights[n]); }
    // aletea más fuerte al acelerar o subir, con pequeñas irregularidades
    const effort = Math.min(1, Math.abs(scrollV) / 1800 + Math.max(0, climb));
    S.boost += (effort - S.boost) * follow(dt, 3);
    mixer.timeScale = (1.05 + 0.85 * S.boost + 0.12 * Math.sin(t * 2.7) * free) * (1 - rest * 0.8);

    // al quedar posado sobre el póster, se desvanece y deja la imagen tal cual
    fadeV += ((land > 0.985 ? 1 : 0) - fadeV) * follow(dt, 2.6);
    // Delante al salir de la portada y al aterrizar; detrás del contenido en el resto. El cambio de capa es
    // una transición: se aleja y se desvanece, cambia cuando ya no se ve y reaparece (nunca se mete de golpe).
    layer += clamp((take > 0 || land > 0.45 ? 1 : 0) - layer, -dt / LAYER_TIME, dt / LAYER_TIME);
    const front = layer > 0.5;
    if (front !== frontNow) { frontNow = front; canvas.style.zIndex = front ? '50' : '-1'; }
    const depth = ss(0, 1, Math.abs(layer * 2 - 1));
    const alpha = (1 - fadeV) * depth;
    const hidden = y > hideA && y < hideB;
    const visible = !hidden && alpha > 0.01 && S.span > 2 && S.y - box / 2 < H && S.y + box / 2 > 0;
    if (visible !== shown) { shown = visible; canvas.style.visibility = visible ? '' : 'hidden'; }
    if (!visible) return;                      // si no se ve, no se gasta batería dibujando
    mixer.update(dt);
    for (const m of mats) { m.opacity = alpha; m.transparent = alpha < 0.999; }
    const size = (S.span / MODEL_SPAN) * mix(0.8, 1, depth);
    bat.scale.set(size, size * mix(1, EMBLEM.tall, perch), size);
    if (tail) tail.scale.y = mix(1, EMBLEM.tail, rest);
    bat.rotation.set(S.pitch, S.yaw, -S.roll, 'YXZ');
    canvas.style.transform = `translate3d(${S.x - box / 2}px, ${S.y - box / 2}px, 0)`;
    renderer.render(scene, camera);
  }

  const onVis = () => { if (document.hidden) { cancelAnimationFrame(raf); running = false; } else if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } };
  layout();
  addEventListener('resize', layout);
  addEventListener('load', layout);
  document.addEventListener('visibilitychange', onVis);
  let pending = 0;
  new ResizeObserver(() => { cancelAnimationFrame(pending); pending = requestAnimationFrame(layout); }).observe(document.body);
  requestAnimationFrame(() => requestAnimationFrame(() => canvas.classList.add('is-on')));
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); removeEventListener('resize', layout); document.removeEventListener('visibilitychange', onVis); canvas.remove(); renderer.dispose(); };
}
