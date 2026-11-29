// Carrusel 3D de celulares (animación de https://github.com/shivc868/component-018), movido por el scroll de la página.
import { gsap } from 'gsap';
import { MathUtils } from 'three';


const SHOTS = [
  ['Inicio de la app', 1], ['Mapa de rutas', 2], ['Entrenamiento de pliometría', 3],
  ['Rutinas del plan', 4], ['Perfil y estadísticas', 5], ['Sesión de entrenamiento en curso', 6],
];
const DESKTOP = {
  cardWidth: 'clamp(150px, 17vw, 260px)', cardAspect: '720 / 1460',
  gap: 250, step: 170, stepDecay: 0.71, depth: 90, depthStep: 15, rotBase: 62, rotStep: 80, perspective: 1000,
  centerScale: 1.08, scaleDrop: 0.2, scaleStep: 0.17, visiblePerSide: 3, fadeZone: 0.45,
  designWidth: 1650, minScale: 0.62, introDuration: 1.7, introEase: 'expo.inOut',
};
const MOBILE = {
  cardWidth: 'clamp(150px, 46vw, 230px)', gap: 130, step: 85, depth: 60, depthStep: 12, rotBase: 55, rotStep: 70, perspective: 800,
  centerScale: 1.04, scaleDrop: 0.17, scaleStep: 0.14, visiblePerSide: 2, designWidth: 400, minScale: 0.75,
};

export function mountAppSlider(root) {
  const stage = root.querySelector('.app-slider__stage');
  const C = { ...DESKTOP };
  const COUNT = SHOTS.length, wrapOffset = gsap.utils.wrap(-COUNT / 2, COUNT / 2);
  stage.style.perspectiveOrigin = '50% 50%';
  const cards = SHOTS.map(([alt, n]) => {
    const card = document.createElement('div');
    card.className = 'app-card';
    const img = new Image();
    img.src = `/app/phone-${n}.webp`; img.alt = alt; img.draggable = false; img.decoding = 'async';
    card.append(img); stage.append(card);
    gsap.set(card, { xPercent: -50, yPercent: -50 });
    return card;
  });

  let rs = 1, spread = 0, position = 0, followTween = null;
  const computeScale = () => { rs = gsap.utils.clamp(C.minScale, 1, innerWidth / C.designWidth); };
  const render = (pos) => {
    for (let i = 0; i < COUNT; i++) {
      const off = wrapOffset(i - pos), d = Math.abs(off), side = Math.sign(off), t = Math.min(d, 1), rest = Math.max(d - 1, 0);
      const stack = C.step * ((1 - Math.pow(C.stepDecay, rest)) / (1 - C.stepDecay));
      const rotation = (t * C.rotBase + rest * C.rotStep) * spread;
      gsap.set(cards[i], {
        x: side * (t * C.gap + stack) * rs * spread, z: -(t * C.depth + rest * C.depthStep) * rs * spread, rotationY: -side * rotation,
        scale: C.centerScale - t * C.scaleDrop - rest * C.scaleStep,
        opacity: gsap.utils.clamp(0, 1, (C.visiblePerSide + C.fadeZone - d) / C.fadeZone),
        zIndex: Math.round((COUNT - d) * 10), force3D: true,
      });
    }
  };

  const proxy = { p: 0 };
  const update = () => { position = proxy.p; render(position); };

  // El scroll vertical mueve el carrusel mientras la sección está fija; al terminar se libera la página
  const runway = document.getElementById('app-runway');
  const progress = () => {
    if (!runway) return 0;
    const stageH = runway.firstElementChild?.offsetHeight || innerHeight;
    return MathUtils.clamp(-runway.getBoundingClientRect().top / Math.max(1, runway.offsetHeight - stageH), 0, 1);
  };
  // posición de la página en la que queda al frente cada celular
  root.scrollStops = () => {
    if (!runway) return null;
    const top = runway.getBoundingClientRect().top + scrollY;
    const travel = runway.offsetHeight - (runway.firstElementChild?.offsetHeight || innerHeight);
    return SHOTS.map((_, i) => top + (i / (COUNT - 1)) * travel);
  };
  function follow() {
    if (spread < 1) return;
    followTween?.kill();
    followTween = gsap.to(proxy, { p: progress() * (COUNT - 1), duration: 0.55, ease: 'power2.out', onUpdate: update });
  }
  addEventListener('scroll', follow, { passive: true });

  const mq = matchMedia('(max-width: 767px)');
  const apply = () => {
    Object.assign(C, mq.matches ? { ...DESKTOP, ...MOBILE } : DESKTOP);
    cards.forEach((c) => { c.style.width = C.cardWidth; c.style.aspectRatio = C.cardAspect; });
    stage.style.perspective = `${C.perspective}px`;
    computeScale(); render(position);
  };
  apply();
  mq.addEventListener('change', apply);
  const onResize = () => { computeScale(); render(position); };
  addEventListener('resize', onResize);

  let introduced = false;
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !introduced) {
      introduced = true;
      gsap.to({ v: 0 }, { v: 1, duration: C.introDuration, ease: C.introEase, onUpdate() { spread = this.targets()[0].v; render(position); }, onComplete: follow });
    }
  }, { threshold: 0.25 });
  io.observe(root);

  return () => { io.disconnect(); mq.removeEventListener('change', apply); removeEventListener('resize', onResize); followTween?.kill(); removeEventListener('scroll', follow); };
}
