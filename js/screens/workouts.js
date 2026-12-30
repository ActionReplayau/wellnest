// Workouts: today's plan, who's joining, the guided player, saving, history and personal settings
import { route, frame, backBar, go, setBusy } from '../app.js';
import {
  esc, icon, avatar, toast, on, sheet, confirmBox, today, addDays, daysBetween, parseDay, fmtDay, dayName, loadingHtml, sum,
} from '../util.js';
import { missingGear, saveMissingGear, sb, state, subject, member, ageOf, amParent, isAdultPrivate, rows, upsert, remove, errText } from '../store.js';
import {
  EXERCISES, EQUIPMENT, KIND, TUBES, WEIGHTS, MAX_PEOPLE, DEFAULT_WEEK, stageFor, info, targetText, buildCircuit, buildWalk, totalSeconds, equipmentFor, useText,
} from '../workout-plan.js';
import { loadVoice, loadName, nameClip, Voice, Awake, Runner } from '../workout-engine.js';
import { earned, toCome, nextUp } from '../milestones.js';
import { badgesOf, badgesFor, celebrate, medal } from '../badges.js';
import { figure, beforeAfter } from '../workout-art.js';

const redo = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const KIND_ICON = { circuit: 'dumbbell', walk: 'walk', rest: 'moon' };
const EFFORT = ['Very easy', 'Easy', 'Just right', 'Hard', 'Too hard'];
const blank = (id) => ({ member_id: id, joint_ok: false, cleared: false, cleared_on: null, start_date: null, sets: 1, walk_minutes: 10, ex: {}, week: null });
const mins = (secs) => Math.max(1, Math.round(secs / 60));
const mondayOf = (d) => addDays(d, -((parseDay(d).getDay() + 6) % 7));
export const weekOf = (p, d = today()) => (p.start_date ? Math.max(1, Math.floor(daysBetween(mondayOf(p.start_date), d) / 7) + 1) : 1);
export const planFor = (p, d = today()) => (p.week || DEFAULT_WEEK)[parseDay(d).getDay()];
const mayEdit = (m) => m.id === state.me.id || (amParent() && (ageOf(m) ?? 99) < 16);

export async function profileOf(id) { return (await rows('workout_profiles', (q) => q.eq('member_id', id)))[0] || blank(id); }
async function saveProfile(p, fields) {
  Object.assign(p, fields);
  const { name_clip, ...row } = p; // the recorded name is looked after separately
  await upsert('workout_profiles', { ...row, updated_at: new Date().toISOString() }, 'member_id');
}
// A workout saved from someone else's phone can't change my settings, so pick up its weights and start date here
async function catchUp(s, p, sessions) {
  const news = sessions.filter((x) => x.logged_by !== x.member_id && (!p.updated_at || x.created_at > p.updated_at));
  if (!mayEdit(s) || (!news.length && (p.start_date || !sessions.length))) return;
  const ex = { ...p.ex };
  news.forEach((x) => (x.exercises || []).filter((e) => e.sets).forEach((e) => { ex[e.id] = { ...ex[e.id], ...(e.kg != null ? { kg: e.kg } : {}), ...(e.tube ? { tube: e.tube } : {}) }; }));
  await saveProfile(p, { ex, start_date: p.start_date || sessions[0].day }).catch(() => {});
}
// Closed until someone opens it, and only on the exercises page
const safety = `<details class="card mt16 backhelp"><summary>Back pain: when to get help</summary><p class="muted mt8">Stop and get medical help straight away if back pain comes with new trouble controlling your bladder or bowel, numbness around your bottom or inner thighs, or sudden weakness or numbness in your legs. Call 000.
  <a href="https://www.healthdirect.gov.au/back-pain" target="_blank" rel="noopener" style="text-decoration:underline">About back pain</a></p></details>`;

