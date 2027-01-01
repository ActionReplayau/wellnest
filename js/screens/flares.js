// Pain and dizzy spells: log each one as it happens, then see what they have in common
import { route, frame, backBar } from '../app.js';
import { esc, icon, toast, on, sheet, confirmBox, today, addDays, fmtDay, fmtClock, sevClass, SEV_WORDS, sevColour, loadingHtml } from '../util.js';
import { state, subject, member, isAdultPrivate, rows, insert, update, remove, shareDefault } from '../store.js';
import { suggestParts } from '../body.js';
import { KINDS, DOING, FELT, HELPED, LASTED, IMPACT, FAINT, kindStats, needsDoctorSoon, newestFirst } from '../flares.js';

const redo = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
const nowTime = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const COMMON_AREAS = ['Neck', 'Left shoulder', 'Right shoulder', 'Left wrist', 'Right wrist', 'Fingers', 'Lower back', 'Left hip', 'Right hip', 'Left knee', 'Right knee', 'Left ankle', 'Right ankle'];
const SOON = 'Tell a doctor about this one soon, rather than waiting for the next appointment. Fainting, or feeling lightheaded with chest pain or during exercise, is worth checking promptly.';
let range = 30;

const dayWord = (d, t) => (d === t ? 'Today' : d === addDays(t, -1) ? 'Yesterday' : fmtDay(d, { weekday: 'short', day: 'numeric', month: 'short' }));

function entry(r) {
  const k = KINDS[r.kind];
  const by = r.logged_by && r.logged_by !== r.member_id ? member(r.logged_by) : null;
  const bits = [r.at_time ? fmtClock(r.at_time) : null, r.lasted, ...(r.doing || [])].filter(Boolean);
  return `<button class="list-row" data-act="edit" data-id="${r.id}"><div class="icon-tile ${k.tile}">${icon(k.icon)}</div>
    <div class="grow"><b>${esc((r.areas || []).join(', ') || k.label)}</b><span>${r.areas?.length ? `${k.label} · ` : ''}${esc(bits.join(' · '))}${r.fainted === 'yes' ? ' · Fainted' : r.fainted === 'nearly' ? ' · Nearly fainted' : ''}${by ? ` · noted by ${esc(by.display_name)}` : ''}</span></div>
    ${r.severity ? `<span class="sev ${sevClass(r.severity)}">${r.severity}/10</span>` : ''}</button>`;
}

route('flares', async (el, _a, alive) => {
  const s = subject(), t = today(), mine = s.id === state.me.id;
  const head = `${backBar('', 'today')}<div class="on-hero"><div class="eyebrow">${mine ? '' : 'Logging for '}${esc(s.display_name)}</div><div class="h1 mt4">HSD tracker</div><p class="lead mt4">Log pain, dizzy spells and slipped joints as they happen, or later on.</p></div>`;
  el.innerHTML = frame({ heroH: 270, body: head + loadingHtml });
  const list = (await rows('flares', (q) => q.eq('member_id', s.id).gte('day', addDays(t, -90)).order('day', { ascending: false }))).sort(newestFirst);
  if (!alive()) return;
  const recent = list.filter((r) => r.day > addDays(t, -14));
  const days = [...new Set(recent.map((r) => r.day))];
  el.innerHTML = frame({ heroH: 270, body: `${head}
    <div class="card mt16"><div class="h2">What happened?</div>
      ${Object.entries(KINDS).map(([k, v]) => `<button class="list-row" data-act="add" data-k="${k}"><div class="icon-tile ${v.tile}">${icon(v.icon)}</div><div class="grow"><b>${v.label}</b><span>${{ pain: 'A joint or anywhere else that hurts', dizzy: 'Dizzy, faint or about to black out', slip: 'Popped out, partly or all the way' }[k]}</span></div><span class="chev">${icon('plus')}</span></button>`).join('')}</div>
    <a class="card mt16" href="#/flare-patterns" style="display:block"><div class="row"><div class="icon-tile t-violet">${icon('chart')}</div><div class="grow"><div class="h2">Patterns</div><div class="muted small">Where, when and what sets it off</div></div>${icon('right')}</div></a>
    ${days.length ? days.map((d) => `<div class="section-label">${esc(dayWord(d, t))}</div><div class="card">${recent.filter((r) => r.day === d).map(entry).join('')}</div>`).join('')
      : '<div class="card mt16 empty">Nothing logged in the last two weeks.</div>'}
    <a class="btn ghost mt16" href="#/report">${icon('file')} Doctor report</a>
    ${isAdultPrivate(s) ? `<p class="muted small center mt16">${icon('lock')} Private to ${mine ? 'you' : esc(s.display_name)} unless shared</p>` : ''}` });
  on(el, {
    add: (b) => flareSheet(s, { kind: b.dataset.k }, list),
    edit: (b) => flareSheet(s, list.find((r) => r.id === b.dataset.id), list),
  });
});

