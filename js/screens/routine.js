// The Monday checklist, and each adult's own four-week wellbeing reviews
import { route, frame, backBar, go } from '../app.js';
import { esc, icon, toast, ageOn, on, sheet, confirmBox, today, addDays, parseDay, fmtDay, loadingHtml } from '../util.js';
import { sb, state, amParent, rows, upsert, update, remove, updateMember, errText } from '../store.js';
import { QUESTIONS, reviewName, nextReview, compared, sinceLast, longLook, clinicTable } from '../reviews.js';
import { weekSummary, showWeek } from './meals.js';
import { celebrate } from '../badges.js';
import { safety } from './workouts.js';

const redo = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
const mondayOf = (d) => addDays(d, -((parseDay(d).getDay() + 6) % 7));
export const routineOn = () => !!(state.me?.routine_on && amParent());

const myReviews = () => rows('wellbeing_reviews', (q) => q.eq('member_id', state.me.id).order('week'));
const myStart = async () => (state.me.workouts_on ? (await rows('workout_profiles', (q) => q.eq('member_id', state.me.id)))[0]?.start_date : null);

// Everything on this week's checklist. Most rows tick themselves when the real thing has been done.
async function checklist() {
  const me = state.me, w = mondayOf(today());
  const [marks, meals, sessions, reviews, start] = await Promise.all([
    rows('weekly_checks', (q) => q.eq('week_start', w)),
    me.meals_on ? weekSummary(w) : null,
    me.workouts_on ? rows('workout_sessions', (q) => q.eq('member_id', me.id).eq('day', w)) : [],
    myReviews(), myStart(),
  ]);
  const list = state.members.filter((m) => m.role === 'parent' && (m.id === me.id || m.routine_on) && m.weighin_on !== false)
    .map((m) => ({ key: `weigh:${m.id}`, label: `${m.display_name}'s weigh-in`, sub: 'Optional. Record the weight in your usual health app.' }));
  if (meals) {
    const n = (k, one, many) => (meals[k] ? `${meals[k]} ${meals[k] === 1 ? one : many} chosen` : 'Nothing chosen yet');
    list.push(
      { key: 'breakfast', label: 'Choose breakfasts', sub: n('breakfast', 'breakfast', 'breakfasts'), auto: meals.breakfast > 0, to: 'recipes', slot: 'breakfast' },
      { key: 'lunch', label: 'Choose lunches', sub: n('lunch', 'lunch', 'lunches'), auto: meals.lunch > 0, to: 'recipes', slot: 'lunch' },
      { key: 'dinner', label: 'Choose dinners', sub: n('dinner', 'dinner', 'dinners'), auto: meals.dinner > 0, to: 'recipes', slot: 'dinner' },
      { key: 'familiar', label: 'Choose familiar foods', sub: n('familiar', 'familiar option', 'familiar options'), auto: meals.familiar > 0, to: 'meals' },
      { key: 'list', label: 'Check the shopping list', sub: meals.total ? `${meals.total} ${meals.total === 1 ? 'item' : 'items'} on the list` : 'Fills itself in from your meals', to: 'shopping' },
      { key: 'shop', label: 'Do the grocery shopping', sub: meals.total ? (meals.left ? `${meals.left} still to get` : 'Everything is ticked off') : 'Ticks itself when the list is done', auto: meals.total > 0 && !meals.left, to: 'shopping' },
    );
  }
  if (me.workouts_on) list.push({ key: `workout:${me.id}`, label: 'Do Monday\'s workout', sub: sessions.length ? 'Done, well done' : 'Resting or going gently is fine too', auto: sessions.length > 0, to: 'workouts' });
  const next = nextReview(reviews, start, today()), did = reviews.find((r) => r.day >= w);
  if (next.due) list.push({ key: `review:${me.id}`, label: next.week ? `Do your week ${next.week} review` : 'Do your first wellbeing review', sub: 'Private to you, about 3 minutes', to: 'reviews', noTick: true });
  else if (did) list.push({ key: `review:${me.id}`, label: 'Wellbeing review', sub: `${reviewName(did.week)} saved`, auto: true, to: 'reviews', noTick: true });
  list.forEach((i) => { const m = marks.find((x) => x.key === i.key); i.state = i.auto ? 'done' : m?.status || 'open'; });
  return { w, list, next, left: list.filter((i) => i.state === 'open').length };
}

