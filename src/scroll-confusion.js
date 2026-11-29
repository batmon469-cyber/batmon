// Detecta a quien no sabe qué hacer en la portada: toca donde no pasa nada, va de lado, jala hacia
// el lado contrario, va y viene sin avanzar, pellizca o aprieta teclas. Avisa para que se le explique.
const WINDOW = 6000;        // las señales repetidas cuentan si ocurren dentro de este tiempo (ms)
const COOLDOWN = 4000;      // pausa entre un aviso y otro
const RELAX = 12000;        // tras entenderlo no se insiste por un rato
const CONTROLS = 'a, button, input, select, textarea, label, .complex-carousel, .app-slider';
const CAROUSELS = '.complex-carousel, .app-slider';
const NAV_KEYS = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ', 'Tab', 'Enter', 'Shift', 'Control', 'Alt', 'Meta', 'Escape', 'F5'];

export function mountScrollConfusion({ onLost, onUnderstood, isAutoScrolling }) {
  const passive = { passive: true, capture: true };
  const recent = { taps: [], keys: [], turns: [], pulls: [] };
  let quietUntil = 0, teaching = false, learnedFrom = 0;
  let lastY = window.scrollY, lastScroll = -Infinity, run = 0, direction = 0, gesture = null;

  // cuántas veces pasó algo últimamente (incluida esta)
  const repeated = (name, value = 0) => {
    const now = performance.now();
    recent[name] = recent[name].filter((item) => now - item.at < WINDOW).concat({ at: now, value });
    return recent[name].length;
  };
  const atTop = () => window.scrollY < 10;

  function lost() {
    const now = performance.now();
    const atEnd = window.scrollY > document.documentElement.scrollHeight - window.innerHeight * 1.5;
    if (now < quietUntil || atEnd) return;
    quietUntil = now + COOLDOWN;
    teaching = true;
    learnedFrom = window.scrollY;
    for (const name in recent) recent[name] = [];
    onLost();
  }

  function begin(x, y, target) {
    gesture = { x, y, target, at: performance.now(), still: performance.now() - lastScroll > 150 };
  }

  function finish(x, y, mouse) {
    if (!gesture) return;
    const { target, at, still } = gesture;
    const dx = x - gesture.x, dy = y - gesture.y;
    gesture = null;
    const element = target instanceof Element ? target : null;
    if (element?.closest('.scroll-aviso')) return;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) {
      // toque en un sitio donde no pasa nada (no cuenta el que solo frena un scroll en marcha)
      if (still && performance.now() - at < 600 && !element?.closest(CONTROLS) && repeated('taps') >= (mouse ? 3 : 2)) lost();
    } else if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (!element?.closest(CAROUSELS)) lost();                 // va de lado donde no hay nada que pasar
    } else if (!mouse && dy > 60 && atTop()) {
      lost();                                                    // jala hacia el lado contrario en el inicio
    }
  }

  window.addEventListener('touchstart', (event) => {
    if (event.touches.length > 1) { gesture = null; lost(); return; }   // pellizca
    begin(event.touches[0].clientX, event.touches[0].clientY, event.target);
  }, passive);
  window.addEventListener('touchend', (event) => finish(event.changedTouches[0].clientX, event.changedTouches[0].clientY, false), passive);
  window.addEventListener('touchcancel', () => { gesture = null; }, passive);
  window.addEventListener('pointerdown', (event) => { if (event.pointerType === 'mouse') begin(event.clientX, event.clientY, event.target); }, passive);
  window.addEventListener('pointerup', (event) => { if (event.pointerType === 'mouse') finish(event.clientX, event.clientY, true); }, passive);
  window.addEventListener('wheel', (event) => { if (event.deltaY < 0 && atTop() && repeated('pulls') >= 4) lost(); }, passive);
  window.addEventListener('keydown', (event) => { if (!NAV_KEYS.includes(event.key) && !event.ctrlKey && !event.metaKey && repeated('keys') >= 3) lost(); }, passive);

  window.addEventListener('scroll', () => {
    const y = window.scrollY, moved = y - lastY;
    lastY = y;
    if (isAutoScrolling() || !moved) return;
    lastScroll = performance.now();
    if (teaching && y - learnedFrom > window.innerHeight * 0.4) {
      teaching = false;
      quietUntil = performance.now() + RELAX;
      onUnderstood();
    }
    // va y viene: tres cambios de dirección seguidos sin llegar a ninguna parte
    const way = Math.sign(moved);
    if (way !== direction) { direction = way; run = 0; }
    const before = run;
    run += Math.abs(moved);
    if (before < 40 && run >= 40) {
      const turns = repeated('turns', y);
      if (turns >= 4 && Math.abs(y - recent.turns[0].value) < window.innerHeight * 0.5) lost();
    }
  }, passive);
}
