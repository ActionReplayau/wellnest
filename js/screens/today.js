// Today: the daily check-in
import { route, frame, go } from '../app.js';
import {
  esc, icon, avatar, toast, on, sheet, confirmBox, today, addDays, daysBetween, parseDay, fmtLong, fmtDay, greeting, sevClass, SEV_WORDS, sevColour,
  ring, loadingHtml, fmtClock, hoursText, round1, sleepHours,
} from '../util.js';
import {
  state, member, subject, loggable, amParent, isAdultPrivate, rows, insert, upsert, upsertSleep, update, remove, shareDefault, dueTimes, updateMember,
} from '../store.js';
import { routineCard } from './routine.js';
import { mealsToday, openMeal, openMenu } from './meals.js';
import { regionAt, suggestParts } from '../body.js';

const TREND = {
  same: ['equal', 'Same'], better: ['down-arrow', 'Better'], worse: ['up-arrow', 'Worse'], gone: ['check', 'Gone'],
};
const TILE = ['t-rose', 't-amber', 't-violet', 't-teal', 't-pink', 't-indigo', 't-green'];
const symIcon = (name) => {
  const n = name.toLowerCase();
  if (/head|migraine/.test(n)) return 'zap';
  if (/cough|throat|cold|flu|nose/.test(n)) return 'pulse';
  if (/tired|sleep/.test(n)) return 'moon';
  if (/rash|itch|skin/.test(n)) return 'drop';
  return 'spark';
};
let view = null;   // 'list' or 'body', remembered per person
let side = 'front';

async function load(sid, t) {
  const routineReady = routineCard().catch(() => ''); // the household checklist, never a reason to hold up the check-in
  const mealsReady = sid === state.me.id ? mealsToday().catch(() => '') : '';
  const [symptoms, meds, doses, sleep, weights, period, endo] = await Promise.all([
    rows('symptoms', (q) => q.eq('member_id', sid).lte('started_on', t).or(`ended_on.is.null,ended_on.gte.${t}`).order('started_on')),
    rows('medications', (q) => q.eq('member_id', sid).eq('active', true).order('created_at')),
    rows('medication_doses', (q) => q.eq('member_id', sid).eq('day', t)),
    rows('sleep_logs', (q) => q.eq('member_id', sid).eq('night_of', t)),
    rows('weight_logs', (q) => q.eq('member_id', sid).gte('day', addDays(t, -60)).order('day')),
    rows('period_days', (q) => q.eq('member_id', sid).eq('day', t)),
    rows('endo_logs', (q) => q.eq('member_id', sid).eq('day', t)),
  ]);
  // Last bedtime and wake time used, so the boxes start close to the usual times
  const lastTimes = await rows('sleep_logs', (q) => q.eq('member_id', sid).lt('night_of', t).not('bed_time', 'is', null)
    .order('night_of', { ascending: false }).limit(1)).then((r) => r[0] || null).catch(() => null);
  const ids = symptoms.map((s) => s.id);
  const checks = ids.length ? await rows('symptom_checks', (q) => q.in('symptom_id', ids).order('day')) : [];
  return { symptoms, checks, meds, doses, sleep: sleep[0] || null, lastTimes, weights, period: period[0] || null, endo: endo[0] || null, routine: await routineReady, meals: await mealsReady };
}

// latest severity before (or on) a day
function sevBefore(checks, symptomId, day, inclusive = false) {
  const list = checks.filter((c) => c.symptom_id === symptomId && (inclusive ? c.day <= day : c.day < day));
  return list.length ? list[list.length - 1].severity : null;
}

route('today', async (el, _a, alive) => {
  const t = today();
  const s = subject();
  const me = state.me;
  view = view || s.symptom_view || 'list';
  el.innerHTML = frame({ heroH: 300, tabs: 'today', body: header(s, t) + loadingHtml });
  const d = await load(s.id, t);
  if (!alive()) return;
  draw(el, s, t, d);
});

function header(s, t) {
  const me = state.me;
  const [hi, emoji] = greeting();
  const others = loggable();
  return `<div class="on-hero">
    <div class="row between" style="align-items:flex-start">
      <div class="grow"><div class="eyebrow">${esc(fmtLong(t))}</div>
        <div class="h1 mt4">${s.id === me.id ? `${hi}, ${esc(me.display_name)} ${emoji}` : `Logging for ${esc(s.display_name)}`}</div></div>
      <a class="round-btn" href="#/settings" aria-label="Settings">${icon('gear')}</a>
    </div>
    ${others.length > 1 || amParent() ? `<div class="logfor"><span class="eyebrow" style="flex:none">Logging for</span>
      ${others.map((m) => `<button data-act="subject" data-id="${m.id}" aria-label="${esc(m.display_name)}">${avatar(m, 40, m.id === s.id ? 'sel' : '')}</button>`).join('')}
      ${amParent() ? `<a href="#/add-person" aria-label="Add a person">${'<div class="av add" style="--s:40px">' + icon('plus') + '</div>'}</a>` : ''}
    </div>` : ''}
  </div>`;
}