// The card on Today: a full welcome on Mondays, one quiet line on other days
export async function routineCard() {
  if (!routineOn()) return '';
  const c = await checklist(), monday = parseDay(today()).getDay() === 1, done = c.list.length - c.left;
  if (monday) {
    const upNext = c.list.filter((i) => i.state === 'open').slice(0, 3);
    return `<a class="card mon mt16" href="#/monday"><div class="row between"><div><div class="eyebrow">Monday reset</div><div class="h2 mt4">${c.left ? 'Set up your week' : 'Your week is ready 🎉'}</div></div><div class="moncount">${done}/${c.list.length}</div></div>
      <div class="progress mt12"><b style="width:${c.list.length ? (done / c.list.length) * 100 : 0}%"></b></div>
      ${upNext.map((i) => `<div class="monline"><i></i>${esc(i.label)}</div>`).join('')}<div class="monopen">Open the checklist ${icon('right')}</div></a>`;
  }
  const review = c.next.due ? (c.next.week ? `Week ${c.next.week} review is ready` : 'First wellbeing review is ready') : `Next review ${fmtDay(c.next.day)}`;
  return `<div class="card mt16"><a class="list-row" href="#/monday"><div class="icon-tile t-violet">${icon('list')}</div><div class="grow"><b>Weekly checklist</b><span>${c.left ? `${done} of ${c.list.length} done` : 'All done this week'}</span></div><span class="chev">${icon('right')}</span></a>
    <a class="list-row" href="#/reviews"><div class="icon-tile t-pink">${icon('spark')}</div><div class="grow"><b>Wellbeing reviews</b><span>${review}</span></div><span class="chev">${icon('right')}</span></a></div>`;
}

