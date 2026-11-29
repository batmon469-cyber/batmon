// Paso suave entre secciones fijas: lo que se va sube a menor velocidad y se desvanece; lo que llega aparece de a poco.
const clamp = (v) => Math.min(1, Math.max(0, v));
const soft = (v) => v * v * (3 - 2 * v);

export function mountTransiciones() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const stages = ['apparel', 'app'].map((name) => {
    const runway = document.getElementById(`${name}-runway`);
    return runway && { runway, stage: runway.firstElementChild };
  }).filter(Boolean);
  const appStage = document.querySelector('.app-stage');
  const poster = document.getElementById('bat-poster');
  let raf = 0;

  function paint() {
    raf = 0;
    const H = innerHeight;
    for (const { runway, stage } of stages) {
      const h = stage.offsetHeight;
      const stickyTop = parseFloat(getComputedStyle(stage).top) || 0;
      const box = runway.getBoundingClientRect();
      const exit = clamp((stickyTop + h - box.bottom) / (h * 0.8));      // 0 mientras está fija → 1 ya salió
      const enter = stage === appStage ? clamp((box.top - stickyTop) / (h * 0.75)) : 0;
      stage.style.transform = exit > 0 ? `translate3d(0, ${(exit * h * 0.35).toFixed(1)}px, 0)` : '';
      stage.style.opacity = String(1 - soft(Math.max(clamp(exit * 1.25), enter)));
    }
    if (poster) poster.style.opacity = String(soft(clamp((H - poster.getBoundingClientRect().top) / (H * 0.55))));
  }

  const request = () => { if (!raf) raf = requestAnimationFrame(paint); };
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  paint();
}