function progress(s, d, t) {
  const items = [];
  const activeSyms = d.symptoms.filter((x) => !x.ended_on || x.ended_on === t);
  items.push(['Symptoms', activeSyms.every((x) => d.checks.some((c) => c.symptom_id === x.id && c.day === t))]);
  const dueMeds = d.meds.filter((m) => m.form !== 'eye_drop');
  const due = dueMeds.flatMap((m) => dueTimes(m, t).map((tm) => [m, tm]));
  if (due.length) items.push(['Meds', due.every(([m, tm]) => d.doses.some((x) => x.medication_id === m.id && x.scheduled_time === tm))]);
  items.push(['Sleep', !!d.sleep]);
  if (s.weight_on) items.push(['Weight', d.weights.some((w) => daysBetween(w.day, t) < 7)]);
  if (s.period_on && !s.uterus_removed) items.push(['Period', !!d.period]);
  if (s.endo_on) items.push(['Endo', !!d.endo]);
  if (s.eyes_on) {
    const drops = d.meds.filter((m) => m.form === 'eye_drop').flatMap((m) => dueTimes(m, t).map((tm) => [m, tm]));
    if (drops.length) items.push(['Eye drops', drops.every(([m, tm]) => d.doses.some((x) => x.medication_id === m.id && x.scheduled_time === tm))]);
  }
  return items;
}

function draw(el, s, t, d) {
  const items = progress(s, d, t);
  const done = items.filter((i) => i[1]).length;
  const left = items.length - done;
  const title = left === 0 ? 'All done for today!' : done === 0 ? 'Let\'s check in' : left <= 2 ? 'Nearly there!' : 'Good start';
  const sub = left === 0 ? 'Thanks. See you tomorrow.' : `${left} quick thing${left > 1 ? 's' : ''} left today`;
  const adult = isAdultPrivate(s), monday = parseDay(t).getDay() === 1;
  el.innerHTML = frame({ heroH: 300, tabs: 'today', body: `${header(s, t)}
    ${monday ? d.routine : ''}
    <div class="card mt16"><div class="row" style="gap:18px">${ring(done, items.length)}
      <div class="grow"><div class="h2">${title}</div><div class="muted small mt4" style="font-size:14px">${sub}</div>
      <div class="chips mt8">${items.map(([n, ok]) => `<span class="chip" ${ok ? 'style="color:var(--better)"' : ''}>${ok ? icon('check') : ''}${n}</span>`).join('')}</div></div></div></div>

    ${d.meals}
    <div class="seg mt16"><button data-act="view" data-v="list" class="${view === 'list' ? 'on' : ''}">${icon('list')} List</button>
      <button data-act="view" data-v="body" class="${view === 'body' ? 'on' : ''}">${icon('body')} Body</button></div>

    ${view === 'body' ? bodyView(d, t) : listView(s, d, t)}

    <button class="btn ghost mt12" data-act="add">${icon('plus')} Add a new symptom</button>

    ${medsCard(s, d, t)}
    ${sleepCard(s, d, adult)}
    ${s.weight_on ? weightCard(s, d, t, adult) : ''}
    ${trackerCards(s, d)}
    ${monday ? '' : d.routine}
    <p class="center muted small mt16">${icon('check')} Everything saves as you go</p>
  ` });
  wire(el, s, t, d);
}

// ---------- symptoms: list ----------
function listView(s, d, t) {
  const active = d.symptoms;
  if (!active.length) return `<div class="card mt16 empty">No symptoms. Feeling good? 🎉<br>Tap <b>Add a new symptom</b> if something comes up.</div>`;
  const ongoing = active.filter((x) => x.started_on < t);
  const fresh = active.filter((x) => x.started_on === t);
  return `${ongoing.length ? '<div class="section-label">Still going from yesterday</div>' : ''}${ongoing.map((x, i) => symCard(s, x, d, t, i)).join('')}
    ${fresh.length ? '<div class="section-label">New today</div>' : ''}${fresh.map((x, i) => symCard(s, x, d, t, i + ongoing.length)).join('')}`;
}

