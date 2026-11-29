import { startCardSwipe } from './scroll-carrusel.js';

// Enseña a bajar: si nadie toca la página, avanza sola; cualquier gesto la detiene y retoma tras una pausa.
// Además, el gesto horizontal (dedo, trackpad o arrastre con el mouse en los carruseles) también hace bajar.
const START_DELAY = 7000;      // quietud inicial antes de arrancar (ms)
const RESUME_DELAY = 9000;     // quietud tras un gesto antes de retomar (ms)
const SPEED = 0.18;            // alturas de pantalla por segundo
const EASE_IN = 1200;          // arranque suave (ms)
const SWIPE_GAIN = 1.6;        // píxeles que baja por cada píxel horizontal
const SLIDE_TIME = 380;        // lo que tarda en acomodarse una tarjeta (ms)
const DRAG_AREAS = '.complex-carousel, .app-slider';

export function mountScrollGuia() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;
  const jump = (top) => window.scrollTo({ top, behavior: 'instant' });
  const scrollDown = (pixels) => jump(window.scrollY + pixels);

  // --- Bajada automática ---
  let timer = 0, frameId = 0, glideId = 0, position = 0, last = 0, startedAt = 0, holding = false;

  function stopAuto() {
    cancelAnimationFrame(frameId);
    frameId = 0;
  }

  function wait(delay = RESUME_DELAY) {
    stopAuto();
    clearTimeout(timer);
    if (!reduce.matches) timer = setTimeout(startAuto, delay);
  }

  function startAuto() {
    if (holding || document.hidden || window.scrollY >= maxScroll() - 1) return;
    position = window.scrollY;
    last = startedAt = performance.now();
    frameId = requestAnimationFrame(step);
  }

  function step(now) {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    const ramp = Math.min(1, Math.max(0, now - startedAt) / EASE_IN);
    last = now;
    position = Math.min(maxScroll(), position + window.innerHeight * SPEED * ramp * dt);
    jump(position);
    frameId = position < maxScroll() ? requestAnimationFrame(step) : 0;
  }

  // Un salto que no hicimos nosotros (barra de desplazamiento, enlaces) también cuenta como gesto.
  function onScroll() {
    if (frameId && Math.abs(window.scrollY - position) > 24) wait();
  }

  function interrupt() {
    cancelAnimationFrame(glideId);
    wait();
  }

  // --- Gesto horizontal ---
  const scrollsSideways = (node) => {
    for (let el = node; el instanceof Element && el !== document.body; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
    }
    return false;
  };

  function onWheel(event) {
    interrupt();
    if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY) || scrollsSideways(event.target)) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerWidth : 1;
    scrollDown(event.deltaX * unit);
  }

  let swipe = null;
  function begin(x, y, target) {
    swipe = { x, y, lastX: x, time: performance.now(), speed: 0, axis: null, area: target.closest?.(DRAG_AREAS), card: null };
  }

  function move(x, y) {
    if (!swipe) return;
    if (!swipe.axis) {
      const dx = Math.abs(x - swipe.x), dy = Math.abs(y - swipe.y);
      if (Math.max(dx, dy) < 8) return;
      swipe.axis = dx > dy ? 'x' : 'y';
      swipe.lastX = x;
      if (swipe.axis === 'x' && swipe.area) swipe.card = startCardSwipe(swipe.area, x);
    }
    if (swipe.axis !== 'x') return;       // el vertical lo maneja el navegador
    if (swipe.card) { swipe.card.move(x); return; }   // sobre un carrusel: tarjeta por tarjeta
    const now = performance.now();
    const pixels = (swipe.lastX - x) * SWIPE_GAIN;   // hacia la izquierda baja, hacia la derecha sube
    swipe.speed = pixels / Math.max(8, now - swipe.time);
    swipe.lastX = x;
    swipe.time = now;
    scrollDown(pixels);
  }

  function end() {
    if (swipe?.card) slideTo(swipe.card.release());
    else if (swipe?.axis === 'x' && performance.now() - swipe.time < 100) glide(swipe.speed);
    swipe = null;
  }

  // Termina de acomodar la tarjeta elegida.
  function slideTo(top) {
    const from = window.scrollY, to = Math.max(0, Math.min(maxScroll(), top)), start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, Math.max(0, now - start) / SLIDE_TIME);
      jump(from + (to - from) * (1 - Math.pow(1 - t, 3)));
      if (t < 1) glideId = requestAnimationFrame(tick);
    };
    glideId = requestAnimationFrame(tick);
  }

  // Inercia al soltar, para que se sienta como un scroll normal.
  function glide(speed) {
    let previous = performance.now(), target = window.scrollY;
    const tick = (now) => {
      const dt = Math.min(48, Math.max(0, now - previous));
      previous = now;
      target = Math.max(0, Math.min(maxScroll(), target + speed * dt));
      speed *= Math.exp(-dt / 240);
      jump(target);
      if (Math.abs(speed) > 0.04) glideId = requestAnimationFrame(tick);
    };
    glideId = requestAnimationFrame(tick);
  }

  function onTouchStart(event) {
    holding = true;
    interrupt();
    swipe = null;
    if (event.touches.length === 1 && !scrollsSideways(event.target)) begin(event.touches[0].clientX, event.touches[0].clientY, event.target);
  }

  function onTouchMove(event) {
    if (event.touches.length === 1) move(event.touches[0].clientX, event.touches[0].clientY);
  }

  function onTouchEnd(event) {
    if (event.touches.length) return;
    holding = false;
    end();
    wait();
  }

  function onPointerDown(event) {
    if (event.pointerType === 'touch') return;
    holding = true;
    interrupt();
    if (event.button === 0 && event.target.closest?.(DRAG_AREAS) && !event.target.closest('button')) begin(event.clientX, event.clientY, event.target);
  }

  function onPointerMove(event) {
    if (event.pointerType !== 'touch') move(event.clientX, event.clientY);
  }

  function onPointerUp(event) {
    if (event.pointerType === 'touch') return;
    holding = false;
    end();
    wait();
  }

  const passive = { passive: true };
  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('touchstart', onTouchStart, passive);
  window.addEventListener('touchmove', onTouchMove, passive);
  window.addEventListener('touchend', onTouchEnd, passive);
  window.addEventListener('touchcancel', onTouchEnd, passive);
  window.addEventListener('pointerdown', onPointerDown, passive);
  window.addEventListener('pointermove', onPointerMove, passive);
  window.addEventListener('pointerup', onPointerUp, passive);
  window.addEventListener('keydown', interrupt);
  window.addEventListener('scroll', onScroll, passive);
  document.addEventListener('visibilitychange', () => wait());
  reduce.addEventListener('change', () => wait());
  wait(START_DELAY);
  return () => frameId !== 0;     // true mientras la página baja sola
}
