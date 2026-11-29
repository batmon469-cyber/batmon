// Aviso fijo abajo que explica que hay que deslizar. Aparece cuando la persona está quieta,
// se esconde mientras toca la página y desaparece del todo cuando ya bajó por su cuenta.
import './scroll-aviso.css';

const FIRST_SHOW = 900;     // al abrir la página (ms)
const IDLE_SHOW = 2500;     // quietud para volver a mostrarlo (ms)
const LEARNED = 2.5;        // pantallas bajadas a mano que bastan para no mostrarlo más

export function mountScrollAviso(isAutoScrolling) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'scroll-aviso';
  button.innerHTML = '<span>Desliza hacia abajo</span><i aria-hidden="true"><b></b><b></b></i>';
  document.body.append(button);

  const touch = window.matchMedia('(pointer: coarse)');
  if (!touch.matches) button.querySelector('span').textContent = 'Baja para ver más';

  let timer = 0, lastY = window.scrollY, byHand = 0, done = false;
  const nearEnd = () => window.scrollY > document.documentElement.scrollHeight - window.innerHeight * 1.5;
  const toggle = (on) => button.classList.toggle('is-visible', on && !done && !nearEnd());

  function schedule(delay = IDLE_SHOW) {
    clearTimeout(timer);
    timer = setTimeout(() => toggle(true), delay);
  }

  function hide(event) {
    if (event?.target instanceof Node && button.contains(event.target)) return;
    toggle(false);
    schedule();
  }

  function onScroll() {
    const moved = window.scrollY - lastY;
    lastY = window.scrollY;
    if (nearEnd()) return toggle(false);
    if (isAutoScrolling()) return;        // mientras baja sola, el aviso acompaña
    if (moved > 0) byHand += moved;
    if (byHand > window.innerHeight * LEARNED) done = true;
    toggle(false);
    schedule();
  }

  button.addEventListener('click', () => window.scrollBy({ top: window.innerHeight * 0.8, behavior: 'smooth' }));
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.addEventListener(type, hide, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  schedule(FIRST_SHOW);
}