function symCard(s, x, d, t, i) {
  const todays = d.checks.find((c) => c.symptom_id === x.id && c.day === t);
  const sev = todays?.severity ?? sevBefore(d.checks, x.id, t) ?? 5;
  const dayN = daysBetween(x.started_on, t) + 1;
  const isNew = x.started_on === t;
  const by = todays && todays.logged_by !== x.member_id ? member(todays.logged_by) : null;
  if (x.ended_on === t) {
    return `<div class="card sym-done"><div class="sym-head"><div class="icon-tile ${TILE[i % TILE.length]}">${icon(symIcon(x.name))}</div>
      <div class="grow"><div class="h2">${esc(x.name)}</div><div class="muted small">${esc(x.body_area || '')} · gone today</div></div>
      <button class="chip" data-act="undo-gone" data-id="${x.id}">Undo</button></div></div>`;
  }
  return `<div class="card"><div class="sym-head"><div class="icon-tile ${TILE[i % TILE.length]}">${icon(symIcon(x.name))}</div>
    <div class="grow"><div class="h2">${esc(x.name)}</div><div class="muted small" style="font-size:13.5px">${esc(x.body_area || 'No place set')} · ${isNew ? 'new today' : `day ${dayN}`}</div></div>
    <button class="sev ${sevClass(sev)}" data-act="sev" data-id="${x.id}" aria-label="Change how bad">${sev}/10</button></div>
    ${isNew ? '' : `<div class="status-row">${Object.entries(TREND).map(([k, [ic, label]]) =>
      `<button class="sbtn ${k} ${todays?.trend === k ? 'on' : ''}" data-act="trend" data-id="${x.id}" data-t="${k}">${icon(ic)}${label}</button>`).join('')}</div>`}
    <div class="row between mt8" style="min-height:26px">
      <div class="by grow">${by ? `${avatar(by, 18)} Noted by ${esc(by.display_name)}` : x.note ? esc(x.note) : ''}</div>
      ${isAdultPrivate(s) ? shareChip('symptoms', x.id, x.shared) : ''}
      ${isNew ? `<button class="chip" data-act="trend" data-id="${x.id}" data-t="gone">${icon('check')} Gone</button>` : ''}
      <button class="chip" data-act="edit" data-id="${x.id}" aria-label="Edit ${esc(x.name)}">${icon('edit')} Edit</button>
    </div></div>`;
}

export const shareChip = (table, id, shared) =>
  `<button class="sharechip ${shared ? 'on' : ''}" data-act="share" data-table="${table}" data-id="${id}">${icon(shared ? 'users' : 'lock')} ${shared ? 'Shared' : 'Only you'}</button>`;

// ---------- symptoms: body ----------
function bodyView(d, t) {
  const syms = d.symptoms.filter((x) => x.body_x != null && (x.body_side || 'front') === side && x.ended_on !== t);
  const H = 470, figW = 206, figH = 442, top = 10;
  const spots = syms.map((x) => {
    const sev = sevBefore(d.checks, x.id, t, true) ?? 5;
    return { x, sev, px: x.body_x, py: top + (x.body_y / 100) * figH };
  });
  const leftTags = spots.filter((p) => p.px < 50).sort((a, b) => a.py - b.py);
  const rightTags = spots.filter((p) => p.px >= 50).sort((a, b) => a.py - b.py);
  const place = (list) => { let last = -999; list.forEach((p) => { p.ty = Math.max(p.py - 30, last + 92); last = p.ty; }); };
  place(leftTags); place(rightTags);
  const tag = (p, leftSide) => `<button class="tag" data-act="sev" data-id="${p.x.id}" style="${leftSide ? 'left:0' : 'right:0'};top:${p.ty}px">
      <b>${esc(p.x.name)}</b><span>${esc(p.x.body_area || '')}</span><div class="sev ${sevClass(p.sev)}">${p.sev}/10</div></button>`;
  return `<div class="bodywrap" style="height:${Math.max(H, ...[...leftTags, ...rightTags].map((p) => p.ty + 100))}px">
    <div class="side-badge"><div data-act="side" data-s="front" class="${side === 'front' ? 'on' : ''}">Front</div><div data-act="side" data-s="back" class="${side === 'back' ? 'on' : ''}">Back</div></div>
    <div class="figure ${side}" data-act="tapbody"><div class="glow"></div><div class="fill"></div></div>
    <svg class="lines" id="lines"></svg>
    ${spots.map((p) => `<div class="spot ${sevClass(p.sev)}" style="left:calc(50% - 103px + ${(p.px / 100) * figW}px);top:${p.py}px"></div>`).join('')}
    ${leftTags.map((p) => tag(p, true)).join('')}${rightTags.map((p) => tag(p, false)).join('')}
  </div>
  <div class="bodyhint"><span class="chip">${icon('plus')} Tap the body to add a symptom</span></div>`;
}

function drawLines(el) {
  const wrap = el.querySelector('.bodywrap'); if (!wrap) return;
  const svg = wrap.querySelector('#lines'); const box = wrap.getBoundingClientRect();
  const spots = [...wrap.querySelectorAll('.spot')], tags = [...wrap.querySelectorAll('.tag')];
  svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  svg.innerHTML = spots.map((sp, i) => {
    const tg = tags[i]; if (!tg) return '';
    const a = sp.getBoundingClientRect(), b = tg.getBoundingClientRect();
    const x1 = a.left + a.width / 2 - box.left, y1 = a.top + a.height / 2 - box.top;
    const leftSide = b.left - box.left < box.width / 2;
    const x2 = leftSide ? b.right - box.left : b.left - box.left, y2 = b.top + b.height / 2 - box.top;
    const c = getComputedStyle(sp).getPropertyValue('--c') || '#A855F7';
    const mx = leftSide ? x2 + 14 : x2 - 14;
    return `<polyline points="${x1},${y1} ${mx},${y2} ${x2},${y2}" fill="none" stroke="${c}" stroke-width="2" opacity=".9"/><circle cx="${x2}" cy="${y2}" r="4" fill="${c}"/>`;
  }).join('');
}