// =====================================================================
// The Monday checklist
// =====================================================================
route('monday', async (el, _a, alive) => {
  if (!routineOn()) return go('today');
  const head = (sub) => `${backBar('', 'today')}<div class="on-hero"><div class="row between"><div><div class="eyebrow">Week of ${fmtDay(mondayOf(today()))}</div><div class="h1 mt4">Monday checklist</div></div><button class="round-btn" data-act="setup" aria-label="Checklist settings">${icon('gear')}</button></div><p class="lead mt4">${sub}</p></div>`;
  el.innerHTML = frame({ heroH: 250, tabs: 'today', body: head('') + loadingHtml });
  const c = await checklist(); if (!alive()) return;
  const row = (i) => `<div class="chk ${i.state}"><button class="tick" data-act="tick" data-k="${esc(i.key)}" role="checkbox" aria-checked="${i.state === 'done'}" aria-label="${esc(i.label)}" ${i.auto || i.noTick ? 'disabled' : ''}><span class="box">${icon('check')}</span></button>
    <${i.to ? 'button data-act="open"' : 'div'} class="grow what" data-k="${esc(i.key)}"><b>${esc(i.label)}</b><span>${i.state === 'skipped' ? 'Skipped this week' : esc(i.sub)}</span></${i.to ? 'button' : 'div'}>
    ${i.state === 'done' ? '' : `<button class="skip" data-act="skip" data-k="${esc(i.key)}" aria-label="${i.state === 'skipped' ? 'Bring back' : 'Skip'} ${esc(i.label)}">${i.state === 'skipped' ? 'Undo' : 'Skip'}</button>`}</div>`;
  const draw = () => {
    c.left = c.list.filter((i) => i.state === 'open').length;
    el.innerHTML = frame({ heroH: 250, tabs: 'today', body: `${head(c.left ? `${c.left} to go. Skip anything you don't need.` : 'All done. Enjoy your week.')}
      <div class="card mt16">${c.list.map(row).join('')}</div>
      <p class="muted small mt12" style="line-height:1.5">Meals, shopping, workouts and reviews tick themselves when they're done. A new list starts every Monday. Parents share this list.</p>
      <a class="btn ghost mt16" href="#/reviews">My wellbeing reviews</a>` });
  };
  draw();
  const find = (b) => c.list.find((i) => i.key === b.dataset.k);
  const set = async (i, status) => {
    const was = i.state; i.state = status; draw();
    try {
      if (status === 'open') { const { error } = await sb.from('weekly_checks').delete().eq('week_start', c.w).eq('key', i.key); if (error) throw new Error(errText(error)); }
      else await upsert('weekly_checks', { week_start: c.w, key: i.key, status }, 'family_id,week_start,key');
    } catch (e) { i.state = was; if (alive()) draw(); toast(e.message); }
  };
  on(el, {
    tick: (b) => { const i = find(b); set(i, i.state === 'done' ? 'open' : 'done'); },
    skip: (b) => { const i = find(b); set(i, i.state === 'skipped' ? 'open' : 'skipped'); },
    open: (b) => { const i = find(b); if (/recipes|meals|shopping/.test(i.to)) showWeek(c.w, i.slot); go(i.to); },
    setup: () => {
      const sh = sheet(`<div class="sheet-head"><div class="h2">Checklist settings</div><button class="xbtn" data-close aria-label="Close">${icon('x')}</button></div>
        <div class="trk"><div class="grow"><b>Remind me to weigh in</b><span>Only a tick. Wellnest doesn't ask for the number here.</span></div><button class="toggle ${state.me.weighin_on ? 'on' : ''}" id="wi" aria-pressed="${!!state.me.weighin_on}" aria-label="Remind me to weigh in"></button></div>`);
      sh.el.querySelector('#wi').addEventListener('click', async () => { try { await updateMember(state.me.id, { weighin_on: !state.me.weighin_on }); sh.close(); redo(); } catch (e) { toast(e.message); } });
    },
  });
});

