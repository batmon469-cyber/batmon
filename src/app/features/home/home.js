// Pantalla de Inicio.
import { supabase, esc } from '../../../supabase.js';
import { monthStart, weekStart, today, iso, fmt, DISC, RUN_TYPE, exerciseImgUrl } from '../../core/common.js';
import { ctx } from '../../shell/state.js';
import { reportProgress } from '../profile/social.js';
import { runSessionOn, whenLabel, sessionLine } from '../coach/coach.js';
import { buildUnifiedCalendar, setupUnifiedCalendar } from './calendar.js';

/* ---------------- Calendario Neumórfico Mobile-First (cal10) ---------------- */
let homeDayTimer = 0;

/* ---------------- Inicio ---------------- */
export async function renderHome(v) {
  const [activityResult, workoutResult, membershipResult, planResult, eventResult, notificationResult, exerciseResult, challengeResult, plyoPlanResult, plyoRoutineResult, runPlanResult] = await Promise.all([
    supabase.from('activities').select('*').order('performed_on', { ascending: false }).limit(300),
    supabase.from('workouts').select('id, kind, performed_on, duration_min, workout_sets(id, exercise_id, reps, weight_kg)').order('performed_on', { ascending: false }).limit(150),
    supabase.from('memberships').select('*').eq('period', monthStart()).order('created_at', { ascending: false }),
    supabase.from('training_plans').select('plan').eq('user_id', ctx.user.id).maybeSingle(),
    supabase.from('events').select('id,title,description,event_date,location,image_path,category').order('event_date'),
    supabase.from('event_notifications').select('id', { count: 'exact', head: true }).eq('user_id', ctx.user.id).eq('is_read', false),
    supabase.from('exercises').select('id,name,name_es,category,images').in('category', ['training', 'plyometrics']).eq('is_active', true),
    supabase.from('club_challenges').select('id,title,discipline,starts_on,ends_on').order('starts_on'),
    supabase.from('plyo_plans').select('plan').eq('user_id', ctx.user.id).maybeSingle(),
    supabase.from('plyo_routines').select('id,name,items').eq('user_id', ctx.user.id),
    supabase.from('run_plans').select('plan').eq('user_id', ctx.user.id).maybeSingle(),
  ]);
  const acts = activityResult.data || [];
  const ws = workoutResult.data || [];
  reportProgress(ctx, acts, ws);
  const mems = membershipResult.data || [];
  const plan = planResult.data?.plan || {};
  const plyoPlan = plyoPlanResult.data?.plan || {};
  const plyoRoutinesById = new Map((plyoRoutineResult.data || []).map((routine) => [routine.id, { ...routine, name: String(routine.name || '').replace(/\s*\((copia|copiado)\)\s*$/i, '') }]));
  const clubEvents = eventResult.data || [];
  const challenges = challengeResult.data || [];
  const exercisesById = new Map((exerciseResult.data || []).map((exercise) => [String(exercise.id), exercise]));
  const unreadNotifications = notificationResult.count || 0;
  const calendarEvents = await Promise.all(clubEvents.map(async (event) => {
    if (!event.image_path) return { ...event, image_url: '' };
    if (event.image_path.startsWith('http')) return { ...event, image_url: event.image_path };
    const { data: image } = await supabase.storage.from('event-media').createSignedUrl(event.image_path, 3600);
    return { ...event, image_url: image?.signedUrl || '' };
  }));

  const ws0 = weekStart();
  const todayIso = today();
  const weekActs = acts.filter((item) => ctx.modules[item.discipline] && item.performed_on >= ws0 && item.performed_on <= todayIso);
  const weekWorkouts = ws.filter((item) => (item.kind === 'training' ? ctx.modules.training : item.kind === 'plyometrics' ? ctx.modules.plyo : true) && item.performed_on >= ws0 && item.performed_on <= todayIso);
  const todayDate = new Date(`${todayIso}T12:00:00`);
  const dayLabels = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const todaysPlan = ctx.modules.training ? (plan[dayLabels[todayDate.getDay()]] || []) : [];
  const todaysWorkouts = weekWorkouts.filter((item) => item.performed_on === todayIso);
  const todayCompleted = weekActs.filter((item) => item.performed_on === todayIso).length + todaysWorkouts.length;
  const weekDays = Array.from({ length: 7 }, (_, index) => { const date = new Date(`${ws0}T12:00:00`); date.setDate(date.getDate() + index); return date; });
  const weekRunPlan = runPlanResult.data?.plan || null;
  const slotDone = { gym: (d) => weekWorkouts.some((w) => w.kind === 'training' && w.performed_on === d), plyo: (d) => weekWorkouts.some((w) => w.kind === 'plyometrics' && w.performed_on === d), run: (d) => weekActs.some((a) => a.discipline === 'running' && a.performed_on === d) };
  const plannedSlots = weekDays.flatMap((date) => {
    const out = [], name = dayLabels[date.getDay()], d = iso(date);
    if (ctx.modules.training && (plan[name] || []).length > 0) out.push({ d, done: slotDone.gym(d) });
    if (ctx.modules.plyo && plyoPlan[name]?.routineId) out.push({ d, done: slotDone.plyo(d) });
    if (ctx.modules.running && runSessionOn(weekRunPlan, date)) out.push({ d, done: slotDone.run(d) });
    return out;
  });
  const plannedDays = plannedSlots;
  const completedPlannedDays = plannedSlots.filter((slot) => slot.done).length;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const userName = (ctx.profile?.full_name || ctx.user?.user_metadata?.full_name || ctx.user?.email || 'Atleta').trim().split(/[ @]/)[0];
  const plannedExerciseNames = todaysPlan.map((item) => exercisesById.get(String(item.exercise_id))?.name_es || exercisesById.get(String(item.exercise_id))?.name).filter(Boolean);
  const hasWeeklyPlan = Object.values(plan).some((rows) => Array.isArray(rows) && rows.length > 0);
  const planSummary = plannedDays.length
    ? `${completedPlannedDays} de ${plannedDays.length} ${plannedDays.length === 1 ? 'sesión planificada completada' : 'sesiones planificadas completadas'} esta semana`
    : 'Aún no tienes sesiones planificadas esta semana';
  const planError = planResult.error ? 'No se pudo cargar tu planificación semanal.' : '';
  const activityError = activityResult.error || workoutResult.error ? 'No se pudo cargar toda la actividad deportiva.' : '';
  const eventError = eventResult.error ? 'No se pudieron cargar los eventos del Club.' : '';
  const challengeError = challengeResult.error ? 'Los retos del Club no están disponibles en el calendario.' : '';
  const exerciseError = exerciseResult.error && hasWeeklyPlan ? 'No se pudieron cargar los nombres de ejercicios de tu rutina.' : '';

  const getWeeklyActivities = (discipline) => weekActs.filter((item) => item.discipline === discipline);
  const weeklyCard = (key, title, items, isDistance = false) => {
    if (!ctx.modules[key]) return '';
    if (!items.length) return `<article class="card home-week-card"><div class="home-week-card__head"><h3>${esc(title)}</h3><span class="home-week-empty">Sin registros</span></div><p class="muted">Esta semana</p></article>`;
    const duration = items.reduce((sum, item) => sum + Number(item.duration_min || 0), 0);
    const volume = isDistance ? items.reduce((sum, item) => sum + Number(item.distance_km || 0), 0) : 0;
    return `<article class="card home-week-card"><div class="home-week-card__head"><h3>${esc(title)}</h3><strong>${items.length} ${items.length === 1 ? 'sesión' : 'sesiones'}</strong></div><b class="home-week-card__metric">${isDistance && volume > 0 ? `${fmt(volume)} km` : `${items.length} ${items.length === 1 ? 'sesión' : 'sesiones'}`}</b><p class="muted">${duration > 0 ? `${fmt(duration, 0)} min de actividad · ` : ''}Semana actual</p></article>`;
  };
  const weeklyCards = [
    ...['running', 'cycling', 'swimming'].map((discipline) => weeklyCard(discipline, DISC[discipline], getWeeklyActivities(discipline), true)),
    weeklyCard('plyo', 'Pliometría', weekWorkouts.filter((item) => item.kind === 'plyometrics')),
    weeklyCard('training', 'Gimnasio', weekWorkouts.filter((item) => item.kind === 'training')),
  ].filter(Boolean);

  const recentItems = [
    ...weekActs.map((item) => ({ title: DISC[item.discipline] || 'Actividad', date: item.performed_on, route: `#${item.discipline}`, detail: [Number(item.distance_km) > 0 ? `${fmt(item.distance_km)} km` : '', Number(item.duration_min) > 0 ? `${fmt(item.duration_min, 0)} min` : '', item.discipline === 'running' && item.distance_km && item.duration_min ? `${fmt(Number(item.duration_min) / Number(item.distance_km), 1)} min/km` : '', item.run_type ? RUN_TYPE[item.run_type] : ''].filter(Boolean).join(' · ') || 'Actividad registrada' })),
    ...weekWorkouts.map((item) => ({ title: item.kind === 'plyometrics' ? 'Pliometría' : 'Gimnasio', date: item.performed_on, route: item.kind === 'plyometrics' ? '#plyo' : '#gym', detail: [item.workout_sets?.length ? `${item.workout_sets.length} series` : '', Number(item.duration_min) > 0 ? `${fmt(item.duration_min, 0)} min` : ''].filter(Boolean).join(' · ') || 'Sesión registrada' })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  const currentMembership = mems[0];
  const seenKey = `batmon_membership_status_${ctx.user.id}`;
  const previousStatus = localStorage.getItem(seenKey);
  if (currentMembership?.status) localStorage.setItem(seenKey, currentMembership.status);
  const statusNotice = previousStatus && currentMembership?.status && previousStatus !== currentMembership.status && ['approved', 'rejected'].includes(currentMembership.status)
    ? `<div class="card ${currentMembership.status === 'approved' ? 'okbox' : 'alertbox'}">${currentMembership.status === 'approved' ? '¡Tu pago fue aprobado! Ya puedes registrar entrenamientos.' : 'Tu pago fue rechazado. Revisa el comprobante y vuelve a enviarlo desde Membresía.'}</div>` : '';
  const membershipNotice = membershipResult.error ? '<div class="card warn">No se pudo consultar el estado de tu membresía.</div>' : (ctx.isAdmin || (ctx.profile?.access_override && (!ctx.profile.access_until || ctx.profile.access_until >= new Date().toISOString().slice(0, 10)))) ? '' : !currentMembership || currentMembership.status === 'rejected'
    ? '<div class="card alertbox">Aún no tienes la membresía de este mes aprobada. <a href="#membresia">Ver membresía</a></div>'
    : currentMembership.status === 'pending' ? '<div class="card warn">Tu pago está pendiente de aprobación.</div>' : '';
  const recentUnavailable = (activityResult.error || workoutResult.error) && !recentItems.length;
  const recentMarkup = `<details class="card home-recent"><summary><span>Actividad reciente</span><small>${recentUnavailable ? 'No disponible' : recentItems.length ? `${recentItems.length} esta semana` : 'Sin actividad esta semana'}</small></summary>${recentItems.length ? `<div class="home-recent-list">${recentItems.map((item) => `<a class="home-recent-item" href="${esc(item.route)}"><span><b>${esc(item.title)}</b><small>${esc(item.detail)}</small></span><time datetime="${esc(item.date)}">${new Date(`${item.date}T12:00:00`).toLocaleDateString('es-BO', { day: 'numeric', month: 'short' })}</time></a>`).join('')}</div>` : `<p class="muted">${recentUnavailable ? 'No se pudo cargar la actividad reciente.' : 'Tus actividades completadas aparecerán aquí.'}</p>`}</details>`;

  const daySlidesMarkup = () => {
    const runPlan = runPlanResult.data?.plan || null;
    const dayKey = dayLabels[todayDate.getDay()];
    const runToday = ctx.modules.running ? runSessionOn(runPlan, todayDate) : null;
    const runDone = weekActs.some((item) => item.discipline === 'running' && item.performed_on === todayIso);
    const plyoEntry = ctx.modules.plyo ? plyoPlan[dayKey] : null;
    const plyoRoutine = plyoEntry?.routineId ? plyoRoutinesById.get(plyoEntry.routineId) : null;
    const plyoDone = todaysWorkouts.some((item) => item.kind === 'plyometrics');
    const gymDone = todaysWorkouts.some((item) => item.kind === 'training');
    const slides = [];
    const btn = (href, label, done) => (done ? '<span class="day-done">✔ Hecho hoy</span>' : `<a class="btn cal-btn-primary" href="${href}">${label}</a>`);
    if (runToday) {
      const when = whenLabel(runToday.when);
      slides.push({ at: runToday.when?.time || '99', html: `<article class="day-slide day-slide--run" aria-label="Running de hoy"><div class="day-slide__body"><span class="day-kicker">Running · Semana ${runToday.weekNo} de ${runToday.total}</span><h2>${esc(runToday.title)}</h2><p class="day-meta">${esc([sessionLine(runToday), when].filter(Boolean).join(' · '))}</p><p class="day-desc">${esc(runToday.detail || '')}</p>${btn('#running', 'Iniciar carrera', runDone)}</div></article>` });
    }
    if (plyoRoutine) {
      const first = (plyoRoutine.items || []).map((it) => exercisesById.get(String(it.exercise_id))).find((e) => e?.images?.[0]);
      const photo = first ? exerciseImgUrl(first.images[0]) : '';
      const when = plyoEntry.time || (plyoEntry.after ? `Después: ${plyoEntry.after}` : '');
      slides.push({ at: plyoEntry.time || '99', html: `<article class="day-slide day-slide--photo" style="${photo ? `--day-photo:url('${photo}')` : ''}" aria-label="Pliometría de hoy"><div class="day-slide__body"><span class="day-kicker">Pliometría${plyoEntry.name ? ` · ${esc(plyoEntry.name)}` : ''}</span><h2>${esc(plyoRoutine.name)}</h2><p class="day-meta">${(plyoRoutine.items || []).length} ejercicios${when ? ` · ${esc(when)}` : ''}</p>${btn('#plyo', 'Iniciar sesión', plyoDone)}</div></article>` });
    }
    if (todaysPlan.length) {
      slides.push({ at: '99', html: `<article class="day-slide day-slide--plain" aria-label="Gimnasio de hoy"><div class="day-slide__body"><span class="day-kicker">Gimnasio</span><h2>${todaysPlan.length} ejercicios planificados</h2><p class="day-desc">${esc(plannedExerciseNames.slice(0, 3).join(' · '))}</p>${btn('#gym', 'Iniciar', gymDone)}</div></article>` });
    }
    slides.sort((x, y) => String(x.at).localeCompare(String(y.at)));
    if (!slides.length) {
      slides.push({ at: '', html: `<article class="day-slide day-slide--rest" aria-label="Día de descanso"><div class="day-slide__body"><span class="day-kicker">Hoy</span><h2>Descansa, ${esc(userName)}</h2><p class="day-desc">La recuperación ayuda al éxito, ¡así que disfruta de tu descanso!</p></div></article>` });
    }
    return `<section class="card day-card" aria-label="Tu día"><div class="day-slides" id="day-slides">${slides.map((x) => x.html).join('')}</div>${slides.length > 1 ? `<div class="day-dots" id="day-dots">${slides.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}</section>`;
  };

  const todayLine = [todayCompleted ? `${todayCompleted} ${todayCompleted === 1 ? 'actividad completada' : 'actividades completadas'}` : '', todaysPlan.length ? `${todaysPlan.length} ejercicios de gimnasio planificados` : ''].filter(Boolean).join(' · ');
  const todayLineFull = todayLine ? `Hoy · ${todayLine}` : '';
  v.innerHTML = `<section class="home-greeting" aria-label="Resumen del día"><div class="home-greeting__title"><p>${greeting},</p><h1>${esc(userName)}</h1>${todayLineFull ? `<span class="home-greeting__today">${esc(todayLineFull)}</span>` : ''}</div><div class="home-compliance"><div><span>Plan semanal</span><b>${plannedDays.length ? `${completedPlannedDays} / ${plannedDays.length}` : '—'}</b></div><div class="home-compliance__track" role="progressbar" aria-label="Cumplimiento de rutinas semanales" aria-valuemin="0" aria-valuemax="${plannedDays.length || 1}" aria-valuenow="${completedPlannedDays}"><i style="width:${plannedDays.length ? completedPlannedDays / plannedDays.length * 100 : 0}%"></i></div></div></section>
    ${buildUnifiedCalendar()}${statusNotice}${membershipNotice}
    ${daySlidesMarkup()}
    ${weeklyCards.length ? `<section class="home-weekly"><div class="home-section-heading"><div><span class="muted">Resumen</span><h2>Esta semana</h2></div><small>${weekActs.length + weekWorkouts.length} ${weekActs.length + weekWorkouts.length === 1 ? 'actividad' : 'actividades'}</small></div>${activityError ? '<p class="muted">Métricas semanales no disponibles.</p>' : `<div class="home-week-grid">${weeklyCards.join('')}</div>`}</section>` : ''}
    <section class="home-recent-section"><h2>Lo que ya hiciste</h2>${recentMarkup}</section>`;

  v.querySelectorAll('#day-slides a[href="#running"]').forEach((link) => link.addEventListener('click', () => { try { localStorage.setItem(`batmon_running_page_${ctx.user.id}`, 'run'); } catch { /* sin almacenamiento */ } }));
  const slidesBox = v.querySelector('#day-slides');
  if (slidesBox) slidesBox.addEventListener('scroll', () => { const i = Math.round(slidesBox.scrollLeft / Math.max(1, slidesBox.clientWidth)); v.querySelectorAll('#day-dots i').forEach((d, k) => d.classList.toggle('on', k === i)); }, { passive: true });
  setupUnifiedCalendar(v, calendarEvents, { plan, runPlan: runPlanResult.data?.plan || null, plyoPlan, plyoRoutinesById, exercisesById, activities: acts, workouts: ws, challenges, modules: ctx.modules, errors: { plan: planError, exercises: exerciseError, activities: activityError, events: eventError, challenges: challengeError } });
  const eventBell=v.querySelector('#cal10-bell');
  if(eventBell){if(unreadNotifications)eventBell.classList.add('has-unread');eventBell.setAttribute('aria-label',`Abrir calendario completo${unreadNotifications?`; ${unreadNotifications} notificaciones sin leer`:''}`);eventBell.insertAdjacentHTML('beforeend',`<span class="cal10__bell-badge">${unreadNotifications||0}</span>`);}
  clearTimeout(homeDayTimer);
  const nextMidnight = new Date();
  nextMidnight.setHours(24, 0, 5, 0);
  homeDayTimer = setTimeout(() => {
    if (ctx && (location.hash.slice(1) || 'inicio') === 'inicio') renderHome(v);
  }, nextMidnight - Date.now());
}