// ---------- meds ----------
function medsCard(s, d, t) {
  const meds = d.meds.filter((m) => m.form !== 'eye_drop');
  const due = meds.flatMap((m) => dueTimes(m, t).map((tm) => [m, tm]));
  const taken = due.filter(([m, tm]) => d.doses.some((x) => x.medication_id === m.id && x.scheduled_time === tm)).length;
  const asNeeded = meds.filter((m) => m.schedule === 'as_needed');
  return `<div class="section-label">Medications</div><div class="card">
    <div class="row between"><div class="row"><div class="icon-tile t-violet">${icon('pill')}</div><div><div class="h2">Medications</div>
      <div class="muted small">${due.length ? `${taken} of ${due.length} taken` : meds.length ? 'Only when needed' : 'None set up yet'}</div></div></div>
      <a class="linkbtn" href="#/meds">Edit</a></div>
    <div class="mt8">${due.map(([m, tm]) => {
      const dose = d.doses.find((x) => x.medication_id === m.id && x.scheduled_time === tm);
      return `<div class="medrow"><div class="grow"><b>${esc(m.name)}</b><span>${esc(m.dose || '')}${m.dose ? ' · ' : ''}${fmtClock(tm)}</span></div>
        <button class="takebtn ${dose ? 'on' : ''}" data-act="dose" data-id="${m.id}" data-tm="${tm}">${dose ? icon('check') + ' Taken' : 'Not yet'}</button></div>`;
    }).join('')}
    ${asNeeded.map((m) => {
      const n = d.doses.filter((x) => x.medication_id === m.id).length;
      return `<div class="medrow"><div class="grow"><b>${esc(m.name)}</b><span>${esc(m.dose || '')} · when needed${n ? ` · used ${n}× today` : ''}</span></div>
        <button class="takebtn" data-act="prn" data-id="${m.id}">${icon('plus')} Used now</button></div>`;
    }).join('')}
    ${!meds.length ? '<a class="btn ghost small mt8" href="#/meds">Add a regular medicine</a>' : ''}</div></div>`;
}

// ---------- sleep ----------
const FACES = ['😫', '😕', '😐', '🙂', '😄'];
const FACE_WORDS = ['Awful', 'Poor', 'OK', 'Good', 'Great'];
const hrsHtml = (h) => (h == null ? '–' : hoursText(h).replace(/h /, '<small>h</small> ').replace(/m$/, '<small>m</small>'));
const hhmm = (t) => (t ? t.slice(0, 5) : '');
function sleepCard(s, d, adult) {
  const sl = d.sleep;
  const bed = hhmm(sl?.bed_time) || (sl ? '' : hhmm(d.lastTimes?.bed_time) || '22:30');
  const wake = hhmm(sl?.wake_time) || (sl ? '' : hhmm(d.lastTimes?.wake_time) || '07:00');
  const h = sleepHours(bed, wake) ?? sl?.hours ?? null;
  const status = sl ? (sl.bed_time ? `Saved · ${fmtClock(sl.bed_time)} to ${fmtClock(sl.wake_time)}` : 'Saved · add your times to update it') : 'When did you go to sleep and wake up?';
  return `<div class="section-label">Sleep</div><div class="card">
    <div class="row between"><div class="row"><div class="icon-tile t-indigo">${icon('moon')}</div><div><div class="h2">Last night</div>
      <div class="muted small" id="sleepStatus">${status}</div></div></div>
      ${adult && sl ? shareChip('sleep_logs', sl.id, sl.shared) : ''}</div>
    <div class="sleeptimes mt12">
      <label class="field"><span>${icon('moon')} Went to sleep</span><input class="input" type="time" id="bedT" value="${bed}"></label>
      <label class="field"><span>${icon('sun')} Woke up</span><input class="input" type="time" id="wakeT" value="${wake}"></label>
    </div>
    <div class="row between mt12" style="align-items:center"><div><div class="muted small bold">Hours slept</div><div class="bigval" id="hrs">${hrsHtml(h)}</div></div>
      <button class="btn small" data-act="sleep" id="sleepSave">${sl ? 'Update' : 'Save'}</button></div>
    <div class="mt12 bold" style="font-size:14px">How well?</div>
    <div class="faces">${FACES.map((f, i) => `<button data-act="quality" data-q="${i + 1}" class="${sl?.quality === i + 1 ? 'on' : ''}" aria-label="${FACE_WORDS[i]}">${f}</button>`).join('')}</div>
  </div>`;
}