// =====================================================================
// Workouts home
// =====================================================================
let swap = null; // today's plan swapped for something gentler, just for now
route('workouts', async (el, _a, alive) => {
  const s = subject(), t = today();
  const head = `<div class="on-hero"><div class="row between"><div><div class="eyebrow">${esc(s.display_name)}</div><div class="h1 mt4">Workouts</div></div>
    <a class="round-btn" href="#/workout-settings" aria-label="Workout settings">${icon('gear')}</a></div></div>`;
  el.innerHTML = frame({ heroH: 250, tabs: 'workouts', body: head + loadingHtml });
  const from = mondayOf(t);
  const [p, done, badges] = await Promise.all([profileOf(s.id), rows('workout_sessions', (q) => q.eq('member_id', s.id).gte('day', from).order('day')), badgesFor(s) ? badgesOf(s).catch(() => []) : []]);
  const badge = earned(badges).filter((b) => daysBetween(b.day, t) < 4).sort((a, b) => a.day.localeCompare(b.day)).pop();
  if (!alive()) return;
  await catchUp(s, p, done);
  if (!alive()) return;
  if (swap?.day !== t || swap.id !== s.id) swap = null;
  const kind = swap?.kind || planFor(p), week = weekOf(p), stage = stageFor(week);
  const doneToday = done.some((x) => x.day === t);
  const length = kind === 'circuit' ? mins(totalSeconds(buildCircuit([{ ...p, id: s.id }]))) : p.walk_minutes;
  el.innerHTML = frame({ heroH: 250, tabs: 'workouts', body: `${head}
    <div class="card mt16"><div class="row"><div class="icon-tile ${kind === 'rest' ? 't-indigo' : 't-green'}">${icon(KIND_ICON[kind])}</div>
      <div class="grow"><div class="muted small" style="font-weight:700">${doneToday ? 'Done for today' : 'Today'} · week ${week}</div><div class="h2">${KIND[kind]}</div>
      ${kind === 'rest' ? '' : `<div class="muted small">About ${length} minutes</div>`}</div>${doneToday ? `<span class="chip" style="color:var(--better)">${icon('check')} Done</span>` : ''}</div>
      ${kind === 'rest' ? '<p class="lead mt12">Rest is part of the plan. You can still go for a gentle walk if you\'d like one.</p>' : ''}
      ${kind === 'circuit' && !p.cleared ? '<p class="lead mt12">Until your doctor or physio has cleared you for strength exercises, your turn at each station will be easy marching on the spot. You can change this in your settings.</p>' : ''}
      <a class="btn mt16" href="#/workout-setup/${kind === 'rest' ? 'walk' : kind}">${icon('play')} ${kind === 'rest' ? 'Start a gentle walk' : 'Get ready'}</a>
      ${kind === 'circuit' ? '<button class="btn ghost mt8" data-act="sore">Having a sore day?</button>' : swap ? '<button class="btn ghost mt8" data-act="unswap">Back to today\'s plan</button>' : ''}</div>

    ${badge ? `<a class="card newbadge" href="#/badges"><div class="disc small" aria-hidden="true">${badge.art}</div><div class="grow"><b>New badge: ${badge.name}</b><span>${badge.what}. Well done, ${esc(s.display_name)}!</span></div><span class="chev">${icon('right')}</span></a>` : ''}
    <div class="section-label">This week</div>
    <div class="card"><div class="wk">${Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
      const did = done.filter((x) => x.day === d), k = did.length ? (did.some((x) => x.kind === 'circuit') ? 'circuit' : 'walk') : planFor(p, d);
      return `<div class="${d === t ? 'now' : ''} ${did.length ? 'done' : ''}" aria-label="${dayName(d)}: ${KIND[k]}${did.length ? ', done' : ''}"><i>${icon(did.length ? 'check' : KIND_ICON[k])}</i>${dayName(d)}</div>`;
    }).join('')}</div>
      <p class="muted small mt12" style="line-height:1.5">Week ${week} suggests up to ${stage.sets} set${stage.sets > 1 ? 's' : ''} and ${stage.walk[0]} to ${stage.walk[1]} minutes of walking. Stay at an easier level for as long as you like.</p></div>

    <div class="section-label">More</div>
    <div class="card">
      ${[['workout-setup/demo', 't-violet', 'sound', 'Try the 90 second demonstration', 'Hear the voice. Nothing is saved'], ['workout-setup/circuit', 't-green', 'dumbbell', 'Start a circuit', ''], ['workout-setup/walk', 't-teal', 'walk', 'Start a walk', '']]
        .map(([r, c, i, b, x]) => `<a class="list-row" href="#/${r}"><div class="icon-tile ${c}">${icon(i)}</div><div class="grow"><b>${b}</b>${x ? `<span>${x}</span>` : ''}</div><span class="chev">${icon('right')}</span></a>`).join('')}
      <button class="list-row" data-act="log"><div class="icon-tile t-amber">${icon('plus')}</div><div class="grow"><b>Add a walk you've done</b></div><span class="chev">${icon('right')}</span></button>
      <a class="list-row" href="#/exercises"><div class="icon-tile t-pink">${icon('body')}</div><div class="grow"><b>See the exercises</b></div><span class="chev">${icon('right')}</span></a>
      <a class="list-row" href="#/workout-history"><div class="icon-tile t-indigo">${icon('chart')}</div><div class="grow"><b>Progress</b></div><span class="chev">${icon('right')}</span></a>
      <a class="list-row" href="#/badges"><div class="icon-tile t-amber">${icon('spark')}</div><div class="grow"><b>Badges</b></div><span class="chev">${icon('right')}</span></a>
    </div>` });
  on(el, {
    sore: () => {
      const sh = sheet(`<div class="h2">Take it gently today</div><p class="lead mt8">Changing the plan is fine, and it won't count against you.</p>
        <button class="btn mt16" data-k="walk">Gentle walk instead</button><button class="btn ghost mt12" data-k="rest">Rest today</button><button class="btn ghost mt12" data-close>Keep today's plan</button>`);
      sh.el.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { swap = { id: s.id, day: t, kind: b.dataset.k }; sh.close(); redo(); }));
    },
    unswap: () => { swap = null; redo(); },
    log: () => logWalk(s),
  });
});

function logWalk(s) {
  const sh = sheet(`<div class="h2">Add a walk</div>
    <label class="field"><span>Which day?</span><input class="input" type="date" id="d" max="${today()}" value="${today()}"></label>
    <label class="field"><span>How many minutes?</span><input class="input" id="m" inputmode="numeric" maxlength="3" value="15"></label>
    <div class="err mt12" id="err"></div><button class="btn mt8" id="ok">Save walk</button>`);
  const $ = (q) => sh.el.querySelector(q);
  $('#ok').addEventListener('click', async () => {
    const m = Number($('#m').value);
    if (!(m > 0 && m < 600)) { $('#err').textContent = 'Enter the minutes as a number.'; return; }
    $('#ok').disabled = true;
    const group = crypto.randomUUID();
    try { await saveSession({ member_id: s.id, group_id: group, day: $('#d').value || today(), kind: 'walk', minutes: m, walk_minutes: m, exercises: [], shared: !!s.share_workouts }); sh.close(); toast('Walk saved'); await celebrate(s, (x) => x.group_id === group); redo(); } catch (e) { $('#err').textContent = e.message; $('#ok').disabled = false; }
  });
}
// Doesn't ask for the saved entry back, because it may belong to someone whose history is private
async function saveSession(row) {
  const { error } = await sb.from('workout_sessions').insert({ ...row, logged_by: state.me.id });
  if (error && error.code !== '23505') throw new Error(errText(error)); // 23505: already saved on an earlier try
}

