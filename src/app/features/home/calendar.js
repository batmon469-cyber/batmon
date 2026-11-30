// Inicio: calendario.
import { today, iso, exerciseImgUrl, DISC, fmt, RUN_TYPE } from '../../core/common.js';
import { runSessionOn, sessionLine } from '../../core/coach.js';
import { ctx } from '../../shell/state.js';
import { esc } from '../../core/dom.js';
import { markEventNotificationsRead } from '../../core/notifications/data.js';
import { unreadEventNotifications } from './data.js';

export function buildUnifiedCalendar() {
  return `<section class="cal10 is-collapsed" id="cal10-widget">
    <div class="cal10__head">
      <div class="cal10__month-wrap">
        <div class="cal10__month" id="cal10-month">Noviembre</div>
        <div class="cal10__year" id="cal10-year">2026</div>
      </div>
      <div class="cal10__actions">
        <div class="cal10__nav">
          <button type="button" class="cal10__nav-btn" id="cal10-prev" aria-label="Mes anterior">‹</button>
          <button type="button" class="cal10__nav-btn" id="cal10-next" aria-label="Mes siguiente">›</button>
        </div>
        <button type="button" class="cal10__bell-btn" id="cal10-bell" aria-label="Notificaciones">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
          </svg>
        </button>
      </div>
    </div>

    <div class="cal10__dow">
      <div class="cal10__dw">L</div><div class="cal10__dw">M</div><div class="cal10__dw">M</div>
      <div class="cal10__dw">J</div><div class="cal10__dw">V</div><div class="cal10__dw">S</div><div class="cal10__dw">D</div>
    </div>

    <div class="cal10__grid" id="cal10Grid"></div>
    <div class="cal10__drawer" id="cal10-drawer">
      <div class="cal10__footer" id="cal10-footer">
        <div class="cal10__footer-label" id="cal10-footer-label">Agenda</div>
        <div class="cal10__events-list" id="cal10-events-list"></div>
      </div>

      <div class="cal10__toggles" id="cal10-toggles">
        <button type="button" class="cal10__toggle active" data-filter="day">Hoy</button>
        <button type="button" class="cal10__toggle" data-filter="week">Semana</button>
        <button type="button" class="cal10__toggle" data-filter="month">Mes</button>
      </div>
    </div>

    <div class="cal10__pull-zone" id="cal10-pull-zone">
      <button type="button" class="cal10__pull-tab" id="cal10-pull-btn" aria-label="Desplegable del calendario">
        <span class="cal10__pull-bar"></span>
      </button>
    </div>
  </section>`;
}