// ---------- weight ----------
function weightCard(s, d, t, adult) {
  const last = d.weights[d.weights.length - 1];
  const weekAgo = d.weights.filter((w) => daysBetween(w.day, t) >= 6).pop();
  const diff = last && weekAgo && last.id !== weekAgo.id ? round1(last.kg - weekAgo.kg) : null;
  const todays = d.weights.find((w) => w.day === t);
  return `<div class="section-label">Weight</div><div class="card">
    <div class="row between"><div class="row"><div class="icon-tile t-teal">${icon('scale')}</div><div><div class="h2">Weight</div>
      <div class="muted small">Weekly · optional${last ? ` · last ${fmtDay(last.day)}` : ''}</div></div></div>
      ${adult && todays ? shareChip('weight_logs', todays.id, todays.shared) : adult ? `<span class="sharechip">${icon(s.share_weight ? 'users' : 'lock')} ${s.share_weight ? 'Shared' : 'Only you'}</span>` : ''}</div>
    <div class="inline-input mt12"><input class="input" id="kg" type="number" inputmode="decimal" step="0.1" min="1" max="400" placeholder="${last ? last.kg : 'kg'}" value="${todays ? todays.kg : ''}" style="max-width:140px">
      <span class="unit">kg</span><button class="btn small" data-act="weight">Save</button></div>
    ${diff != null ? `<div class="muted small mt8" style="font-weight:700">${diff < 0 ? '▼' : diff > 0 ? '▲' : '='} ${Math.abs(diff)} kg this week</div>` : ''}
  </div>`;
}

// ---------- tracker shortcuts ----------
function trackerCards(s, d) {
  const cards = [];
  if (s.period_on && !s.uterus_removed) cards.push(['period', 't-pink', 'flower', 'Period tracker', d.period ? `Today: ${d.period.flow || 'logged'}` : 'Tap to log today']);
  if (s.endo_on) cards.push(['endo', 't-rose', 'pulse', 'Endo tracker', d.endo ? `Pelvic pain today: ${d.endo.pelvic_pain ?? '–'}/10` : 'Tap to log today']);
  if (s.flares_on) cards.push(['flares', 't-rose', 'zap', 'HSD tracker', 'Pain, dizzy spells, slipped joints']);
  if (s.eyes_on) cards.push(['eyes', 't-teal', 'eye', 'Eye care', 'Drops and eye pressure']);
  if (s.workouts_on) cards.push(['workouts', 't-green', 'dumbbell', 'Workouts', 'Today\'s plan and guided sessions']);
  if (state.me.meals_on) cards.push(['meals', 't-amber', 'fork', 'Meals and shopping', 'This week\'s menu and shopping list']);
  if (!cards.length) return '';
  return `<div class="section-label">My trackers</div><div class="card">${cards.map(([r, tile, ic, name, sub]) =>
    `<a class="list-row" href="#/${r}"><div class="icon-tile ${tile}">${icon(ic)}</div><div class="grow"><b>${name}</b><span>${esc(sub)}</span></div><span class="chev">${icon('right')}</span></a>`).join('')}</div>`;
}