// =====================================================================
// Wellbeing reviews: only ever visible to the person who wrote them
// =====================================================================
route('reviews', async (el, _a, alive) => {
  if (!routineOn()) return go('today');
  const head = `${backBar('', 'today')}<div class="on-hero"><div class="eyebrow">${icon('lock')} Only you can see these</div><div class="h1 mt4">Wellbeing reviews</div></div>`;
  el.innerHTML = frame({ heroH: 220, tabs: 'today', body: head + loadingHtml });
  const [list, start] = await Promise.all([myReviews(), myStart()]); if (!alive()) return;
  const next = nextReview(list, start, today()), base = list.find((r) => r.week === 0), last = list[list.length - 1];
  const dots = (k) => `<div class="trend" aria-hidden="true">${list.slice(-7).map((r) => { const v = r.ratings[k]; return `<div class="tcol"><div class="tbar">${v ? `<i style="bottom:${(v - 1) * 22}%"></i>` : ''}</div><small>${r.week === 0 ? 'Start' : `Wk ${r.week}`}</small></div>`; }).join('')}</div>`;
  const group = (title, cls, items, withScores) => (items.length ? `<div class="chg ${cls}"><b>${title}</b><ul>${items.map((x) => `<li>${esc(x.name)}${withScores ? `<small>${x.from} then, ${x.to} now</small>` : ''}</li>`).join('')}</ul></div>` : '');
  const summary = (c, title, sub) => { const n = c.up.length + c.same.length + c.down.length;
    return `<div class="card mt16"><div class="h2">${title}</div><p class="lead mt4">${sub}</p>
      ${n ? `<p class="chgline">${c.up.length ? `${c.up.length} of ${n} ${n === 1 ? 'area' : 'areas'} improved${c.up.length === n ? '. Wonderful!' : '.'}` : c.same.length === n ? 'Holding steady across the board.' : 'It looks like a harder patch. That happens, and going gently is fine.'}</p>
      ${group('Improved', 'up', c.up, true)}${group('About the same', 'same', c.same)}${group('A bit lower this time', 'down', c.down, true)}` : '<p class="chgline">There were no questions answered both times, so there\'s nothing to compare yet.</p>'}</div>`; };
  const recent = sinceLast(list), long = longLook(list);
  const asked = QUESTIONS.filter(([k]) => list.some((r) => r.ratings[k]));
  el.innerHTML = frame({ heroH: 220, tabs: 'today', body: `${head}
    <div class="card mt16"><div class="h2">${next.due ? (next.week ? `Your week ${next.week} review is ready` : 'Start with how you feel now') : `Next review ${fmtDay(next.day, { day: 'numeric', month: 'long' })}`}</div>
      <p class="lead mt4">${next.week === 0 ? 'A few quick ratings now give you something to look back on every four weeks.' : next.due ? 'The same questions as before, so you can see what has changed.' : list.length > 1 ? 'You can look back at your answers any time.' : 'After that one, you\'ll see what has changed since today.'}</p>
      ${next.due ? `<a class="btn mt16" href="#/review/${next.week}">${next.week ? 'Start my review' : 'Start my first review'}</a>` : ''}</div>
    ${long ? summary(long, `Your ${long.months === 6 ? 'six-month' : `${long.months}-month`} look back`, `${reviewName(long.now.week)} compared with ${long.then.week ? reviewName(long.then.week).toLowerCase() : 'your starting point'}.`) : ''}
    ${recent ? summary(recent, 'Since your last review', `${reviewName(recent.now.week)} compared with ${recent.then.week ? reviewName(recent.then.week).toLowerCase() : 'your starting point'}.`) : ''}
    ${list.length > 1 && asked.length ? `<div class="section-label">Then and now</div><div class="card">${asked.map(([k, q, , hi]) => { const words = compared(last.ratings[k], base?.ratings[k]); return `<div class="cmp"><b>${esc(q)}</b><span>${last.ratings[k] ? `${last.ratings[k]} out of 5 in the latest review${words ? `. ${words}.` : '.'}` : 'Not answered in the latest review.'}</span>${dots(k)}</div>`; }).join('')}
      <p class="muted small mt12" style="line-height:1.5">Higher on the chart is always more comfortable. Ups and downs are normal, and a lower score isn't a failure.</p></div>` : ''}
    ${list.length ? `<a class="btn ghost mt16" href="#/review-summary">${icon('file')} Summary for my GP or physio</a><a class="btn ghost mt12" href="#/badges">${icon('spark')} My badges</a><div class="section-label">My reviews</div><div class="card">${[...list].reverse().map((r) => `<a class="list-row" href="#/review/${r.week}"><div class="icon-tile t-pink">${icon('spark')}</div><div class="grow"><b>${reviewName(r.week)}</b><span>${fmtDay(r.day, { day: 'numeric', month: 'long', year: 'numeric' })}</span></div><span class="chev">${icon('right')}</span></a>`).join('')}</div>` : ''}` });
  on(el, {});
});

// A one-page summary to show a GP or physio. It only leaves the phone if its owner prints or shares it.
let withNotes = false;
route('review-summary', async (el, _a, alive) => {
  if (!routineOn()) return go('today');
  withNotes = false; // notes are left out every time unless asked for
  const me = state.me, head = `${backBar('', 'reviews')}<div class="on-hero"><div class="eyebrow">${icon('lock')} Private unless you share it</div><div class="h1 mt4">GP or physio summary</div></div>`;
  el.innerHTML = frame({ heroH: 220, tabs: 'today', body: head + loadingHtml });
  const list = await myReviews(); if (!alive()) return;
  if (!list.length) return go('reviews');
  const t = clinicTable(list), short = (r) => (r.week === 0 ? 'Start' : `Wk ${r.week}`), date = (d) => fmtDay(d, { day: 'numeric', month: 'long', year: 'numeric' });
  const age = ageOn(me.birthday), who = `${me.display_name}${age != null ? `, ${age}` : ''}`;
  const span = t.cols.length > 1 ? `${date(t.cols[0].day)} to ${date(t.cols[t.cols.length - 1].day)}` : date(t.cols[0].day);
  const scale = 'Self-rated from 1 to 5. A higher score is always better, including for back comfort, where 5 means no pain.';
  const text = () => [`Wellbeing summary: ${who}`, span, '', ...t.rows.map((r) => `${r.name}: ${r.scores.map((v, i) => `${short(t.cols[i])} ${v ?? 'not answered'}`).join(', ')}`), '',
    ...(withNotes ? t.notes.flatMap((n) => [`Notes, ${reviewName(n.week).toLowerCase()}`, ...n.list.map((x) => `- ${x.name}: ${x.text}`), '']) : []), scale].join('\n');
  const draw = () => {
    el.innerHTML = frame({ heroH: 220, tabs: 'today', body: `${head}
      <div class="paper mt16" id="paper"><div class="pname">Wellbeing summary · ${esc(who)}</div><div class="pdate">${span}</div>
        ${t.rows.length ? `<table class="scores"><thead><tr><th scope="col"><span class="vh">Area</span></th>${t.cols.map((r) => `<th scope="col">${short(r)}<small>${fmtDay(r.day)}</small></th>`).join('')}</tr></thead>
        <tbody>${t.rows.map((r) => `<tr><th scope="row">${esc(r.name)}</th>${r.scores.map((v) => `<td>${v ? `<i class="s${v}">${v}</i>` : '–'}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="mt12">No ratings yet.</p>'}
        ${withNotes ? t.notes.map((n) => `<h4>Notes, ${reviewName(n.week).toLowerCase()}</h4><ul>${n.list.map((x) => `<li><b>${esc(x.name)}:</b> ${esc(x.text)}</li>`).join('')}</ul>`).join('') : ''}
        <p style="margin-top:14px;color:#6b6788">${scale} Made with Wellnest on ${date(today())}.</p></div>
      ${t.notes.length ? `<div class="card"><div class="trk"><div class="grow"><b>Include my notes</b><span>Read them on the page above before you share it</span></div><button class="toggle ${withNotes ? 'on' : ''}" data-act="notes" aria-pressed="${withNotes}" aria-label="Include my notes"></button></div></div>` : ''}
      <button class="btn mt16" data-act="print">${icon('printer')} Print or save PDF</button>
      <button class="btn ghost mt12" data-act="share">${icon('share')} Share as text</button>
      <p class="muted small mt12" style="line-height:1.5">Nobody else can open this page. Your answers about meals and clothing are left out.</p>` });
  };
  draw();
  on(el, {
    notes: () => { withNotes = !withNotes; const y = window.scrollY; draw(); window.scrollTo(0, y); },
    print: () => window.print(),
    share: async () => {
      try {
        if (navigator.share) await navigator.share({ title: 'Wellbeing summary', text: text() });
        else { await navigator.clipboard.writeText(text()); toast('Copied. Paste it into an email or message.'); }
      } catch { /* cancelled */ }
    },
  });
});

route('review', async (el, arg, alive) => {
  if (!routineOn()) return go('today');
  const week = +arg;
  el.innerHTML = frame({ heroH: 200, body: `${backBar('', 'reviews')}${loadingHtml}` });
  const [list, start] = await Promise.all([myReviews(), myStart()]); if (!alive()) return;
  const old = list.find((r) => r.week === week), next = nextReview(list, start, today());
  if (!old && !(next.due && next.week === week)) return go('reviews');
  const ratings = { ...old?.ratings }, notes = { ...old?.notes };
  const area = (name, label, value) => `<label class="field"><span>${label}</span><textarea class="input" name="${name}" rows="3" maxlength="1000">${esc(value || '')}</textarea></label>`;
  el.innerHTML = frame({ heroH: 200, body: `${backBar('', 'reviews')}
    <div class="on-hero"><div class="eyebrow">${icon('lock')} Only you can see this</div><div class="h1 mt4">${reviewName(week)}</div><p class="lead mt4">Think about the last ${week ? 'four weeks' : 'week or two'}. Leave out anything you like.</p></div>
    ${QUESTIONS.map(([k, q, lo, hi]) => `<div class="card rev" data-q="${k}"><div class="revq" id="q-${k}">${esc(q)}</div>
      <div class="rate" role="radiogroup" aria-labelledby="q-${k}">${[1, 2, 3, 4, 5].map((n) => `<button data-act="rate" data-k="${k}" data-n="${n}" role="radio" aria-checked="${ratings[k] === n}" aria-label="${n} out of 5${n === 1 ? `, ${esc(lo)}` : n === 5 ? `, ${esc(hi)}` : ''}">${n}</button>`).join('')}</div>
      <div class="ends"><span>${esc(lo)}</span><span>${esc(hi)}</span></div>
      ${notes[k] ? `<textarea class="input mt12" rows="2" maxlength="500" data-note="${k}" aria-label="Note: ${esc(q)}">${esc(notes[k])}</textarea>` : `<button class="mini-note" data-act="note" data-k="${k}">+ Add a note</button>`}
      ${k === 'back' ? `<div id="backsafe" ${ratings.back <= 2 ? '' : 'hidden'}>${safety}</div>` : ''}</div>`).join('')}
    <div class="card">${area('worked', 'What has worked particularly well?', old?.worked)}${area('change', 'What needs changing?', old?.change)}</div>
    <button class="btn mt16" data-act="save">${old ? 'Save changes' : 'Save my review'}</button>
    ${old ? `<button class="btn ghost mt12" data-act="del">${icon('trash')} Delete this review</button>` : ''}` });
  on(el, {
    rate: (b) => {
      const k = b.dataset.k, n = +b.dataset.n;
      if (ratings[k] === n) delete ratings[k]; else ratings[k] = n;
      b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(ratings[k] === +x.dataset.n)));
      if (k === 'back') el.querySelector('#backsafe').hidden = !(ratings.back <= 2);
    },
    note: (b) => { const t = document.createElement('textarea'); Object.assign(t, { className: 'input mt12', rows: 2, maxLength: 500 }); t.dataset.note = b.dataset.k; t.setAttribute('aria-label', 'Note'); b.replaceWith(t); t.focus(); },
    save: async (b) => {
      const kept = {}; el.querySelectorAll('[data-note]').forEach((t) => { if (t.value.trim()) kept[t.dataset.note] = t.value.trim(); });
      const worked = el.querySelector('[name=worked]').value.trim() || null, change = el.querySelector('[name=change]').value.trim() || null;
      if (!Object.keys(ratings).length && !Object.keys(kept).length && !worked && !change) return toast('Answer at least one question first');
      const row = { ratings, notes: kept, worked, change };
      b.disabled = true;
      try {
        if (old) await update('wellbeing_reviews', old.id, row);
        else await upsert('wellbeing_reviews', { ...row, member_id: state.me.id, week, day: today() }, 'member_id,week');
        toast(!old && list.length ? 'Saved. Here\'s what has changed.' : 'Review saved'); if (!old) await celebrate(state.me, (x) => x.member_id === state.me.id && x.week === week); go('reviews');
      } catch (e) { toast(e.message); b.disabled = false; }
    },
    del: async () => { if (await confirmBox('Delete this review?', 'It can\'t be brought back.', 'Delete', true)) { try { await remove('wellbeing_reviews', old.id); toast('Review deleted'); go('reviews'); } catch (e) { toast(e.message); } } },
  });
});