export function setupUnifiedCalendar(view, clubEvents = [], agenda = {}) {
  const root = view.querySelector('#cal10-widget');
  if (!root) return;

  const monthEl = root.querySelector('#cal10-month');
  const yearEl = root.querySelector('#cal10-year');
  const prevBtn = root.querySelector('#cal10-prev');
  const nextBtn = root.querySelector('#cal10-next');
  const gridEl = root.querySelector('#cal10Grid');
  const pullBtn = root.querySelector('#cal10-pull-btn');
  const bellBtn = root.querySelector('#cal10-bell');
  const pullZone = root.querySelector('#cal10-pull-zone');
  const drawerEl = root.querySelector('#cal10-drawer');
  const footerLabel = root.querySelector('#cal10-footer-label');
  const eventsList = root.querySelector('#cal10-events-list');
  const toggles = root.querySelectorAll('.cal10__toggle');

  let isCollapsed = true;
  let eventFilter = 'day'; // 'day' | 'week' | 'month'
  let viewDate = new Date();
  let selectedIso = today();

  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const dayLabelsFull = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const formatEventTime = (event) => new Date(event.event_date).toLocaleTimeString('es-BO',{hour:'2-digit',minute:'2-digit'});
  const eventDateIso = (event) => iso(new Date(event.event_date));
  const plan = agenda.plan || {};
  const plyoPlan = agenda.plyoPlan || {};
  const plyoRoutinesById = agenda.plyoRoutinesById || new Map();
  const exercisesById = agenda.exercisesById || new Map();
  const runPlan = agenda.runPlan || null;
  const exercisePhoto = (id) => { const img = exercisesById.get(String(id))?.images?.[0]; return img ? exerciseImgUrl(img) : ''; };
  const activities = (agenda.activities || []).filter((item) => agenda.modules?.[item.discipline]);
  const workouts = (agenda.workouts || []).filter((item) => item.kind === 'training' ? agenda.modules?.training : item.kind === 'plyometrics' ? agenda.modules?.plyo : true);
  const challenges = agenda.challenges || [];
  const agendaErrors = agenda.errors || {};
  const routeByDiscipline = { running: '#running', cycling: '#cycling', swimming: '#swimming', plyometrics: '#plyo', training: '#gym' };

  function getEventsForDate(dateObj) {
    const dIso = iso(dateObj);
    return clubEvents.filter((ev) => eventDateIso(ev) === dIso);
  }

  function getPlanForDate(dateObj) {
    const entries = [];
    const rows = plan[dayLabelsFull[dateObj.getDay()]] || [];
    if (rows.length && agenda.modules?.training) {
      const names = rows.map((row) => exercisesById.get(String(row.exercise_id))?.name_es || exercisesById.get(String(row.exercise_id))?.name).filter(Boolean);
      const sessions = workouts.filter((workout) => workout.performed_on === iso(dateObj) && workout.kind === 'training');
      entries.push({
        kind: 'routine', title: 'Gimnasio · Rutina programada', date: iso(dateObj), route: '#gym', photo: exercisePhoto(rows[0]?.exercise_id) || '/disciplinas/training.webp',
        detail: names.length ? `${names.length} ejercicios · ${names.join(', ')}` : `${rows.length} ejercicios en tu plan`,
        done: sessions.length > 0, duration: sessions.reduce((sum, item) => sum + Number(item.duration_min || 0), 0),
      });
    }
    const runSession = agenda.modules?.running ? runSessionOn(runPlan, dateObj) : null;
    if (runSession) {
      entries.push({
        kind: 'routine', title: `Running · ${runSession.title}`, date: iso(dateObj), route: '#running', photo: '/disciplinas/running.webp',
        detail: sessionLine(runSession) || 'Sesión programada',
        done: activities.some((item) => item.discipline === 'running' && item.performed_on === iso(dateObj)), duration: 0,
      });
    }
    const dayName = dayLabelsFull[dateObj.getDay()];
    const plyoEntry = plyoPlan[dayName];
    if (plyoEntry && !plyoEntry.rest && plyoEntry.routineId && agenda.modules?.plyo) {
      const routine = plyoRoutinesById.get(plyoEntry.routineId);
      const sessions = workouts.filter((workout) => workout.performed_on === iso(dateObj) && workout.kind === 'plyometrics');
      entries.push({
        kind: 'routine', title: `Pliometría · ${routine?.name || 'Rutina programada'}`, date: iso(dateObj), route: '#plyo', photo: exercisePhoto((routine?.items || [])[0]?.exercise_id) || '/disciplinas/plyo.webp',
        detail: routine ? `${(routine.items || []).length} ejercicios` : 'Rutina programada',
        done: sessions.length > 0, duration: sessions.reduce((sum, item) => sum + Number(item.duration_min || 0), 0),
      });
    } else if (plyoEntry?.rest && agenda.modules?.plyo) {
      entries.push({ kind: 'routine', title: 'Pliometría · Descanso', date: iso(dateObj), route: '#plyo', detail: 'Día de descanso', done: true, duration: 0 });
    }
    return entries;
  }

  function getCompletedForDate(dateObj) {
    const date = iso(dateObj);
    const dayName = dayLabelsFull[dateObj.getDay()];
    const plannedTraining = (plan[dayName] || []).length > 0 && agenda.modules?.training;
    const plannedPlyo = !!(plyoPlan[dayName]?.routineId) && agenda.modules?.plyo;
    const completedActivities = activities.filter((item) => item.performed_on === date).map((item) => ({
      kind: 'completed', title: DISC[item.discipline] || 'Actividad', date, route: routeByDiscipline[item.discipline] || '#training',
      detail: [Number(item.distance_km) > 0 ? `${fmt(item.distance_km)} km` : '', Number(item.duration_min) > 0 ? `${fmt(item.duration_min, 0)} min` : '', item.run_type ? RUN_TYPE[item.run_type] : ''].filter(Boolean).join(' · ') || 'Sesión registrada',
    }));
    const completedWorkouts = workouts.filter((item) => item.performed_on === date && ['training', 'plyometrics'].includes(item.kind) && !(plannedTraining && item.kind === 'training') && !(plannedPlyo && item.kind === 'plyometrics')).map((item) => ({
      kind: 'completed', title: item.kind === 'plyometrics' ? 'Pliometría' : 'Gimnasio', date,
      route: item.kind === 'plyometrics' ? '#plyo' : '#gym',
      detail: [item.workout_sets?.length ? `${item.workout_sets.length} series` : '', Number(item.duration_min) > 0 ? `${fmt(item.duration_min, 0)} min` : ''].filter(Boolean).join(' · ') || 'Sesión completada',
    }));
    return [...completedActivities, ...completedWorkouts];
  }

  function getChallengesForDate(dateObj) {
    const date = iso(dateObj);
    return challenges.flatMap((challenge) => {
      if (challenge.starts_on !== date && challenge.ends_on !== date) return [];
      const begins = challenge.starts_on === date;
      return [{ kind: 'challenge', title: `${begins ? 'Comienza' : 'Finaliza'} reto · ${challenge.title}`, date, route: '#club', detail: challenge.discipline ? `Reto del Club · ${DISC[challenge.discipline] || challenge.discipline}` : 'Reto del Club' }];
    });
  }

  function renderGrid() {
    const y = viewDate.getFullYear();
    const m = viewDate.getMonth();
    monthEl.textContent = monthNames[m];
    yearEl.textContent = String(y);

    const firstDay = new Date(y, m, 1);
    const firstDayIndex = (firstDay.getDay() + 6) % 7; // Lunes = 0

    const curDate = new Date(y, m, 1 - firstDayIndex);
    curDate.setHours(12, 0, 0, 0);

    const weeks = [];
    let curWeek = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(curDate);
      curWeek.push(d);
      if (curWeek.length === 7) {
        weeks.push(curWeek);
        curWeek = [];
      }
      curDate.setDate(curDate.getDate() + 1);
    }

    const renderedWeeks = weeks.filter((w, idx) => {
      if (idx < 4) return true;
      return w.some((d) => d.getMonth() === m);
    });

    let activeWeekIdx = renderedWeeks.findIndex((w) => w.some((d) => iso(d) === selectedIso));
    if (activeWeekIdx === -1) activeWeekIdx = 0;

    let cellsHtml = '';
    renderedWeeks.forEach((w, wIdx) => {
      w.forEach((d) => {
        const cellIso = iso(d);
        const isCurrentMonth = d.getMonth() === m;
        const isToday = cellIso === today();
        const isSelected = cellIso === selectedIso;

        // El evento se compara en la zona horaria local para marcar el día elegido por el admin.
        const event = getEventsForDate(d).sort((a,b)=>new Date(a.event_date)-new Date(b.event_date))[0];
        const daysToEvent = event ? Math.ceil((new Date(`${eventDateIso(event)}T12:00:00`).getTime()-new Date(`${today()}T12:00:00`).getTime())/86400000) : Infinity;
        const eventColor = daysToEvent <= 2 ? 'red' : daysToEvent <= 7 ? 'yellow' : 'green';
        const planned = getPlanForDate(d).length > 0;
        const completed = getCompletedForDate(d).length > 0;
        const challengeDay = getChallengesForDate(d).length > 0;
        const markers = [event ? `event cal10__dot--${eventColor}` : '', planned ? 'routine cal10__dot--routine' : '', completed ? 'completed cal10__dot--completed' : '', challengeDay ? 'challenge cal10__dot--challenge' : ''].filter(Boolean).slice(0, 3);

        const isVisibleInCollapsed = wIdx === activeWeekIdx;
        const hiddenClass = (isCollapsed && !isVisibleInCollapsed) ? ' cal10__cell--hidden' : '';

        cellsHtml += `<div class="cal10__cell${!isCurrentMonth ? ' other' : ''}${isToday ? ' today' : ''}${isSelected ? ' selected' : ''}${hiddenClass}" data-iso="${cellIso}" data-week="${wIdx}">
          ${d.getDate()}
          ${markers.length ? `<span class="cal10__dots" aria-hidden="true">${markers.map((marker) => `<i class="cal10__dot ${marker}"></i>`).join('')}</span>` : ''}
        </div>`;
      });
    });

    gridEl.innerHTML = cellsHtml;

    gridEl.querySelectorAll('.cal10__cell').forEach((cell) => {
      cell.onclick = (e) => {
        e.stopPropagation();
        const clickedIso = cell.dataset.iso;
        if (!clickedIso) return;
        selectedIso = clickedIso;
        if (isCollapsed) {
          isCollapsed = false;
          root.classList.remove('is-collapsed');
          drawerEl.style.display = 'block';
          pullBtn.setAttribute('aria-expanded', 'true');
          bellBtn?.setAttribute('aria-expanded', 'true');
        }
        const [cy, cm] = clickedIso.split('-').map(Number);
        if (cy !== viewDate.getFullYear() || cm - 1 !== viewDate.getMonth()) {
          viewDate = new Date(cy, cm - 1, 1);
        }
        renderGrid();
        renderEvents();
      };
    });

    renderEvents();
  }

  function renderEvents() {
    const selDate = new Date(selectedIso + 'T12:00:00');
    const selDayName = dayLabelsFull[selDate.getDay()];
    const selMonthName = monthNames[selDate.getMonth()];
    const isToday = selectedIso === today();
    let title = '';
    let dates = [];

    if (eventFilter === 'day') {
      title = `${isToday ? 'Hoy' : selDayName} · ${selDate.getDate()} de ${selMonthName}`;
      dates = [selDate];
    } else if (eventFilter === 'week') {
      const wStart = new Date(selDate);
      wStart.setDate(wStart.getDate() - ((wStart.getDay() + 6) % 7));
      const wEnd = new Date(wStart);
      wEnd.setDate(wEnd.getDate() + 6);
      title = `Agenda · Semana del ${wStart.getDate()} al ${wEnd.getDate()} de ${monthNames[wEnd.getMonth()]}`;
      dates = Array.from({ length: 7 }, (_, index) => { const day = new Date(wStart); day.setDate(day.getDate() + index); return day; });
    } else {
      const y = viewDate.getFullYear();
      const m = viewDate.getMonth();
      title = `Agenda · ${monthNames[m]} ${y}`;
      const totalDays = new Date(y, m + 1, 0).getDate();
      dates = Array.from({ length: totalDays }, (_, index) => new Date(y, m, index + 1, 12, 0, 0));
    }

    footerLabel.textContent = title;
    const dayGroups = dates.map((date) => {
      const dayIso = iso(date);
      const dateLabel = `${dayLabelsFull[date.getDay()]} ${date.getDate()} de ${monthNames[date.getMonth()]}`;
      const routineEntries = getPlanForDate(date).map((item) => ({ ...item, dateLabel, tag: item.done ? 'Completado' : 'Rutina' }));
      const completionEntries = getCompletedForDate(date).map((item) => ({ ...item, dateLabel, tag: 'Completado' }));
      const eventEntries = getEventsForDate(date).map((event) => ({ ...event, kind: 'event', dateLabel: `${dateLabel} · ${formatEventTime(event)}`, tag: 'Evento' }));
      const challengeEntries = getChallengesForDate(date).map((item) => ({ ...item, dateLabel, tag: 'Reto' }));
      return { dayIso, routineEntries, eventEntries: [...eventEntries, ...challengeEntries], completionEntries };
    });
    const sections = [
      ['Entrenamientos y rutinas', dayGroups.flatMap((group) => group.routineEntries), [agendaErrors.plan, agendaErrors.exercises].filter(Boolean)],
      ['Eventos y retos del Club', dayGroups.flatMap((group) => group.eventEntries), [agendaErrors.events, agendaErrors.challenges].filter(Boolean)],
      ['Actividad completada', dayGroups.flatMap((group) => group.completionEntries), [agendaErrors.activities].filter(Boolean)],
    ].filter(([, entries, warnings]) => entries.length || warnings.length);
    if (!sections.length) {
      eventsList.innerHTML = `<div class="cal10__ev-empty">No hay actividades ni eventos programados para esta fecha.</div>`;
      return;
    }
    eventsList.innerHTML = sections.map(([heading, entries, warnings]) => `<section class="cal10__agenda-section"><h3>${esc(heading)}</h3>${warnings.map((warning) => `<p class="cal10__agenda-warning">${esc(warning)}</p>`).join('')}${entries.map((item) => {
      if (item.kind === 'event') return `<button type="button" class="cal10__ev" data-event-id="${esc(item.id)}">${item.image_url ? `<img class="cal10__ev-img" src="${esc(item.image_url)}" alt="" loading="lazy">` : '<span class="cal10__agenda-symbol" aria-hidden="true">BC</span>'}<span class="cal10__ev-body"><span class="cal10__ev-name">${esc(item.title)}</span><span class="cal10__ev-time">${esc(item.dateLabel)}${item.location ? ` · ${esc(item.location)}` : ''}</span></span><span class="cal10__ev-pill">${esc(item.tag)}</span></button>`;
      return `<a class="cal10__ev cal10__agenda-link cal10__agenda-${esc(item.kind)}" href="${esc(item.route || '#training')}"><span class="cal10__agenda-symbol${item.photo ? ' has-photo' : ''}" aria-hidden="true">${item.photo ? `<img src="${esc(item.photo)}" alt="" loading="lazy" onerror="this.remove()">` : ''}${item.photo ? '' : item.kind === 'routine' ? 'R' : item.kind === 'challenge' ? 'C' : '✓'}</span><span class="cal10__ev-body"><span class="cal10__ev-name">${esc(item.title)}</span><span class="cal10__ev-time">${esc(item.dateLabel)} · ${esc(item.detail)}${item.kind === 'routine' && item.duration ? ` · ${fmt(item.duration, 0)} min` : ''}</span></span><span class="cal10__ev-pill">${esc(item.tag)}</span></a>`;
    }).join('')}</section>`).join('');
    eventsList.querySelectorAll('[data-event-id]').forEach((button)=>button.onclick=()=>{sessionStorage.setItem('batmon_event_from','inicio');location.hash='#evento/'+button.dataset.eventId;});
  }

  // Toggles de filtro (Día, Semana, Mes para eventos)
  toggles.forEach((t) => {
    t.onclick = () => {
      toggles.forEach((x) => x.classList.remove('active'));
      t.classList.add('active');
      eventFilter = t.dataset.filter || 'day';
      renderEvents();
    };
  });

  // Pull Button / Drag para desplegar y encoger
  const toggleCollapse = () => {
    isCollapsed = !isCollapsed;
    root.classList.toggle('is-collapsed', isCollapsed);
    drawerEl.style.display = isCollapsed ? 'none' : 'block';
    pullBtn.setAttribute('aria-expanded', String(!isCollapsed));
    bellBtn?.setAttribute('aria-expanded', String(!isCollapsed));
    renderGrid();
  };

  pullBtn.onclick = toggleCollapse;
  if (bellBtn) bellBtn.onclick = async () => {
    bellBtn.classList.remove('ringing'); void bellBtn.offsetWidth; bellBtn.classList.add('ringing');
    let target = null;
    try {
      const { data: unread = [] } = await unreadEventNotifications(ctx.user.id);
      const ids = new Set(unread.map((row) => row.event_id)), pool = clubEvents.filter((ev) => ids.has(ev.id)), nowIso = today();
      const upcoming = (pool.length ? pool : clubEvents).filter((ev) => eventDateIso(ev) >= nowIso).sort((a, b) => new Date(a.event_date) - new Date(b.event_date));
      target = upcoming[0] || pool[0] || null;
      if (unread.length) { markEventNotificationsRead(ctx.user.id); bellBtn.querySelector('.cal10__bell-badge')?.remove(); bellBtn.classList.remove('has-unread'); }
    } catch { /* sin conexión */ }
    if (target) {
      selectedIso = eventDateIso(target);
      const [cy, cm] = selectedIso.split('-').map(Number);
      viewDate = new Date(cy, cm - 1, 1);
      if (isCollapsed) { isCollapsed = false; root.classList.remove('is-collapsed'); drawerEl.style.display = 'block'; pullBtn.setAttribute('aria-expanded', 'true'); bellBtn.setAttribute('aria-expanded', 'true'); }
      renderGrid(); renderEvents();
    } else if (isCollapsed) toggleCollapse();
    root.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  let touchStartY = 0;
  pullZone.addEventListener('touchstart', (e) => {
    touchStartY = e.touches[0].clientY;
  }, { passive: true });

  pullZone.addEventListener('touchend', (e) => {
    const diff = e.changedTouches[0].clientY - touchStartY;
    if (diff > 25 && isCollapsed) {
      toggleCollapse();
    } else if (diff < -25 && !isCollapsed) {
      toggleCollapse();
    }
  }, { passive: true });

  prevBtn.onclick = () => {
    viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1); // día 1: sumar un mes a un día 31 saltaba meses
    renderGrid();
  };

  nextBtn.onclick = () => {
    viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1); // día 1: sumar un mes a un día 31 saltaba meses
    renderGrid();
  };

  // Estado inicial encogido
  root.classList.add('is-collapsed');
  drawerEl.style.display = 'none';
  renderGrid();
}