// ---------- actions ----------
function wire(el, s, t, d) {
  const redraw = async () => { const nd = await load(s.id, t); draw(el, s, t, nd); };
  if (view === 'body') requestAnimationFrame(() => drawLines(el));

  const bedT = el.querySelector('#bedT'), wakeT = el.querySelector('#wakeT');
  const sleepTimes = () => {
    const bed = bedT?.value || '', wake = wakeT?.value || '';
    const hours = sleepHours(bed, wake);
    return hours == null ? null : { bed_time: bed, wake_time: wake, hours };
  };
  const saveSleep = async (fields) => {
    try {
      const row = await upsertSleep({
        member_id: s.id, night_of: t, hours: d.sleep?.hours ?? null, quality: d.sleep?.quality ?? null,
        shared: d.sleep?.shared ?? shareDefault(s, 'sleep'), ...fields,
      });
      d.sleep = row; draw(el, s, t, d);
      return true;
    } catch (e) { toast(e.message); return false; }
  };
  const showHours = () => { const x = sleepTimes(); el.querySelector('#hrs').innerHTML = hrsHtml(x ? x.hours : d.sleep?.hours ?? null); };
  bedT?.addEventListener('input', showHours); wakeT?.addEventListener('input', showHours);
  bedT?.addEventListener('change', showHours); wakeT?.addEventListener('change', showHours);

  on(el, {
    meal: (b) => openMeal(b.dataset.id), menu: openMenu,
    subject: (b) => { state.subjectId = b.dataset.id; view = null; go('today'); },
    view: async (b) => {
      view = b.dataset.v; draw(el, s, t, d);
      if (s.id === state.me.id) updateMember(s.id, { symptom_view: view }).catch(() => {});
    },
    side: (b) => { side = b.dataset.s; draw(el, s, t, d); },
    tapbody: (fig, e) => {
      const r = fig.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 100, y = ((e.clientY - r.top) / r.height) * 100;
      addSymptom(s, t, { x, y, side, area: regionAt(x, y, side) }, redraw);
    },
    add: () => addSymptom(s, t, null, redraw),
    trend: async (b) => {
      const x = d.symptoms.find((y) => y.id === b.dataset.id);
      const k = b.dataset.t;
      const todays = d.checks.find((c) => c.symptom_id === x.id && c.day === t);
      const prev = sevBefore(d.checks, x.id, t) ?? todays?.severity ?? 5;
      // Keep a number already picked for today if it fits the button, otherwise move one step from yesterday
      const now = todays?.severity;
      const fits = now != null && (k === 'better' ? now < prev : k === 'worse' ? now > prev : k === 'gone');
      const sev = fits ? now : k === 'better' ? Math.max(1, prev - 1) : k === 'worse' ? Math.min(10, prev + 1) : prev;
      try {
        await upsert('symptom_checks', { symptom_id: x.id, member_id: s.id, day: t, severity: x.started_on === t ? (todays?.severity ?? prev) : sev, trend: x.started_on === t && k !== 'gone' ? 'new' : k, shared: x.shared }, 'symptom_id,day');
        if (k === 'gone') await update('symptoms', x.id, { ended_on: t });
        else if (x.ended_on) await update('symptoms', x.id, { ended_on: null });
        if (k === 'gone') toast(`Great, ${x.name.toLowerCase()} is gone 🎉`);
        redraw();
      } catch (e) { toast(e.message); }
    },
    'undo-gone': async (b) => {
      const x = d.symptoms.find((y) => y.id === b.dataset.id);
      try {
        await update('symptoms', x.id, { ended_on: null });
        const c = d.checks.find((c2) => c2.symptom_id === x.id && c2.day === t);
        if (c) await remove('symptom_checks', c.id);
        redraw();
      } catch (e) { toast(e.message); }
    },
    sev: (b) => editSymptom(s, t, d, b.dataset.id, redraw),
    edit: (b) => editSymptom(s, t, d, b.dataset.id, redraw),
    share: async (b) => {
      const table = b.dataset.table, id = b.dataset.id;
      const was = b.classList.contains('on');
      try {
        await update(table, id, { shared: !was });
        if (table === 'symptoms') {
          const ids = d.checks.filter((c) => c.symptom_id === id).map((c) => c.id);
          for (const cid of ids) await update('symptom_checks', cid, { shared: !was });
        }
        toast(!was ? 'Shared with the family' : 'Now only you can see this');
        redraw();
      } catch (e) { toast(e.message); }
    },
    dose: async (b) => {
      const m = d.meds.find((x) => x.id === b.dataset.id), tm = b.dataset.tm;
      const dose = d.doses.find((x) => x.medication_id === m.id && x.scheduled_time === tm);
      try {
        if (dose) await remove('medication_doses', dose.id);
        else await insert('medication_doses', { medication_id: m.id, member_id: s.id, day: t, scheduled_time: tm, shared: m.shared });
        redraw();
      } catch (e) { toast(e.message); }
    },
    prn: async (b) => {
      const m = d.meds.find((x) => x.id === b.dataset.id);
      try { await insert('medication_doses', { medication_id: m.id, member_id: s.id, day: t, scheduled_time: null, shared: m.shared }); toast(`${m.name} noted`); redraw(); } catch (e) { toast(e.message); }
    },
    sleep: async () => {
      const x = sleepTimes();
      if (!x) return toast('Pick the time you went to sleep and the time you woke up');
      if (x.hours > 20) return toast('That\'s over 20 hours. Check the times.');
      if (await saveSleep(x)) toast(`Sleep saved · ${hoursText(x.hours)}`);
    },
    quality: (b) => {
      const x = sleepTimes();
      if (!x && !d.sleep) return toast('Pick your sleep times first');
      return saveSleep({ quality: +b.dataset.q, ...(x || {}) });
    },
    weight: async () => {
      const kg = parseFloat(el.querySelector('#kg').value);
      if (!(kg > 0 && kg < 400)) return toast('Type your weight in kg');
      try {
        await upsert('weight_logs', { member_id: s.id, day: t, kg, shared: shareDefault(s, 'weight') }, 'member_id,day');
        toast('Weight saved'); redraw();
      } catch (e) { toast(e.message); }
    },
  });
}

// ---------- add or edit a symptom ----------
const KINDS = ['Headache', 'Ache', 'Sharp pain', 'Sore', 'Stiff', 'Itchy', 'Rash', 'Swelling', 'Cough', 'Sore throat', 'Blocked nose', 'Feeling sick', 'Tummy ache', 'Tired', 'Dizzy'];
const addSymptom = (s, t, spot, done) => symptomSheet(s, t, { spot, done });
const editSymptom = (s, t, d, id, done) => {
  const x = d.symptoms.find((y) => y.id === id);
  symptomSheet(s, t, { x, checks: d.checks.filter((c) => c.symptom_id === id), done });
};