// =====================================================================
// Getting ready: who's doing this, and what's needed
// =====================================================================
let setup = null, session = null;
route('workout-setup', async (el, kind, alive) => {
  if (!['circuit', 'walk', 'demo'].includes(kind)) return go('workouts');
  const s = subject();
  el.innerHTML = frame({ heroH: 230, body: backBar('', 'workouts') + loadingHtml });
  const profiles = await rows('workout_profiles');
  if (!alive()) return;
  // Everyone whose settings I can see has either said yes to joining, or is my child
  const can = state.members.filter((m) => m.id === s.id || mayEdit(m) && profiles.some((p) => p.member_id === m.id) || profiles.some((p) => p.member_id === m.id && p.joint_ok));
  const prof = (id) => profiles.find((p) => p.member_id === id) || blank(id);
  if (!setup || setup.kind !== kind || setup.owner !== s.id) setup = { kind, owner: s.id, who: [s.id], rest: 60, minutes: prof(s.id).walk_minutes, volume: 1, missing: missingGear() };
  setup.who = setup.who.filter((id) => can.some((m) => m.id === id));
  const ready = Promise.all([loadVoice(), ...can.map((m) => loadName(m.id, prof(m.id).name_clip))]).then(() => true, () => false);

  const people = () => {
    const list = setup.who.map((id) => ({ ...prof(id), id, name: member(id).display_name, colour: member(id).colour }));
    if (kind === 'demo') { const all = list.map((p) => ({ ...p, cleared: true, sets: 1, ex: {} })); if (all.length < 2) all.push({ ...blank('demo'), id: 'demo', name: 'Second person', colour: 'teal', cleared: true }); return all; }
    return list;
  };
  const build = () => (kind === 'walk' ? buildWalk(people(), setup.minutes) : buildCircuit(people(), kind === 'demo' ? { work: 20, rest: 20, demo: true } : { rest: setup.rest, have: new Set(Object.keys(EQUIPMENT).filter((k) => !setup.missing.includes(k))) }));
  function draw() {
    const parts = build(), need = equipmentFor(parts), n = setup.who.length;
    el.innerHTML = frame({ heroH: 230, body: `${backBar('', 'workouts')}
      <div class="on-hero"><div class="h1">${kind === 'demo' ? 'Demonstration' : KIND[kind]}</div><p class="lead mt4">${kind === 'demo' ? 'A short taste of a guided workout. Nothing is saved.' : `About ${mins(totalSeconds(parts))} minutes${parts.rounds > 1 ? `, ${parts.rounds} sets` : ''}`}</p></div>
      <div class="section-label mt24" style="color:#fff">Who's doing this?</div>
      <div class="card">${can.map((m) => { const p = prof(m.id), sel = setup.who.includes(m.id); return `<button class="whorow ${sel ? 'on' : ''}" data-act="who" data-id="${m.id}" aria-pressed="${sel}">${avatar(m, 44)}<div class="grow"><b>${esc(m.display_name)}</b>${kind === 'circuit' ? `<span>${p.cleared ? `Strength exercises, ${p.sets} set${p.sets > 1 ? 's' : ''}` : 'Gentle movement only'}</span>` : ''}</div><div class="tickbox">${icon('check')}</div></button>`; }).join('')}
        ${can.length < 2 ? '<p class="pill-note mt8">To do this together, the other person signs in to Wellnest once, turns on Workouts in My trackers, then turns on "Let my family include me" in their workout settings.</p>' : ''}</div>
      ${kind === 'walk' ? `<div class="card"><div class="pickrow"><span>Minutes</span>${stepper('minutes', setup.minutes)}</div></div>` : ''}
      ${kind === 'circuit' ? `<div class="card"><label class="pickrow"><span>Rest and swap time</span><select id="rest"><option value="60">60 seconds</option><option value="90">90 seconds</option></select></label></div>` : ''}
      ${kind === 'circuit' ? `<div class="section-label">What do you have today?</div><div class="card"><div class="gear">${Object.entries(EQUIPMENT).map(([k, l]) => { const has = !setup.missing.includes(k); return `<button class="${has ? 'on' : ''}" data-act="gear" data-k="${k}" aria-pressed="${has}"><span class="tickbox">${icon('check')}</span>${l}</button>`; }).join('')}</div>
        ${parts.changes.length ? `<div class="gearnote" role="status"><b>What changes</b><ul>${parts.changes.map((c) => `<li>${c}</li>`).join('')}</ul></div>` : ''}<p class="muted small mt12">Untick anything you don't have. This phone remembers it for next time.</p></div>` : ''}
      ${kind !== 'circuit' && need.length ? `<div class="section-label">${kind === 'demo' ? 'What it shows' : 'Have these ready'}</div><div class="card"><div class="chips">${need.map((k) => `<span class="chip">${icon('check')} ${EQUIPMENT[k]}</span>`).join('')}</div></div>` : ''}
      <p class="pill-note mt16">Play your music first, turn silent mode off, and keep this phone unlocked with Wellnest open. The voice plays over your music at its normal volume.</p>
      <button class="btn mt16" data-act="start" ${n ? '' : 'disabled'}>${icon('play')} Start ${kind === 'demo' ? 'demonstration' : kind === 'walk' ? 'walk' : 'workout'}</button>
      ${kind === 'demo' ? '' : '<p class="muted small center mt12">Go at your own pace. Stop if anything makes your pain worse.</p>'}` });
    const r = el.querySelector('#rest'); if (r) { r.value = setup.rest; r.addEventListener('change', () => { setup.rest = +r.value; draw(); }); }
  }
  draw();
  on(el, {
    who: (b) => {
      const id = b.dataset.id, w = setup.who;
      if (w.includes(id)) setup.who = w.filter((x) => x !== id); else if (w.length >= MAX_PEOPLE) return toast(`Up to ${MAX_PEOPLE} people at once`); else w.push(id);
      draw();
    },
    gear: (b) => { const k = b.dataset.k, y = window.scrollY; setup.missing = setup.missing.includes(k) ? setup.missing.filter((x) => x !== k) : [...setup.missing, k]; saveMissingGear(setup.missing); draw(); window.scrollTo(0, y); el.querySelector(`[data-act=gear][data-k=${k}]`).focus({ preventScroll: true }); },
    less: () => { setup.minutes = Math.max(5, setup.minutes - 5); draw(); },
    more: () => { setup.minutes = Math.min(120, setup.minutes + 5); draw(); },
    start: async (b) => {
      const voice = new Voice(setup.volume); // made straight from the tap, so the phone allows sound
      const awake = new Awake();
      b.disabled = true; b.textContent = 'Getting the voice ready';
      const ok = await Promise.race([ready, new Promise((r) => { setTimeout(() => r(false), 8000); })]);
      if (!alive()) { voice.close(); awake.stop(); return; }
      if (!ok) toast('The voice didn\'t load, so follow the screen this time.');
      session = { kind, people: people(), parts: build(), voice, awake, group: crypto.randomUUID(), day: today() };
      go('workout');
    },
  });
});
const stepper = (key, v, less = 'less', more = 'more', attr = '') => `<div class="stepper"><button data-act="${less}" ${attr} aria-label="Less">−</button><b>${esc(v)}</b><button data-act="${more}" ${attr} aria-label="More">+</button></div>`;

// =====================================================================
// The guided player
// =====================================================================
const PHASE = { ready: 'Get ready', warm: 'Warm up', rest: 'Rest and get ready', work: 'Go', walk: 'Walk', cool: 'Cool down', done: 'All done' };
route('workout', (el) => {
  if (!session) return go('workouts');
  const x = session, many = x.people.length > 2;
  let run = null, drawn = '';
  const clock = (sec) => { const n = Math.ceil(sec); return n >= 60 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : String(n); };
  const total = totalSeconds(x.parts);
  el.innerHTML = `<div class="player"><div class="top"><span id="where"></span><span id="left"></span><button class="chip" data-act="mute" id="mute"></button></div>
    <div class="bar"><b id="bar"></b></div><div class="phase" id="phase" role="status"></div><div class="clock" id="clock"></div>
    <div class="stations ${many ? 'many' : ''}" id="st"></div><div class="ctrl" id="ctrl"></div></div>`;
  const $ = (q) => el.querySelector(q);

  function paint(r) {
    const p = r.part, half = p.type === 'work' && r.elapsed >= p.dur / 2, soon = r.left <= 10 && p.type !== 'done';
    $('#clock').textContent = p.type === 'done' ? '✓' : clock(r.left);
    $('#clock').classList.toggle('soon', soon);
    $('#left').textContent = `${mins(r.totalLeft)} min to go`;
    $('#bar').style.width = `${Math.min(100, 100 - (r.totalLeft / Math.max(total, r.totalLeft)) * 100)}%`;
    // the rest only changes when the part, a pause or a skip changes, so buttons stay steady under a finger
    const key = [r.i, half, r.paused, r.slept, r.voice.muted, x.people.map((_, k) => r.isOut(k))].join();
    if (key === drawn) return; drawn = key;
    const works = x.parts.filter((q) => q.type === 'work'), nth = works.indexOf(p) + 1 || works.indexOf(x.parts[r.i + 1]) + 1;
    $('#where').textContent = x.kind === 'demo' ? 'Demonstration' : nth ? `Station ${nth} of ${works.length}` : '';
    $('#phase').textContent = r.paused ? (r.slept ? 'Paused while the phone was asleep' : 'Paused') : PHASE[p.type];
    $('#mute').innerHTML = r.voice.muted ? `${icon('mute')} Voice off` : `${icon('sound')} Voice on`;
    const skippable = ['work', 'warm', 'rest', 'ready'].includes(p.type) && x.kind !== 'walk';
    $('#st').innerHTML = x.people.map((q, k) => {
      const out = r.isOut(k), id = out ? 'rest' : p.at[k], it = info(id), gear = x.parts.gear[id];
      return `<div class="station"><div class="pic">${figure(id, 'move', gear)}</div><div><div class="nm">${avatar({ colour: q.colour, display_name: q.name }, 30)} <span>${esc(q.name)}</span>${skippable ? `<button class="out" data-act="out" data-k="${k}">${out ? 'Rejoin' : 'Skip mine'}</button>` : ''}</div>
        <div class="ex">${out ? 'Taking a rest' : p.type === 'done' ? 'Well done' : (gear === null && it.bareName) || it.name}</div>
        <div class="tg">${out || p.type === 'done' ? '' : esc(EXERCISES[id] ? targetText(id, q, gear) : it.note || '')}${!out && ['rest', 'ready'].includes(p.type) && gear ? `<br>${useText(id, gear)}` : ''}${!out && it.each ? `<br>${p.type !== 'work' ? 'One side, then switch at the tone' : `<b class="side">${half ? 'Other side now' : 'First side'}</b>`}` : ''}</div></div></div>`;
    }).join('');
    $('#ctrl').innerHTML = p.type === 'done' ? '' : `<button class="btn main" data-act="pause">${icon(r.paused ? 'play' : 'pause')} ${r.paused ? 'Resume' : 'Pause'}</button>
      ${['rest', 'ready'].includes(p.type) ? '<button class="btn ghost" data-act="extra">+30 seconds</button>' : '<button class="btn ghost" data-act="repeat">Repeat</button>'}
      <button class="btn ghost" data-act="skip">Skip ahead</button><button class="btn ghost" data-act="stop">Finish</button>`;
  }
  function finish(r, completed) {
    x.awake.stop(); setBusy(false);
    x.result = { record: r.record, minutes: Math.round(r.active / 6) / 10, completed };
    if (x.discard || x.kind === 'demo') { session = null; go(x.kind === 'demo' ? 'workout-setup/demo' : 'workouts'); if (completed) toast('That\'s the demonstration. Nothing was saved.'); return; }
    go('workout-done');
  }
  setBusy(true);
  run = new Runner({ parts: x.parts, people: x.people, voice: x.voice, paint, finish });
  x.run = run;
  on(el, {
    pause: () => (run.paused ? run.resume() : run.pause()),
    extra: () => run.addTime(30),
    repeat: () => { x.voice.wake(); run.repeat(); },
    skip: () => run.skipPart(),
    out: (b) => run.toggleSkip(+b.dataset.k),
    mute: () => { x.voice.muted = !x.voice.muted; x.voice.hush(); x.voice.wake(); paint(run); },
    stop: () => {
      const was = run.paused; run.pause();
      const sh = sheet(`<div class="h2">Finish now?</div><p class="lead mt8">${x.kind === 'demo' ? 'Nothing from the demonstration is saved.' : 'Whatever you\'ve done counts.'}</p>
        ${x.kind === 'demo' ? '' : '<button class="btn mt16" data-k="save">Finish and save</button>'}
        <button class="btn ghost mt12" data-k="bin">${x.kind === 'demo' ? 'Stop the demonstration' : 'Stop without saving'}</button><button class="btn ghost mt12" data-close>Keep going</button>`, { onClose: () => { if (!was && !run.over) run.resume(); } });
      sh.el.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.k === 'bin') { x.discard = true; run.end(false); } else run.finishEarly(); sh.close(); }));
    },
  });
  if (!x.voice.working) x.voice.wake();
});

// =====================================================================
// Review and save, one person at a time
// =====================================================================
route('workout-done', (el) => {
  const x = session;
  if (!x?.result) return go('workouts');
  x.logs ||= x.people.map((p, k) => {
    const r = x.result.record[k], ids = Object.keys(EXERCISES).filter((id) => r.sets[id] || r.skipped[id]);
    return { effort: null, note: '', ex: ids.map((id) => ({ id, sets: r.sets[id] || 0, skipped: r.skipped[id] || 0, reps: p.ex?.[id]?.reps ?? EXERCISES[id].reps, kg: x.parts.gear[id] === null ? 0 : p.ex?.[id]?.kg ?? 0, tube: p.ex?.[id]?.tube || TUBES[0] })), walked: Math.round(r.walked / 6) / 10, saved: false };
  });
  x.at ??= 0;
  function draw() {
    const p = x.people[x.at], l = x.logs[x.at], did = l.ex.filter((e) => e.sets), last = x.at === x.people.length - 1;
    el.innerHTML = frame({ heroH: 230, body: `<div class="on-hero"><div class="row">${avatar({ colour: p.colour, display_name: p.name }, 56)}<div class="grow"><div class="h1">Well done, ${esc(p.name)}</div>
        <p class="lead mt4">${Math.max(1, Math.round(x.result.minutes))} minutes${l.walked >= 1 ? `, ${Math.round(l.walked)} walking` : ''}</p></div></div></div>
      ${did.length ? `<div class="section-label mt24">What you did</div><div class="card">${did.map((e) => { const d = EXERCISES[e.id]; return `<div class="pickrow" style="flex-wrap:wrap"><span class="grow" ${d.load ? 'style="flex-basis:100%"' : ''}>${d.name}${e.sets > 1 ? ` <span class="muted small">${e.sets} sets</span>` : ''}</span>${stepper('reps', e.reps, 'rless', 'rmore', `data-e="${e.id}"`)}
        ${d.load === 'kg' ? `<select data-kg="${e.id}" aria-label="Weight">${WEIGHTS.map((w) => `<option value="${w}" ${w === e.kg ? 'selected' : ''}>${w ? `${w} kg` : 'No weight'}</option>`).join('')}</select>` : d.load ? `<select data-tube="${e.id}" aria-label="Tube">${TUBES.map((t) => `<option ${t === e.tube ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}</div>`; }).join('')}
        <p class="muted small mt8">Repetitions per set. Change any that were different.</p></div>` : ''}
      <div class="section-label">How hard did it feel?</div>
      <div class="chips">${EFFORT.map((t, i) => `<button class="chip ${l.effort === i + 1 ? 'sel' : ''}" style="height:44px" data-act="effort" data-n="${i + 1}">${t}</button>`).join('')}</div>
      ${l.effort >= 4 ? '<p class="pill-note mt12">Thanks for being honest. Try fewer repetitions or a lighter weight next time.</p>' : ''}
      <label class="field"><span>Notes, if you want: any pain, or how you're recovering</span><textarea class="input" id="note" maxlength="500">${esc(l.note)}</textarea></label>
      <div class="err mt12" id="err"></div>
      <button class="btn mt8" data-act="save">${last ? 'Save' : `Save, then ${esc(x.people[x.at + 1].name)}`}</button>
      <button class="btn ghost mt12" data-act="bin">Don't save this one</button>` });
    el.querySelector('#note').addEventListener('input', (e) => { l.note = e.target.value; });
    el.querySelectorAll('select').forEach((s) => s.addEventListener('change', () => { const e = l.ex.find((v) => v.id === (s.dataset.kg || s.dataset.tube)); if (s.dataset.kg) e.kg = +s.value; else e.tube = s.value; }));
  }
  const next = () => { if (x.at < x.people.length - 1) { x.at++; draw(); window.scrollTo(0, 0); } else { session = null; go('workouts'); } };
  const reps = (b, d) => { const e = x.logs[x.at].ex.find((v) => v.id === b.dataset.e); e.reps = Math.min(50, Math.max(0, e.reps + d)); draw(); };
  draw();
  on(el, {
    rless: (b) => reps(b, -1), rmore: (b) => reps(b, 1),
    effort: (b) => { const l = x.logs[x.at]; l.effort = l.effort === +b.dataset.n ? null : +b.dataset.n; draw(); },
    bin: async () => { if (await confirmBox('Don\'t save this?', `${x.people[x.at].name}'s workout won't be added to their history.`, 'Don\'t save', true)) next(); },
    save: async (b) => {
      const p = x.people[x.at], l = x.logs[x.at], m = member(p.id);
      b.disabled = true;
      const exercises = l.ex.map((e) => ({ id: e.id, sets: e.sets, skipped: e.skipped, ...(e.sets ? { reps: e.reps } : {}), ...(e.sets && EXERCISES[e.id].load === 'kg' && (e.kg || x.parts.gear[e.id] !== null) ? { kg: e.kg } : {}), ...(e.sets && EXERCISES[e.id].load === 'tube' ? { tube: e.tube } : {}) }));
      try {
        await saveSession({ member_id: p.id, group_id: x.group, day: x.day, kind: x.kind, minutes: x.result.minutes, walk_minutes: l.walked, exercises, effort: l.effort, note: l.note.trim() || null, shared: !!m.share_workouts });
        // remember the weights used and when the plan began, for people whose settings I can change
        if (mayEdit(m)) {
          const fresh = await profileOf(p.id), ex = { ...fresh.ex };
          exercises.filter((e) => e.sets).forEach((e) => { ex[e.id] = { ...ex[e.id], ...(e.kg != null ? { kg: e.kg } : {}), ...(e.tube ? { tube: e.tube } : {}) }; });
          await saveProfile(fresh, { ex, start_date: fresh.start_date || x.day }).catch(() => {});
        }
        toast(`Saved for ${p.name}`); await celebrate(m, (v) => v.group_id === x.group); next();
      } catch (e) { el.querySelector('#err').textContent = `${e.message} Your workout is still here, so you can try again.`; b.disabled = false; }
    },
  });
});

// =====================================================================
// Personal workout settings
// =====================================================================
route('workout-settings', async (el, _a, alive) => {
  const s = subject();
  el.innerHTML = frame({ heroH: 230, body: backBar('', 'workouts') + loadingHtml });
  const p = await profileOf(s.id);
  if (!alive()) return;
  const tog = (v, act, label) => `<button class="toggle ${v ? 'on' : ''}" data-act="${act}" aria-pressed="${!!v}" aria-label="${label}"></button>`;
  const save = async (fields) => { const old = { ...p }; try { await saveProfile(p, fields); } catch (e) { Object.assign(p, old); toast(e.message); } draw(); };
  const ex = (id, fields) => save({ ex: { ...p.ex, [id]: { ...p.ex[id], ...fields } } });
  function draw() {
    const week = p.week || DEFAULT_WEEK, y = window.scrollY, w = weekOf(p);
    el.innerHTML = frame({ heroH: 230, body: `${backBar('', 'workouts')}
      <div class="on-hero"><div class="eyebrow">${esc(s.display_name)}</div><div class="h1 mt4">Workout settings</div></div>
      <div class="card mt16">
        <div class="trk"><div class="grow"><b>Cleared for strength exercises</b><span>${p.cleared ? `Yes${p.cleared_on ? `, since ${fmtDay(p.cleared_on)}` : ''}` : 'Not yet. You\'ll get gentle movement instead'}</span></div>${tog(p.cleared, 'clear', 'Cleared for strength exercises')}</div>
        <div class="trk"><div class="grow"><b>Let my family include me</b><span>Do a workout together on one phone</span></div>${tog(p.joint_ok, 'joint', 'Let my family include me')}</div></div>
      <p class="muted small mt8" style="line-height:1.5;padding:0 4px">When this is on, your family can see these workout settings and save a workout to your history. ${isAdultPrivate(s) ? 'Your history and notes stay private unless you share them.' : ''}</p>
      <div class="section-label">Sets in each circuit</div>
      <div class="seg">${[1, 2, 3].map((n) => `<button class="${p.sets === n ? 'on' : ''}" data-act="sets" data-n="${n}">${n}</button>`).join('')}</div>
      <p class="muted small mt8" style="padding:0 4px">Week ${w} suggests up to ${stageFor(w).sets}. Only change one thing at a time.</p>
      ${p.start_date && w > 1 ? '<button class="btn ghost mt12" data-act="again">Do last week\'s level again</button>' : ''}
      <div class="section-label">My exercises</div>
      <div class="card">${Object.entries(EXERCISES).map(([id, d]) => { const v = p.ex[id] || {}; return `<button class="list-row" data-act="ex" data-id="${id}"><div class="exthumb">${figure(id, 'to')}</div><div class="grow"><b>${d.name}</b><span>${v.off ? 'Swapped for easy marching' : targetText(id, p)}</span></div><span class="chev">${icon('right')}</span></button>`; }).join('')}</div>
      <div class="section-label">My week</div>
      <div class="card">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label class="pickrow"><span>${DAYS[d]}</span><select data-day="${d}">${Object.entries(KIND).map(([k, l]) => `<option value="${k}" ${week[d] === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`).join('')}</div>
      <div class="card"><div class="pickrow"><span>Usual walk, in minutes</span>${stepper('walk', p.walk_minutes)}</div></div>` });
    el.querySelectorAll('[data-day]').forEach((q) => q.addEventListener('change', () => { const n = [...week]; n[+q.dataset.day] = q.value; save({ week: n }); }));
    window.scrollTo(0, y);
  }
  draw();
  on(el, {
    clear: async () => {
      if (p.cleared) return save({ cleared: false, cleared_on: null });
      if (await confirmBox('Have you been cleared?', `Turn this on once ${s.id === state.me.id ? 'your' : `${s.display_name}'s`} doctor or physio has looked at the exercises and said they're okay. You can turn off any single exercise they weren't happy with.`, 'Yes, I\'ve been cleared')) save({ cleared: true, cleared_on: today() });
    },
    joint: () => save({ joint_ok: !p.joint_ok }),
    sets: (b) => save({ sets: +b.dataset.n }),
    again: () => save({ start_date: addDays(p.start_date, 7) }),
    less: () => save({ walk_minutes: Math.max(5, p.walk_minutes - 5) }), more: () => save({ walk_minutes: Math.min(120, p.walk_minutes + 5) }),
    ex: (b) => {
      const id = b.dataset.id, d = EXERCISES[id], v = { reps: d.reps, kg: 0, tube: TUBES[0], off: false, ...p.ex[id] };
      const sh = sheet(''), box = sh.el.appendChild(document.createElement('div'));
      const paint = () => {
        box.innerHTML = `<div class="h2">${d.name}</div>${beforeAfter(id)}
          <div class="pickrow"><span>Include this exercise</span>${tog(!v.off, 'x', 'Include this exercise')}</div>
          <div class="pickrow"><span>Repetitions${d.each ? ' each side' : ''}</span><div class="stepper"><button data-d="-1" aria-label="Less">−</button><b>${v.reps}</b><button data-d="1" aria-label="More">+</button></div></div>
          ${d.load ? `<label class="pickrow"><span>${d.load === 'kg' ? 'Weight' : 'Tube'}</span><select>${(d.load === 'kg' ? WEIGHTS : TUBES).map((o) => `<option value="${o}" ${o === (d.load === 'kg' ? v.kg : v.tube) ? 'selected' : ''}>${d.load === 'kg' ? (o ? `${o} kg` : 'No weight') : o}</option>`).join('')}</select></label>` : ''}
          <button class="btn mt16" data-ok>Save</button>`;
        box.querySelector('.toggle').addEventListener('click', () => { v.off = !v.off; paint(); });
        box.querySelectorAll('[data-d]').forEach((q) => q.addEventListener('click', () => { v.reps = Math.min(30, Math.max(1, v.reps + +q.dataset.d)); paint(); }));
        box.querySelector('select')?.addEventListener('change', (e) => { if (d.load === 'kg') v.kg = +e.target.value; else v.tube = e.target.value; });
        box.querySelector('[data-ok]').addEventListener('click', () => { sh.close(); ex(id, { reps: v.reps, off: v.off, ...(d.load === 'kg' ? { kg: v.kg } : d.load ? { tube: v.tube } : {}) }); });
      };
      paint();
    },
  });
});

// =====================================================================
// The exercises
// =====================================================================
route('exercises', (el) => {
  el.innerHTML = frame({ heroH: 230, body: `${backBar('', 'workouts')}<div class="on-hero"><div class="h1">The exercises</div><p class="lead mt4">Tap one to see how it's done.</p></div>
    <div class="card mt16">${Object.entries(EXERCISES).map(([id, d]) => `<button class="list-row" data-act="see" data-id="${id}"><div class="exthumb">${figure(id, 'to')}</div><div class="grow"><b>${d.name}</b><span>${EQUIPMENT[d.equip]}</span></div><span class="chev">${icon('right')}</span></button>`).join('')}</div>${safety}` });
  on(el, {
    see: (b) => { const d = EXERCISES[b.dataset.id]; sheet(`<div class="sheet-head"><div class="h2">${d.name}</div><button class="xbtn" data-close aria-label="Close">${icon('x')}</button></div>${beforeAfter(b.dataset.id)}
      <ol style="padding-left:22px;line-height:1.55;font-size:16px">${d.how.map((h) => `<li style="margin-top:6px">${h}</li>`).join('')}</ol><p class="pill-note mt16">${d.avoid}</p>`); },
  });
});

// =====================================================================
// Progress
// =====================================================================
route('workout-history', async (el, _a, alive) => {
  const s = subject();
  const head = `${backBar('', 'workouts')}<div class="on-hero"><div class="eyebrow">${esc(s.display_name)}</div><div class="h1 mt4">Progress</div></div>`;
  el.innerHTML = frame({ heroH: 230, body: head + loadingHtml });
  const list = await rows('workout_sessions', (q) => q.eq('member_id', s.id).order('day', { ascending: false }).order('created_at', { ascending: false }));
  if (!alive()) return;
  const wk = mondayOf(today()), weeks = Array.from({ length: 8 }, (_, i) => addDays(wk, (i - 7) * 7));
  const inWeek = (w) => list.filter((x) => x.day >= w && x.day < addDays(w, 7));
  const bars = weeks.map((w) => ({ w, n: inWeek(w).length, m: Math.round(sum(inWeek(w).map((x) => +x.walk_minutes))) }));
  const chart = (k, unit) => { const max = Math.max(1, ...bars.map((b) => b[k])); return `<div class="chartbox"><svg viewBox="0 0 320 120" role="img" aria-label="${unit} each week">${bars.map((b, i) => { const h = (b[k] / max) * 78, x = i * 40 + 6; return `<rect x="${x}" y="${96 - h}" width="28" height="${Math.max(h, 2)}" rx="6" fill="${i === 7 ? 'url(#gBarHi)' : 'url(#gBar)'}"/>${b[k] ? `<text class="axis" x="${x + 14}" y="${90 - h}" text-anchor="middle">${b[k]}</text>` : ''}<text class="axis" x="${x + 14}" y="112" text-anchor="middle">${i === 7 ? 'Now' : fmtDay(b.w, { day: 'numeric', month: 'numeric' })}</text>`; }).join('')}</svg></div>`; };
  const line = (e) => `${e.reps}${EXERCISES[e.id].each ? ' each side' : ''}${e.sets > 1 ? ` × ${e.sets} sets` : ''}${e.kg ? `, ${e.kg} kg` : ''}${e.tube ? `, ${e.tube.toLowerCase()} tube` : ''}`;
  const strength = Object.keys(EXERCISES).map((id) => ({ id, all: list.flatMap((x) => (x.exercises || []).filter((e) => e.id === id && e.sets).map((e) => ({ ...e, day: x.day }))) })).filter((g) => g.all.length);
  el.innerHTML = frame({ heroH: 230, body: `${head}
    <div class="card mt16"><div class="stat3"><div><b>${inWeek(wk).length}</b><span>this week</span></div><div><b>${list.length}</b><span>all together</span></div><div><b>${Math.round(sum(list.map((x) => +x.walk_minutes)))}</b><span>walking min</span></div></div></div>
    ${badgesFor(s) ? `<a class="btn ghost mt12" href="#/badges">${icon('spark')} See my badges</a>` : ''}
    ${list.length ? `<div class="section-label">Sessions each week</div><div class="card">${chart('n', 'Sessions')}</div>
    <div class="section-label">Walking minutes each week</div><div class="card">${chart('m', 'Walking minutes')}</div>` : '<div class="card empty">Your sessions will show here after your first one.</div>'}
    ${strength.length ? `<div class="section-label">Strength</div><div class="card">${strength.map((g) => { const now = g.all[0], first = g.all[g.all.length - 1]; return `<div class="medrow"><div class="exthumb">${figure(g.id, 'to')}</div><div class="grow"><b>${EXERCISES[g.id].name}</b><span>Latest: ${line(now)}</span>${g.all.length > 1 ? `<br><span>First: ${line(first)}</span>` : ''}</div></div>`; }).join('')}</div>` : ''}
    ${list.length ? `<div class="section-label">All sessions</div><div class="card">${list.slice(0, 60).map((x) => { const did = (x.exercises || []).filter((e) => e.sets).length, sk = (x.exercises || []).filter((e) => e.skipped).length; return `<div class="medrow"><div class="grow"><b>${KIND[x.kind]}</b><span>${dayName(x.day)} ${fmtDay(x.day)} · ${Math.max(1, Math.round(x.minutes))} min${did ? ` · ${did} exercises` : ''}${sk ? ` · ${sk} skipped` : ''}${x.effort ? ` · ${EFFORT[x.effort - 1].toLowerCase()}` : ''}</span>${x.note ? `<br><span>${esc(x.note)}</span>` : ''}</div>${mayEdit(s) ? `<button class="xbtn" data-act="del" data-id="${x.id}" aria-label="Delete">${icon('trash')}</button>` : ''}</div>`; }).join('')}</div>` : ''}` });
  on(el, { del: async (b) => { if (await confirmBox('Delete this session?', 'This can\'t be undone.', 'Delete', true)) { try { await remove('workout_sessions', b.dataset.id); toast('Deleted'); redo(); } catch (e) { toast(e.message); } } } });
});

// =====================================================================
// Badges
// =====================================================================
route('badges', async (el, _a, alive) => {
  const s = badgesFor(subject()) ? subject() : state.me;
  const head = `${backBar('', state.me.workouts_on ? 'workouts' : 'today')}<div class="on-hero"><div class="eyebrow">${esc(s.display_name)}</div><div class="h1 mt4">Badges</div></div>`;
  el.innerHTML = frame({ heroH: 230, body: head + loadingHtml });
  const all = await badgesOf(s); if (!alive()) return;
  const got = earned(all).sort((a, b) => b.day.localeCompare(a.day)), next = nextUp(all), later = toCome(all).filter((b) => b !== next);
  el.innerHTML = frame({ heroH: 230, body: `${head}
    <div class="card mt16">${got.length ? `<div class="medals">${got.map((b) => medal(b, true)).join('')}</div>` : '<p class="lead center">Your first badge is waiting for you.</p>'}
      ${next ? `<p class="nextup mt16"><b>Next: ${next.name}</b><span>${next.what}${next.need > 1 && next.have ? `. ${next.have} of ${next.need} so far` : ''}</span></p>` : '<p class="nextup mt16"><b>That\'s all of them. Amazing!</b></p>'}</div>
    ${later.length ? `<div class="section-label">Still to come</div><div class="card">${later.map((b) => `<div class="later"><div class="disc small" aria-hidden="true">${b.art}</div><div><b>${b.name}</b><span>${b.what}</span></div></div>`).join('')}</div>` : ''}
    <p class="muted small mt12" style="line-height:1.5">Badges are for turning up. Walks and gentle days count, rest never costs you one, and there's no rush.</p>` });
  on(el, {});
});