function flareSheet(s, r, past) {
  const isNew = !r.id, k = r.kind, t = today(), adult = isAdultPrivate(s);
  const d = {
    severity: isNew ? 5 : r.severity, areas: [...(r.areas || [])], doing: [...(r.doing || [])], felt: [...(r.felt || [])], helped: [...(r.helped || [])],
    lasted: r.lasted || null, impact: r.impact || null, fainted: r.fainted || null, shared: isNew ? shareDefault(s, 'flares') : r.shared,
  };
  // places used before come first
  const areas = [...new Set([...d.areas, ...past.flatMap((x) => x.areas || []), ...COMMON_AREAS])].slice(0, Math.max(14, d.areas.length));
  const many = (key, list) => `<div class="chips" data-many="${key}">${[...new Set([...list, ...d[key]])].map((x) => `<button class="chip ${d[key].includes(x) ? 'sel' : ''}" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>`;
  const one = (key, list) => `<div class="chips" data-one="${key}">${list.map(([v, l]) => `<button class="chip ${d[key] === v ? 'sel' : ''}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
  const sh = sheet(`<div class="sheet-head"><div><div class="eyebrow muted">${s.id === state.me.id ? '' : `Logging for ${esc(s.display_name)}`}</div><div class="h2">${KINDS[k].label}</div></div><button class="xbtn" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="field"><span>How bad? <b id="sevw" style="color:var(--text)"></b></span>
      <div class="scale" id="scale">${Array.from({ length: 10 }, (_, i) => `<button data-n="${i + 1}" style="background:${sevColour(i + 1)}">${i + 1}</button>`).join('')}</div></div>
    ${k === 'dizzy' ? '' : `<div class="field"><span>Where? Pick as many as you like</span><div class="chips" data-many="areas" id="areas">${areas.map((x) => `<button class="chip ${d.areas.includes(x) ? 'sel' : ''}" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <input class="input mt8" id="where" placeholder="Somewhere else? e.g. Left elbow" autocomplete="off"><div class="suggest" id="sugg"></div></div>`}
    ${k === 'dizzy' ? `<div class="field"><span>Did ${s.id === state.me.id ? 'you' : 'they'} faint?</span>${one('fainted', FAINT)}</div>` : ''}
    <div class="row gap8"><label class="field grow"><span>Day</span><input class="input" type="date" id="day" max="${t}" value="${r.day || t}"></label>
      <label class="field grow"><span>Time it started</span><input class="input" type="time" id="time" value="${isNew ? nowTime() : (r.at_time || '').slice(0, 5)}"></label></div>
    <div class="field"><span>What was happening?</span>${many('doing', DOING[k])}</div>
    <div class="field"><span>${k === 'dizzy' ? 'Anything with it?' : 'What was it like?'}</span>${many('felt', FELT[k])}</div>
    <div class="field"><span>How long did it last?</span>${one('lasted', LASTED.map((x) => [x, x]))}</div>
    <div class="field"><span>How much did it get in the way?</span>${one('impact', IMPACT)}</div>
    <div class="field"><span>What helped?</span>${many('helped', HELPED[k])}</div>
    <label class="field"><span>Note (optional)</span><input class="input" id="note" maxlength="1000" value="${esc(r.note || '')}" placeholder="Anything else worth telling the specialist"></label>
    ${adult ? `<div class="row between mt16"><div><b>Share with family</b><div class="muted small">Otherwise only ${s.id === state.me.id ? 'you' : esc(s.display_name)} can see it</div></div><button class="toggle ${d.shared ? 'on' : ''}" id="shr" aria-label="Share with family"></button></div>` : ''}
    <div class="pill-note mt16" id="soon" hidden>${SOON}</div>
    <div class="err mt12" id="err"></div>
    <button class="btn mt8" id="save">Save</button>
    ${isNew ? '' : `<button class="btn ghost mt12" id="del">${icon('trash')} Delete</button>`}`);
  const $ = (q) => sh.el.querySelector(q);
  const paint = () => {
    sh.el.querySelectorAll('#scale button').forEach((b) => b.classList.toggle('on', +b.dataset.n === d.severity));
    $('#sevw').textContent = d.severity ? `${d.severity} · ${SEV_WORDS[d.severity]}` : '';
    $('#soon').hidden = !needsDoctorSoon({ kind: k, ...d });
  };
  paint();
  sh.el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const manyOf = b.closest('[data-many]')?.dataset.many, oneOf = b.closest('[data-one]')?.dataset.one;
    if (b.dataset.n) d.severity = +b.dataset.n;
    else if (manyOf) {
      d[manyOf] = d[manyOf].includes(b.dataset.v) ? d[manyOf].filter((x) => x !== b.dataset.v) : [...d[manyOf], b.dataset.v];
      b.classList.toggle('sel', d[manyOf].includes(b.dataset.v));
    } else if (oneOf) {
      d[oneOf] = d[oneOf] === b.dataset.v ? null : b.dataset.v;
      b.parentElement.querySelectorAll('.chip').forEach((x) => x.classList.toggle('sel', x.dataset.v === d[oneOf]));
    } else if (b.dataset.p) addArea(b.dataset.p);
    else if (b.id === 'shr') { d.shared = !d.shared; b.classList.toggle('on', d.shared); }
    paint();
  });
  const addArea = (name) => {
    if (!d.areas.includes(name)) d.areas.push(name);
    const chip = [...$('#areas').children].find((x) => x.dataset.v === name);
    if (chip) chip.classList.add('sel');
    else $('#areas').insertAdjacentHTML('beforeend', `<button class="chip sel" data-v="${esc(name)}">${esc(name)}</button>`);
    $('#where').value = ''; $('#sugg').innerHTML = '';
  };
  $('#where')?.addEventListener('input', (e) => {
    $('#sugg').innerHTML = suggestParts(e.target.value).map((x) => `<button class="chip" data-p="${esc(x)}">${esc(x)}</button>`).join('');
  });
  $('#save').addEventListener('click', async () => {
    const typed = $('#where')?.value.trim();
    if (typed) addArea(typed[0].toUpperCase() + typed.slice(1));
    const day = $('#day').value;
    if (!day || day > t) { $('#err').textContent = 'Pick today or an earlier day.'; return; }
    if (k !== 'dizzy' && !d.areas.length) { $('#err').textContent = 'Pick where it was.'; return; }
    $('#save').disabled = true;
    const fields = { ...d, day, at_time: $('#time').value || null, note: $('#note').value.trim() || null };
    try {
      if (isNew) await insert('flares', { member_id: s.id, kind: k, ...fields }); else await update('flares', r.id, fields);
      sh.close(); toast('Saved'); redo();
    } catch (e) { $('#err').textContent = e.message; $('#save').disabled = false; }
  });
  $('#del')?.addEventListener('click', async () => {
    sh.close();
    if (!(await confirmBox('Delete this entry?', 'It will also disappear from the doctor report.', 'Delete', true))) return;
    try { await remove('flares', r.id); toast('Deleted'); redo(); } catch (e) { toast(e.message); }
  });
}