// x is the symptom being edited, or nothing when adding a new one
function symptomSheet(s, t, { spot = null, x = null, checks = [], done }) {
  const todays = checks.find((c) => c.day === t);
  const prev = x ? sevBefore(checks, x.id, t) : null;
  const firstDay = checks[0]?.day || t;   // it can't have started after it was first logged
  let sev = x ? todays?.severity ?? prev ?? 5 : 4;
  let sevPicked = false, started = x ? x.started_on : t;
  if (x && x.body_x != null) spot = { x: +x.body_x, y: +x.body_y, side: x.body_side || 'front' };
  let mapSide = spot?.side || 'front';
  const adult = isAdultPrivate(s);
  let shared = x ? x.shared : shareDefault(s, 'symptoms') || !adult;
  const quickDays = [[t, 'Today'], [addDays(t, -1), 'Yesterday']];
  const otherDay = !quickDays.some(([day]) => day === started);
  const sevField = `<div class="field"><span>${x ? 'How bad today?' : 'How bad?'} <b id="sevw" style="color:var(--text)">${sev} · ${SEV_WORDS[sev]}</b></span>
      <div class="scale" id="scale">${Array.from({ length: 10 }, (_, i) => `<button data-n="${i + 1}" style="background:${sevColour(i + 1)}" class="${i + 1 === sev ? 'on' : ''}">${i + 1}</button>`).join('')}</div>
      ${prev != null ? `<div class="muted small mt8">Last time it was ${prev}/10</div>` : ''}</div>`;
  const sh = sheet(`<div class="sheet-head"><div><div class="eyebrow muted">${s.id === state.me.id ? '' : `Logging for ${esc(s.display_name)}`}</div><div class="h2">${x ? 'Edit symptom' : 'New symptom'}</div></div><button class="xbtn" data-close aria-label="Close">${icon('x')}</button></div>
    ${x ? sevField : ''}
    <label class="field"><span>What is it?</span><input class="input" id="nm" value="${esc(x?.name || '')}" placeholder="e.g. Headache" autocomplete="off"></label>
    ${x ? '' : `<div class="chips mt8" id="kinds">${KINDS.map((k) => `<button class="chip" data-k="${k}">${k}</button>`).join('')}</div>`}
    <label class="field"><span>Where${spot && !x ? ` · ${spot.side} view` : ''}</span><input class="input" id="where" value="${esc(x ? x.body_area || '' : spot?.area || '')}" placeholder="e.g. Left knee" autocomplete="off"></label>
    <div class="suggest" id="sugg"></div>
    ${x ? `<button class="chip mt8" id="mapbtn">${icon('body')} <span>${spot ? 'Move the dot on the body' : 'Show it on the body'}</span></button><div id="map"></div>` : ''}
    ${x ? '' : sevField}
    <div class="field"><span>Started</span><div class="chips" id="when">
      ${quickDays.map(([day, label]) => `<button class="chip ${day === started ? 'sel' : ''}" data-d="${day}">${label}</button>`).join('')}
      <label class="chip ${otherDay ? 'sel' : ''}" style="position:relative">${icon('cal')} <span id="pickedDay">${otherDay ? fmtDay(started) : 'Pick a day'}</span><input type="date" id="day" max="${firstDay}" value="${otherDay ? started : ''}" style="position:absolute;inset:0;opacity:0"></label></div></div>
    <label class="field"><span>Note (optional)</span><input class="input" id="note" value="${esc(x?.note || '')}" placeholder="e.g. after gardening"></label>
    ${adult ? `<div class="row between mt16"><div><b>Share with family</b><div class="muted small">Otherwise only you can see it</div></div><button class="toggle ${shared ? 'on' : ''}" id="shr" aria-label="Share with family"></button></div>` : ''}
    <div class="err mt12" id="err"></div>
    <button class="btn mt8" id="save">${x ? 'Save changes' : 'Add symptom'}</button>
    ${x ? `<button class="btn ghost mt12" id="del">${icon('trash')} Delete this symptom</button>` : ''}`);
  const $ = (q) => sh.el.querySelector(q);

  // the body, for placing or moving the dot while editing
  const drawMap = () => {
    $('#map').innerHTML = `<div class="muted small mt12">Tap the body where it is.</div><div class="bodywrap">
      <div class="side-badge"><div data-s="front" class="${mapSide === 'front' ? 'on' : ''}">Front</div><div data-s="back" class="${mapSide === 'back' ? 'on' : ''}">Back</div></div>
      <div class="figure ${mapSide}"><div class="glow"></div><div class="fill"></div>
        ${spot && spot.side === mapSide ? `<div class="spot ${sevClass(sev)}" style="left:${spot.x}%;top:${spot.y}%"></div>` : ''}</div></div>
      ${spot ? `<div class="center"><button class="chip" data-nodot>${icon('x')} Take the dot off</button></div>` : ''}`;
  };
  $('#mapbtn')?.addEventListener('click', () => { if ($('#map').innerHTML) $('#map').innerHTML = ''; else drawMap(); });
  $('#map')?.addEventListener('click', (e) => {
    const sideBtn = e.target.closest('[data-s]'), fig = e.target.closest('.figure');
    if (sideBtn) mapSide = sideBtn.dataset.s;
    else if (e.target.closest('[data-nodot]')) spot = null;
    else if (fig) {
      const r = fig.getBoundingClientRect();
      spot = { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100, side: mapSide };
      $('#where').value = regionAt(spot.x, spot.y, mapSide); $('#sugg').innerHTML = '';
    } else return;
    drawMap();
  });
  // a new place typed in: show the dot so it can be moved to match
  const whereChanged = () => { if (x && spot && !$('#map').innerHTML && $('#where').value.trim() !== (x.body_area || '')) drawMap(); };

  const showSugg = () => {
    const list = suggestParts($('#where').value).filter((p) => p.toLowerCase() !== $('#where').value.toLowerCase());
    $('#sugg').innerHTML = list.map((p) => `<button class="chip" data-p="${esc(p)}">${esc(p)}</button>`).join('');
  };
  $('#where').addEventListener('input', () => { showSugg(); whereChanged(); });
  $('#sugg').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) { $('#where').value = b.dataset.p; $('#sugg').innerHTML = ''; whereChanged(); } });
  $('#kinds')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    $('#nm').value = b.dataset.k;
    sh.el.querySelectorAll('#kinds .chip').forEach((c) => c.classList.toggle('sel', c === b));
  });
  $('#scale').addEventListener('click', (e) => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    sev = +b.dataset.n; sevPicked = true; sh.el.querySelectorAll('#scale button').forEach((c) => c.classList.toggle('on', c === b));
    $('#sevw').textContent = `${sev} · ${SEV_WORDS[sev]}`;
  });
  $('#when').addEventListener('click', (e) => {
    const b = e.target.closest('[data-d]'); if (!b) return;
    started = b.dataset.d; sh.el.querySelectorAll('#when .chip').forEach((c) => c.classList.toggle('sel', c === b));
    $('#pickedDay').textContent = 'Pick a day';
  });
  $('#day').addEventListener('change', (e) => {
    if (!e.target.value) return;
    started = e.target.value; sh.el.querySelectorAll('#when .chip').forEach((c) => c.classList.toggle('sel', c.contains(e.target)));
    $('#pickedDay').textContent = fmtDay(started);
  });
  $('#shr')?.addEventListener('click', (e) => { shared = !shared; e.currentTarget.classList.toggle('on', shared); });

  const saveEdit = async (fields) => {
    await update('symptoms', x.id, { ...fields, kind: fields.name === x.name ? x.kind : fields.name });
    if (shared !== x.shared) for (const c of checks) await update('symptom_checks', c.id, { shared });
    // Only counts as today's check-in if a number was tapped
    if (sevPicked) {
      const trend = started === t ? 'new' : prev == null ? todays?.trend || 'same' : sev < prev ? 'better' : sev > prev ? 'worse' : 'same';
      await upsert('symptom_checks', { symptom_id: x.id, member_id: s.id, day: t, severity: sev, trend, shared }, 'symptom_id,day');
    }
  };
  $('#save').addEventListener('click', async () => {
    const name = $('#nm').value.trim();
    if (!name) { $('#err').textContent = 'Say what it is, for example "Headache".'; return; }
    if (started > t) { $('#err').textContent = 'The start day can\'t be in the future.'; return; }
    if (x && started !== x.started_on && started > firstDay) { $('#err').textContent = `You first logged this on ${fmtDay(firstDay)}, so it can't have started after that.`; return; }
    $('#save').disabled = true;
    const fields = {
      name: name[0].toUpperCase() + name.slice(1), body_area: $('#where').value.trim() || null,
      body_side: spot?.side || null, body_x: spot ? Math.round(spot.x * 100) / 100 : null, body_y: spot ? Math.round(spot.y * 100) / 100 : null,
      started_on: started, note: $('#note').value.trim() || null, shared,
    };
    try {
      if (x) await saveEdit(fields);
      else {
        const sym = await insert('symptoms', { member_id: s.id, kind: name, ...fields });
        await insert('symptom_checks', { symptom_id: sym.id, member_id: s.id, day: t, severity: sev, trend: 'new', shared });
      }
      sh.close(); toast(x ? 'Changes saved' : 'Symptom added'); done();
    } catch (e) { $('#err').textContent = e.message; $('#save').disabled = false; }
  });
  $('#del')?.addEventListener('click', async () => {
    if (!(await confirmBox('Delete this symptom?', `${x.name} and its history will be removed.`, 'Delete', true))) return;
    try { await remove('symptoms', x.id); sh.close(); done(); } catch (e) { toast(e.message); }
  });
  if (!x) setTimeout(() => $('#nm').focus(), 250);
}
