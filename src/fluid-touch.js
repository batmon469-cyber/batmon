// La tinta en pantallas táctiles solo responde a gestos con intención: un toque salpica y el
// deslizamiento de lado deja estela. Deslizar arriba o abajo (el scroll) no pinta nada.
const SLOP = 10;          // píxeles antes de decidir la dirección
const SIDE_BIAS = 1.3;    // cuánto más horizontal que vertical debe ser para pintar
const TAP_MS = 350;       // un toque más largo no salpica
const SETTLE_MS = 150;    // tocar para frenar un scroll en marcha no salpica
const CONTROLS = 'a, button, input, select, textarea, label';

export function bindFluidTouch({ trace, lift, burst }) {
  let gesture = null, lastScroll = -Infinity;
  const passive = { passive: true, capture: true };

  function cancel() {
    gesture = null;
    lift();
  }

  window.addEventListener('scroll', () => { lastScroll = performance.now(); }, passive);
  window.addEventListener('touchstart', (event) => {
    cancel();
    if (event.touches.length !== 1) return;
    const { identifier: id, clientX: x, clientY: y } = event.touches[0];
    const now = performance.now();
    gesture = { id, x, y, time: now, axis: null, still: now - lastScroll > SETTLE_MS };
  }, passive);
  window.addEventListener('touchmove', (event) => {
    const touch = gesture && Array.from(event.touches).find((item) => item.identifier === gesture.id);
    if (!touch) return;
    if (!gesture.axis) {
      const dx = Math.abs(touch.clientX - gesture.x), dy = Math.abs(touch.clientY - gesture.y);
      if (Math.max(dx, dy) < SLOP) return;
      gesture.axis = dx > dy * SIDE_BIAS ? 'side' : 'scroll';
      if (gesture.axis === 'side') trace(gesture.x, gesture.y);
    }
    if (gesture.axis === 'side') trace(touch.clientX, touch.clientY);
  }, passive);
  window.addEventListener('touchend', (event) => {
    const tapped = gesture && !gesture.axis && gesture.still && performance.now() - gesture.time < TAP_MS;
    if (tapped && !event.target.closest?.(CONTROLS)) burst(gesture.x, gesture.y);
    cancel();
  }, passive);
  window.addEventListener('touchcancel', cancel, passive);
}