// =====================================================================
// Patterns
// =====================================================================
route('flare-patterns', async (el, _a, alive) => {
  const s = subject(), t = today(), from = addDays(t, -(range - 1));
  const head = `${backBar('', 'flares')}<div class="on-hero"><div class="eyebrow">${esc(s.display_name)}</div><div class="h1 mt4">Patterns</div></div>
    <div class="seg mt16">${[[30, 'Month'], [90, '3 months'], [180, '6 months']].map(([n, l]) => `<button data-act="range" data-n="${n}" class="${range === n ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  el.innerHTML = frame({ heroH: 175, body: head + loadingHtml });
  const handlers = { range: (b) => { range = +b.dataset.n; redo(); } };
  on(el, handlers);
  const list = await rows('flares', (q) => q.eq('member_id', s.id).gte('day', from).order('day'));
  if (!alive()) return;
  const days = Array.from({ length: range }, (_, i) => addDays(from, i));
  const bars = (title, items, total) => (items.length ? `<div class="bold mt16" style="font-size:14px">${title}</div>${items.slice(0, 5).map(([k, v]) =>
    `<div class="medrow"><div class="grow"><b>${esc(k[0].toUpperCase() + k.slice(1))}</b><div class="progress mt4"><b style="width:${(v / total) * 100}%"></b></div></div><span class="bold">${v}</span></div>`).join('')}` : '');
  const cards = Object.entries(KINDS).map(([k, v]) => {
    const st = kindStats(list, k);
    if (!st.count) return '';
    const worst = new Map();
    st.list.forEach((r) => worst.set(r.day, Math.max(worst.get(r.day) || 0, r.severity || 1)));
    return `<div class="section-label">${v.many}</div><div class="card">
      <div class="row gap8"><div class="est">${st.count}<small>${st.count === 1 ? 'Time' : 'Times'}</small></div><div class="est">${st.days}<small>${st.days === 1 ? 'Day' : 'Days'}</small></div><div class="est">${st.average ?? '–'}/10<small>Average</small></div><div class="est">${st.worst ?? '–'}/10<small>Worst</small></div></div>
      ${st.fainted.length || st.nearly ? `<p class="lead mt12" style="font-size:13.5px">Fainted ${st.fainted.length} time${st.fainted.length === 1 ? '' : 's'}, nearly fainted ${st.nearly}.</p>` : ''}
      <div class="heat mt12">${days.map((d) => `<i title="${fmtDay(d)}: ${worst.has(d) ? `${worst.get(d)}/10` : 'nothing logged'}" style="background:${worst.has(d) ? sevColour(worst.get(d)) : 'var(--track)'}"></i>`).join('')}</div>
      <div class="row between muted small mt4" style="font-weight:700"><span>${fmtDay(from)}</span><span>Today</span></div>
      ${bars('Where', st.areas, st.count)}${bars('What was happening', st.doing, st.count)}${bars('Time of day', st.time, st.count)}${bars(k === 'dizzy' ? 'Came with' : 'What it was like', st.felt, st.count)}${bars('What helped', st.helped, st.count)}</div>`;
  }).join('');
  el.innerHTML = frame({ heroH: 175, body: `${head}${cards || '<div class="card mt16 empty">Nothing logged in this time yet.</div>'}
    <p class="muted small mt16" style="line-height:1.5">The numbers count entries. A day with nothing logged may not have been a good day.</p>
    <a class="btn mt16" href="#/report">${icon('file')} See it in the doctor report</a>` });
  on(el, handlers);
});
