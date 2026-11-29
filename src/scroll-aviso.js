// Aviso fijo abajo que explica qué hacer. Tiene dos formas:
//  · píldora: aparece cada vez que la persona se queda quieta;
//  · guía: más grande y con el gesto animado, cuando se nota que no sabe qué hacer.
import './scroll-aviso.css';
import { mountScrollConfusion } from './scroll-confusion.js';

const FIRST_SHOW = 900;     // al abrir la página (ms)
const IDLE_SHOW = 2500;     // quietud para volver a mostrar la píldora (ms)
const COACH_TIME = 8000;    // lo que dura la guía si no hace caso

export function mountScrollAviso(isAutoScrolling) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'scroll-aviso';
  button.setAttribute('aria-live', 'polite');
  button.innerHTML = '<u aria-hidden="true"><s></s></u><span></span><small></small><i aria-hidden="true"><b></b><b></b></i>';
  document.body.append(button);
  const title = button.querySelector('span'), detail = button.querySelector('small');
  const touch = window.matchMedia('(pointer: coarse)');

  let timer = 0, coaching = 0;
  const nearEnd = () => window.scrollY > document.documentElement.scrollHeight - window.innerHeight * 1.5;
  // ¿hay un carrusel ocupando el centro de la pantalla?
  const onCarousel = () => [...document.querySelectorAll('.complex-carousel, .app-slider')].some((el) => {
    const box = el.getBoundingClientRect(), middle = window.innerHeight / 2;
    return box.top < middle && box.bottom > middle;
  });

  function show(coach) {
    if (nearEnd()) return hide();
    const side = onCarousel();
    if (coach) {
      title.textContent = side ? 'Desliza de lado' : 'Desliza hacia abajo';
      detail.textContent = side ? 'para ver más · hacia abajo para seguir'
        : touch.matches ? 'Apoya el dedo y súbelo' : 'Usa la rueda del mouse o el panel táctil';
    } else {
      title.textContent = side ? 'De lado o hacia abajo' : touch.matches ? 'Desliza hacia abajo' : 'Baja para ver más';
      detail.textContent = '';
    }
    button.classList.toggle('is-coach', coach);
    button.classList.toggle('is-side', side);
    button.classList.toggle('is-mouse', !touch.matches);
    button.classList.add('is-visible');
  }

  function hide() { button.classList.remove('is-visible'); }

  function schedule(delay = IDLE_SHOW) {
    clearTimeout(timer);
    timer = setTimeout(() => show(false), delay);
  }

  // Cualquier gesto esconde la píldora; la guía se queda hasta que la persona avance.
  function interrupt(event) {
    if (coaching || (event?.target instanceof Node && button.contains(event.target))) return;
    hide();
    schedule();
  }

  function endCoach() {
    clearTimeout(coaching);
    coaching = 0;
    hide();
    schedule();
  }

  mountScrollConfusion({
    isAutoScrolling,
    onUnderstood: endCoach,
    onLost() {
      clearTimeout(timer);
      clearTimeout(coaching);
      coaching = setTimeout(endCoach, COACH_TIME);
      show(true);
    },
  });

  button.addEventListener('click', () => {
    window.scrollBy({ top: window.innerHeight * 0.8, behavior: 'smooth' });
    endCoach();
  });
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.addEventListener(type, interrupt, { passive: true });
  window.addEventListener('scroll', () => {
    if (nearEnd()) return hide();
    if (!isAutoScrolling()) interrupt();          // mientras baja sola, la píldora acompaña
  }, { passive: true });
  schedule(FIRST_SHOW);
}
