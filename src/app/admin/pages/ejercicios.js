// Administración → Ejercicios.
import { exerciseImgUrl, closeButton, confirmDialog, notify } from '../../core/common.js';
import { modal, sw } from '../shared.js';
import { me } from '../state.js';
import { esc, $ } from '../../core/dom.js';
import { createExercise, createExercises, deleteExercise, exerciseImagePublicUrl, listExercises, removeExerciseImage as dbRemoveExerciseImage, updateExercise, uploadExerciseImage as dbUploadExerciseImage } from '../data.js';

/* ----------------------------- Ejercicios ----------------------------- */
const CAT_LABEL = { plyometrics: 'Pliometría', training: 'Entrenamiento' };

const LEVEL_LABEL = { beginner: 'Principiante', intermediate: 'Intermedio', expert: 'Avanzado' };

const exState = { cat: 'plyometrics', q: '', muscle: '', equip: '', level: '', active: 'all', shown: 40 };

const normName = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const lev = (a, b) => {
  if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[b.length];
};

/** Busca ejercicios iguales o parecidos dentro de la misma categoría (no se mezclan categorías). */
function findSimilar(name, pool, selfId = null) {
  const n = normName(name); if (!n) return { exact: [], near: [] };
  const toks = new Set(n.split(' ').filter((t) => t.length > 2)), exact = [], near = [];
  for (const e of pool) {
    if (e.id === selfId) continue;
    for (const cand of [e.name, e.name_es].filter(Boolean)) {
      const c = normName(cand); if (!c) continue;
      if (c === n) { exact.push(e); break; }
      const ct = new Set(c.split(' ').filter((t) => t.length > 2)), inter = [...toks].filter((t) => ct.has(t)).length, jac = inter / Math.max(1, new Set([...toks, ...ct]).size);
      if ((n.length >= 5 && (c.includes(n) || n.includes(c))) || jac >= 0.6 || (n.length >= 5 && lev(n, c) <= 2)) { near.push(e); break; }
    }
  }
  return { exact, near: near.slice(0, 5) };
}

const exName = (e) => e.name_es || e.name;

const cleanFileName = (file) => { const t = file.replace(/\.[^.]+$/, '').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : ''; };

