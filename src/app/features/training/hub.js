// Entrenar: tarjetas de disciplinas.
import { TRAINING_MODULES } from '../../config/navigation.js';
import { ctx, view } from '../../shell/state.js';

export function renderTrainingHub() {
  const available = TRAINING_MODULES.filter(({ key }) => ctx.modules[key]);
  view.innerHTML = `<section class="training-hub">
    <header class="training-hub__intro"><p class="training-hub__eyebrow">BATMON CROWD · DISCIPLINAS</p><h1>Entrenar</h1><p class="muted">Elige una disciplina para registrar y revisar tus entrenamientos.</p></header>
    ${available.length ? `<div class="training-hub__grid training-hub__grid--${available.length}" aria-label="Disciplinas de entrenamiento">${available.map(({ route, key, title, detail, icon }) => `<a class="card training-module-card" href="#${route}"><span class="training-module-card__media"><img src="/disciplinas/${key}.webp" alt="" loading="lazy" draggable="false" onerror="this.parentNode.classList.add('no-img');this.remove()"><svg class="training-module-card__fallback" viewBox="0 0 24 24" aria-hidden="true">${icon}</svg></span><span class="training-module-card__copy"><strong>${title}</strong><small>${detail}</small></span><span class="training-module-card__arrow" aria-hidden="true">→</span></a>`).join('')}</div>` : '<div class="card muted">No tienes disciplinas activas. Consulta con el administrador del club.</div>'}
  </section>`;
}