const splitList = (s) => String(s || '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

async function uploadExerciseImage(file, category) {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('Usa imágenes JPG, PNG, WebP o GIF.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Cada imagen debe pesar menos de 5 MB.');
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg', path = `${category}/${crypto.randomUUID()}.${ext}`;
  const { error } = await dbUploadExerciseImage(path, file);
  if (error) throw new Error(error.message + (/bucket|not found/i.test(error.message) ? ' (aplica la migración 0031)' : ''));
  return exerciseImagePublicUrl(path);
}
const removeExerciseImage = async (url) => { const i = String(url || '').indexOf('/exercise-media/'); if (i >= 0) await dbRemoveExerciseImage(decodeURIComponent(url.slice(i + 16).split('?')[0])); };

const simNote = (sim) => (sim.exact.length ? `<span class="adm-warn adm-warn--bad">Ya existe: ${esc(exName(sim.exact[0]))}</span>` : sim.near.length ? `<span class="adm-warn">Parecido a: ${sim.near.map((e) => esc(exName(e))).join(', ')}</span>` : '');

export async function ejercicios() {
  const { data = [], error } = await listExercises();
  if (error) { $('#body').innerHTML = `<p class="msg">${esc(error.message)}<br>¿Ejecutaste la migración 0002?</p>`; return; }
  const cats = [...new Set([...Object.keys(CAT_LABEL), ...data.map((e) => e.category)])];
  if (!cats.includes(exState.cat)) exState.cat = cats[0];
  const pool = () => data.filter((e) => e.category === exState.cat);
  const body = $('#body');
  const catName = () => CAT_LABEL[exState.cat] || exState.cat;

  const list = () => {
    const q = normName(exState.q);
    const rows = pool().filter((e) => (!q || normName(e.name + ' ' + (e.name_es || '')).includes(q)) && (!exState.muscle || (e.primary_muscles || []).includes(exState.muscle)) && (!exState.equip || e.equipment === exState.equip) && (!exState.level || e.level === exState.level) && (exState.active === 'all' || (exState.active === 'on') === !!e.is_active));
    const shown = rows.slice(0, exState.shown);
    $('#ex-count').textContent = `${rows.length} ejercicio${rows.length === 1 ? '' : 's'} en ${catName()}`;
    $('#ex-list').innerHTML = shown.map((e) => `<article class="card admin-item adm-ex ${e.is_active ? '' : 'is-off'}"><div class="adm-ex__img">${e.images?.[0] ? `<img loading="lazy" src="${esc(exerciseImgUrl(e.images[0]))}" alt="">` : '<span>—</span>'}</div><div class="adm-ex__body"><b>${esc(exName(e))}</b><span>${esc([(e.primary_muscles || []).join(', '), e.equipment, LEVEL_LABEL[e.level]].filter(Boolean).join(' · ') || 'Sin datos')}</span>${e.is_active ? '' : '<em class="adm-warn">Inactivo</em>'}</div><div class="adm-ex__btns"><button class="btn sm ghost" data-edit="${esc(e.id)}">Editar</button></div></article>`).join('') || '<p class="card muted">No hay ejercicios que coincidan.</p>';
    $('#ex-more').innerHTML = rows.length > shown.length ? `<button class="btn ghost sm" id="ex-more-btn">Ver más (${rows.length - shown.length})</button>` : '';
    const more = $('#ex-more-btn'); if (more) more.onclick = () => { exState.shown += 40; list(); };
    $('#ex-list').querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => openForm(data.find((e) => e.id === b.dataset.edit))));
  };

  const top = () => {
    const p = pool(), muscles = [...new Set(p.flatMap((e) => e.primary_muscles || []))].sort(), equips = [...new Set(p.map((e) => e.equipment).filter(Boolean))].sort();
    const opts = (items, cur, all) => `<option value="">${all}</option>${items.map(([v, t]) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}`;
    body.innerHTML = `<div class="adm-head"><h2>Ejercicios</h2></div>
      <div class="adm-chips" role="tablist" aria-label="Categoría">${cats.map((c) => `<button type="button" class="${c === exState.cat ? 'on' : ''}" data-cat="${esc(c)}">${esc(CAT_LABEL[c] || c)} <small>${data.filter((e) => e.category === c).length}</small></button>`).join('')}</div>
      <div class="adm-head__btns"><button class="btn sm" id="ex-add">+ Agregar ejercicio de ${esc(catName())}</button><button class="btn sm ghost" id="ex-bulk">Agregar en masa</button></div>
      <div class="adm-filters"><input id="ex-q" type="search" placeholder="Buscar en ${esc(catName())}…" value="${esc(exState.q)}" aria-label="Buscar ejercicio">
        <select id="ex-muscle" aria-label="Músculo">${opts(muscles.map((m) => [m, m]), exState.muscle, 'Músculo: todos')}</select>
        <select id="ex-equip" aria-label="Equipo">${opts(equips.map((m) => [m, m]), exState.equip, 'Equipo: todos')}</select>
        <select id="ex-level" aria-label="Nivel">${opts(Object.entries(LEVEL_LABEL), exState.level, 'Nivel: todos')}</select>
        <select id="ex-active" aria-label="Estado">${opts([['on', 'Activos'], ['off', 'Inactivos']], exState.active === 'all' ? '' : exState.active, 'Estado: todos')}</select></div>
      <p class="muted" id="ex-count"></p><div id="ex-list" class="admin-cards"></div><div id="ex-more"></div>`;
    body.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { exState.cat = b.dataset.cat; Object.assign(exState, { q: '', muscle: '', equip: '', level: '', active: 'all', shown: 40 }); top(); }));
    $('#ex-q').oninput = (e) => { exState.q = e.target.value; exState.shown = 40; list(); };
    for (const [id, key] of [['#ex-muscle', 'muscle'], ['#ex-equip', 'equip'], ['#ex-level', 'level']]) $(id).onchange = (e) => { exState[key] = e.target.value; exState.shown = 40; list(); };
    $('#ex-active').onchange = (e) => { exState.active = e.target.value || 'all'; exState.shown = 40; list(); };
    $('#ex-add').onclick = () => openForm(null);
    $('#ex-bulk').onclick = () => openBulk();
    list();
  };

  const datalists = () => { const p = pool(); return `<datalist id="dl-muscle">${[...new Set(p.flatMap((e) => e.primary_muscles || []))].sort().map((m) => `<option value="${esc(m)}">`).join('')}</datalist><datalist id="dl-equip">${[...new Set(p.map((e) => e.equipment).filter(Boolean))].sort().map((m) => `<option value="${esc(m)}">`).join('')}</datalist>`; };

  function openForm(ex) {
    const isNew = !ex, cat = ex ? ex.category : exState.cat;
    const m = modal(`<div class="sheet-h"><b>${isNew ? 'Agregar ejercicio' : 'Editar ejercicio'} · ${esc(CAT_LABEL[cat] || cat)}</b>${closeButton()}</div>
      <form id="ex-form" class="adm-form">${datalists()}
        <label>Nombre<input name="name" maxlength="120" required value="${esc(ex ? exName(ex) : '')}" autocomplete="off"></label><div id="ex-sim" class="adm-sim"></div>
        <label>Nivel<select name="level">${Object.entries(LEVEL_LABEL).map(([v, t]) => `<option value="${v}" ${(ex?.level || 'beginner') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Equipo<input name="equipment" list="dl-equip" maxlength="80" value="${esc(ex?.equipment || '')}" placeholder="Ej: mancuernas, banco, ninguno"></label>
        <label>Músculos principales<input name="primary" list="dl-muscle" value="${esc((ex?.primary_muscles || []).join(', '))}" placeholder="Separados por coma"></label>
        <label>Músculos secundarios<input name="secondary" value="${esc((ex?.secondary_muscles || []).join(', '))}" placeholder="Separados por coma"></label>
        <label>Instrucciones<textarea name="instructions" rows="4" placeholder="Un paso por línea">${esc((ex?.instructions || []).join('\n'))}</textarea></label>
        <label>Imagen${ex?.images?.[0] ? `<img class="adm-form__img" src="${esc(exerciseImgUrl(ex.images[0]))}" alt="">` : ''}<input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label>
        ${sw('name="active"', ex ? ex.is_active : true, 'Activo en la biblioteca', 'Si lo apagas deja de aparecer a los clientes')}
        <div class="quick-actions"><button class="btn" type="submit">${isNew ? 'Agregar' : 'Guardar cambios'}</button>${isNew ? '' : '<button class="btn ghost" type="button" id="ex-del">Borrar</button>'}</div><p class="msg" role="status"></p></form>`);
    const form = $('#ex-form', m), msg = form.querySelector('.msg');
    const catPool = data.filter((e) => e.category === cat);
    const check = () => { const sim = findSimilar(form.elements.name.value, catPool, ex?.id); $('#ex-sim', m).innerHTML = simNote(sim); return sim; };
    form.elements.name.oninput = check; check();
    form.onsubmit = async (event) => {
      event.preventDefault(); const name = form.elements.name.value.trim(), sim = check(), btn = form.querySelector('[type=submit]');
      if (!name) return;
      if (sim.exact.length) { msg.textContent = `Ya existe un ejercicio llamado “${exName(sim.exact[0])}” en ${CAT_LABEL[cat] || cat}. Cambia el nombre.`; return; }
      if (sim.near.length && !(await confirmDialog(`Hay ejercicios parecidos: ${sim.near.map(exName).join(', ')}. ¿Guardar de todos modos?`, 'Guardar igual'))) return;
      btn.disabled = true; msg.textContent = 'Guardando…';
      let uploaded = '';
      try {
        const file = form.elements.image.files[0]; let images = ex?.images || [];
        if (file) { uploaded = await uploadExerciseImage(file, cat); images = [uploaded, ...images.slice(1)]; }
        // En los ejercicios del catálogo base `name` es el nombre en inglés: se conserva y solo cambia el nombre en español.
        const keepOriginal = ex && (ex.source !== 'custom' || (ex.name_es && ex.name !== ex.name_es));
        const fields = { ...(keepOriginal ? {} : { name }), name_es: name, level: form.elements.level.value, equipment: form.elements.equipment.value.trim() || null, primary_muscles: splitList(form.elements.primary.value), secondary_muscles: splitList(form.elements.secondary.value), instructions: String(form.elements.instructions.value).split('\n').map((x) => x.trim()).filter(Boolean), images, is_active: form.elements.active.checked };
        const res = isNew ? await createExercise(cat, me.id, fields) : await updateExercise(ex.id, fields);
        if (res.error) throw new Error(res.error.message);
        if (uploaded && ex?.images?.[0]) await removeExerciseImage(ex.images[0]); // la anterior se borra solo con el cambio ya guardado
        notify(isNew ? 'Ejercicio agregado.' : 'Ejercicio actualizado.', 'success'); m.remove(); ejercicios();
      } catch (err) { if (uploaded) await removeExerciseImage(uploaded); msg.textContent = err.message; btn.disabled = false; }
    };
    const del = $('#ex-del', m);
    if (del) del.onclick = async () => {
      if (!(await confirmDialog('¿Borrar este ejercicio del catálogo?', 'Borrar ejercicio'))) return;
      const { error: er } = await deleteExercise(ex.id);
      if (er) { msg.textContent = 'No se puede borrar (¿ya se usó en sesiones?). Mejor desactívalo. ' + er.message; return; }
      if (ex.images?.[0]) await removeExerciseImage(ex.images[0]);
      m.remove(); ejercicios();
    };
  }

  function openBulk() {
    const cat = exState.cat, catPool = data.filter((e) => e.category === cat);
    let drafts = [];
    const m = modal(`<div class="sheet-h"><b>Agregar en masa · ${esc(CAT_LABEL[cat] || cat)}</b>${closeButton()}</div>
      <p class="muted">Elige varias fotos: cada una será un ejercicio y su nombre sale del nombre del archivo (puedes cambiarlo). También puedes pegar una lista de nombres.</p>${datalists()}
      <label>Fotos<input id="bk-files" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple></label>
      <label>O pega nombres (uno por línea)<textarea id="bk-names" rows="3" placeholder="Salto vertical&#10;Sentadilla con salto"></textarea></label><button class="btn sm ghost" id="bk-addnames" type="button">Agregar nombres a la lista</button>
      <div class="adm-bulkall" id="bk-all" hidden><b>Aplicar a todos</b><select id="bk-level"><option value="">Nivel</option>${Object.entries(LEVEL_LABEL).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select><input id="bk-equip" list="dl-equip" placeholder="Equipo"><input id="bk-muscle" list="dl-muscle" placeholder="Músculo principal"><button class="btn sm ghost" id="bk-apply" type="button">Aplicar</button></div>
      <div id="bk-rows" class="adm-bulk"></div><div class="quick-actions"><button class="btn" id="bk-save" type="button" hidden>Guardar todos</button></div><p class="msg" id="bk-msg" role="status"></p>`);
    m.querySelector('[data-close]').onclick = () => { drafts.forEach((d) => d.preview && URL.revokeObjectURL(d.preview)); m.remove(); };
    const warnFor = (d, i) => {
      const nn = normName(d.name), dup = nn && drafts.some((o, j) => j < i && normName(o.name) === nn);
      return dup ? '<span class="adm-warn adm-warn--bad">Repetido en esta lista</span>' : simNote(findSimilar(d.name, catPool));
    };
    const draw = () => {
      $('#bk-all', m).hidden = !drafts.length; $('#bk-save', m).hidden = !drafts.length;
      $('#bk-rows', m).innerHTML = drafts.map((d, i) => `<article class="card adm-bulk__row" data-i="${i}"><div class="adm-bulk__img">${d.preview ? `<img src="${d.preview}" alt="">` : '<span>—</span>'}</div><div class="adm-bulk__fields"><input data-f="name" value="${esc(d.name)}" placeholder="Nombre" aria-label="Nombre"><div class="adm-bulk__two"><select data-f="level" aria-label="Nivel">${Object.entries(LEVEL_LABEL).map(([v, t]) => `<option value="${v}" ${d.level === v ? 'selected' : ''}>${t}</option>`).join('')}</select><input data-f="equipment" list="dl-equip" value="${esc(d.equipment)}" placeholder="Equipo" aria-label="Equipo"></div><input data-f="muscle" list="dl-muscle" value="${esc(d.muscle)}" placeholder="Músculo principal" aria-label="Músculo principal"><div class="adm-sim" data-warn>${warnFor(d, i)}</div></div><button class="link" data-rmrow="${i}" aria-label="Quitar">Quitar</button></article>`).join('');
      $('#bk-rows', m).querySelectorAll('[data-i]').forEach((row) => {
        const i = Number(row.dataset.i);
        row.querySelectorAll('[data-f]').forEach((inp) => (inp.oninput = () => { drafts[i][inp.dataset.f] = inp.value; if (inp.dataset.f === 'name') $('#bk-rows', m).querySelectorAll('[data-i]').forEach((r2) => { r2.querySelector('[data-warn]').innerHTML = warnFor(drafts[Number(r2.dataset.i)], Number(r2.dataset.i)); }); }));
        row.querySelector('[data-rmrow]').onclick = () => { const [gone] = drafts.splice(i, 1); if (gone.preview) URL.revokeObjectURL(gone.preview); draw(); };
      });
    };
    const blank = (extra) => ({ name: '', level: 'beginner', equipment: '', muscle: '', file: null, preview: '', ...extra });
    $('#bk-files', m).onchange = (e) => { for (const f of e.target.files) drafts.push(blank({ name: cleanFileName(f.name), file: f, preview: URL.createObjectURL(f) })); e.target.value = ''; draw(); };
    $('#bk-addnames', m).onclick = () => { String($('#bk-names', m).value).split('\n').map((x) => x.trim()).filter(Boolean).forEach((n) => drafts.push(blank({ name: n }))); $('#bk-names', m).value = ''; draw(); };
    $('#bk-apply', m).onclick = () => { const l = $('#bk-level', m).value, q = $('#bk-equip', m).value.trim(), mu = $('#bk-muscle', m).value.trim(); drafts.forEach((d) => { if (l) d.level = l; if (q) d.equipment = q; if (mu) d.muscle = mu; }); draw(); };
    $('#bk-save', m).onclick = async () => {
      const btn = $('#bk-save', m), msg = $('#bk-msg', m); btn.disabled = true;
      const seen = new Set(catPool.flatMap((e) => [normName(e.name), normName(e.name_es)]).filter(Boolean)); let ok = 0; const skipped = [], failed = [], rows = [];
      for (let i = 0; i < drafts.length; i++) {
        const d = drafts[i], name = d.name.trim(), nn = normName(name);
        if (!name) { skipped.push('(sin nombre)'); continue; }
        if (seen.has(nn)) { skipped.push(name); continue; }
        msg.textContent = `Subiendo ${i + 1} de ${drafts.length}…`;
        try {
          const url = d.file ? await uploadExerciseImage(d.file, cat) : null;
          rows.push({ id: 'custom-' + crypto.randomUUID(), name, name_es: name, category: cat, level: d.level, equipment: d.equipment.trim() || null, primary_muscles: splitList(d.muscle), secondary_muscles: [], instructions: [], images: url ? [url] : [], source: 'custom', created_by: me.id, is_active: true });
          seen.add(nn);
        } catch (err) { failed.push(`${name}: ${err.message}`); }
      }
      if (rows.length) { const { error: er } = await createExercises(rows); if (er) { msg.textContent = 'No se pudo guardar: ' + er.message; btn.disabled = false; return; } ok = rows.length; }
      const parts = [`Se agregaron ${ok}.`]; if (skipped.length) parts.push(`Omitidos por existir o estar vacíos: ${skipped.join(', ')}.`); if (failed.length) parts.push(`Con error: ${failed.join(' | ')}.`);
      notify(parts.join(' '), ok ? 'success' : undefined); drafts.forEach((d) => d.preview && URL.revokeObjectURL(d.preview)); m.remove(); ejercicios();
    };
    draw();
  }

  top();
}
