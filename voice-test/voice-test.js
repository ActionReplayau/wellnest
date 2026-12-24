// A stand-alone page for finding out how an iPhone web app can speak over music.
// It saves answers on this phone only and never touches the Wellnest database.
const LINES = {
  sample: 'Ten seconds remaining. Slow down, put your weights down gently, and prepare to change stations.',
  welcome: 'Welcome. This is a short demonstration. Make sure your chair is nearby.',
  ready: 'First person, get ready for chair sit to stands. Second person, get ready for calf raises.',
  begin: 'Begin. Move slowly and comfortably.',
  ten: 'Ten seconds remaining. Prepare to change stations.',
  n5: 'Five.', n4: 'Four.', n3: 'Three.', n2: 'Two.', n1: 'One.',
  swap: 'Stop and recover. Time to swap. First person, calf raises. Second person, chair sit to stands.',
  done: 'Stop and recover. That is the end of the demonstration. Well done, both of you.',
};
// The ways of speaking being compared. `session` is what we ask the phone's audio system for.
const WAYS = [
  { id: 'phone', name: 'Voice 1', voice: 'phone', session: 'auto', about: 'The phone\'s own voice' },
  { id: 'phone-mix', name: 'Voice 2', voice: 'phone', session: 'ambient', about: 'The phone\'s own voice, asked to share with music' },
  { id: 'clip-mix', name: 'Voice 3', voice: 'clip', session: 'transient', about: 'A recorded voice, played over the music' },
  { id: 'clip-solo', name: 'Voice 4', voice: 'clip', session: 'transient-solo', about: 'A recorded voice that takes turns with the music' },
  { id: 'clip-play', name: 'Voice 5', voice: 'clip', session: 'playback', about: 'A recorded voice, treated like a podcast' },
];
const MUSIC = ['Got quieter, then came back', 'Stayed the same volume', 'Stopped, then started again', 'Stopped and stayed off'];
const HEARD = ['Yes, clearly', 'Yes, but hard to hear', 'No'];

const KEY = 'wellnest-voice-test';
let saved = { answers: {}, demo: {}, lock: {}, way: null, voice: '' };
try { saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* first visit */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode */ } };

const app = document.getElementById('app');
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

// ---------- sound ----------
const buffers = {};
const clipsReady = (async () => {
  const dec = new OfflineAudioContext(1, 1, 44100); // decodes without touching the phone's audio
  await Promise.all(Object.keys(LINES).map(async (k) => {
    const res = await fetch(`clips/${k}.mp3`);
    if (!res.ok) throw new Error(`clip ${k}: ${res.status}`);
    buffers[k] = await dec.decodeAudioData(await res.arrayBuffer());
  }));
})();
clipsReady.catch((e) => { console.error(e); toast('The recorded voice didn\'t load. Check your internet and reopen.'); });

const auVoices = () => (window.speechSynthesis?.getVoices() || []).filter((v) => /^en[-_]AU/i.test(v.lang));
function setSession(type) {
  if (!navigator.audioSession) return 'not available';
  try { navigator.audioSession.type = type; } catch { /* unsupported type */ }
  return navigator.audioSession.type;
}

// One speaker per test. say() replaces whatever is being said, so old instructions never queue up.
class Speaker {
  constructor(way) { // must be created from a tap, or the phone blocks the sound
    this.way = way; this.closed = false; this.src = null; this.got = setSession(way.session);
    if (way.voice === 'clip') {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx.resume();
    }
  }
  hush() {
    if (this.way.voice === 'phone') { if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel(); } else if (this.src) {
      this.src.onended = null; try { this.src.stop(); } catch { /* already finished */ } this.src = null;
    }
  }
  say(key, { started, ended } = {}) {
    if (this.closed) return;
    this.hush();
    if (this.way.voice === 'phone') {
      const u = new SpeechSynthesisUtterance(LINES[key]);
      const v = auVoices().find((x) => x.voiceURI === saved.voice) || auVoices()[0];
      if (v) u.voice = v;
      u.lang = 'en-AU';
      u.onstart = () => started?.();
      u.onend = u.onerror = () => ended?.();
      this.utterance = u; // keep hold of it, or some browsers drop the events
      speechSynthesis.speak(u);
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffers[key]; src.connect(this.ctx.destination); this.src = src;
    src.onended = () => {
      if (this.src === src) this.src = null;
      if (this.way.session === 'transient-solo' && !this.closed) this.ctx.suspend(); // hand the sound back to the music
      ended?.();
    };
    this.ctx.resume().then(() => { if (this.src === src) started?.(); }, () => {});
    src.start();
  }
  close() {
    if (this.closed) return;
    this.hush(); this.closed = true;
    this.ctx?.close().catch(() => {});
    setSession('auto');
  }
}

// ---------- timed run: follows the real clock, and skips anything it is late for ----------
const LATE = 1500;
class Run {
  constructor(steps, length, speaker, paint, finish) {
    Object.assign(this, { steps, length, speaker, paint, finish, next: 0, spoken: 0, missed: 0, biggestGap: 0, paused: false, over: false });
    this.t0 = this.last = Date.now();
    this.timer = setInterval(() => this.tick(), 100);
    this.tick();
  }
  get elapsed() { return (this.paused ? this.pausedAt : Date.now()) - this.t0; }
  tick() {
    if (this.paused || this.over) return;
    const now = Date.now();
    this.biggestGap = Math.max(this.biggestGap, now - this.last); this.last = now;
    let due = null;
    while (this.next < this.steps.length && this.steps[this.next].at * 1000 <= this.elapsed) {
      if (due) this.missed++;
      due = this.steps[this.next++];
    }
    if (due) {
      if (this.elapsed - due.at * 1000 > LATE) this.missed++;
      else this.speaker.say(due.say, { started: () => { this.spoken++; } });
    }
    this.paint(this);
    if (this.elapsed >= this.length * 1000) this.end(true);
  }
  pause() { if (!this.paused) { this.pausedAt = Date.now(); this.paused = true; this.speaker.hush(); } }
  resume() { if (this.paused) { this.t0 += Date.now() - this.pausedAt; this.last = Date.now(); this.paused = false; this.tick(); } }
  end(completed = false) {
    if (this.over) return;
    this.over = true; clearInterval(this.timer); this.speaker.close(); this.finish(this, completed);
  }
}
let run = null;

// ---------- keeping the screen on ----------
let lock = null, wantLock = false;
async function keepAwake() {
  wantLock = true;
  if (!navigator.wakeLock) { saved.demo.screen = 'not available'; return; }
  try {
    const l = await navigator.wakeLock.request('screen');
    if (!wantLock) { l.release(); return; }
    lock = l; saved.demo.screen = 'accepted';
  } catch (e) { saved.demo.screen = `refused (${e.name})`; }
}
function letSleep() { wantLock = false; lock?.release().catch(() => {}); lock = null; }
document.addEventListener('visibilitychange', () => { if (!document.hidden && wantLock) keepAwake(); });

// ---------- screens ----------
const frame = (html) => { app.innerHTML = `<div class="scr notabs">${html}</div>`; window.scrollTo(0, 0); };
function toast(msg) {
  const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3500);
}
const opts = (name, list, val) => `<div class="opts">${list.map((x, i) => `<button class="opt ${val === i ? 'on' : ''}" data-act="answer" data-q="${name}" data-v="${i}">${x}</button>`).join('')}</div>`;
const title = (h, p) => `<div class="h1">${h}</div><p class="lead mt8">${p}</p>`;

function bestWay() {
  if (saved.way) return saved.way;
  const score = (w) => {
    const a = saved.answers[w.id]; if (!a || a.heard == null || a.music == null) return -1;
    return [20, 8, 0][a.heard] + [6, 4, 2, 0][a.music];
  };
  return [...WAYS].sort((a, b) => score(b) - score(a))[0].id;
}

const screens = {
  home() {
    frame(`${title('Voice test', 'A quick test, about 10 minutes, to find out how your iPhone handles spoken instructions while Spotify plays.')}
      ${installed ? '' : `<div class="card mt16"><div class="h2">First, add this to your Home Screen</div>
        <p class="lead">Wellnest runs from your Home Screen, so the test needs to as well.</p>
        <ol class="list"><li>Tap the Share button in Safari (a square with an arrow pointing up). If you can't see it, tap the three dots first.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open the new <b>Voice test</b> icon.</li></ol>
        <button class="btn ghost mt16" data-act="go" data-to="before">Carry on in Safari instead</button></div>`}
      ${installed ? '<button class="btn mt24" data-act="go" data-to="before">Start</button>' : ''}
      ${Object.keys(saved.answers).length ? '<button class="btn ghost mt12" data-act="go" data-to="results">See my results so far</button>' : ''}`);
  },
  before() {
    frame(`${title('Before you start', 'Three things to set up.')}
      <div class="card mt16"><ol class="list" style="margin-top:0"><li>Turn the iPhone's <b>silent mode off</b>, so the phone can ring.</li><li>Turn the volume up to about halfway.</li><li>Open Spotify, <b>play a song</b>, then come back here.</li></ol></div>
      <button class="btn mt24" data-act="go" data-to="voice" data-n="0">The music is playing</button>`);
  },
  voice(n = 0) {
    n = +n; const w = WAYS[n], a = saved.answers[w.id] || {};
    const list = auVoices();
    frame(`<div class="step">Part 1 of 3</div>${title(`${w.name} of ${WAYS.length}`, `${w.about}. Listen to the music while it speaks.`)}
      ${w.voice === 'phone' && list.length > 1 ? `<label class="q" style="display:block" for="pick">Which Australian voice?</label><select class="pick" id="pick">${list.map((v) => `<option></option>`).join('')}</select>` : ''}
      <button class="btn mt16" data-act="play" data-n="${n}">${a.played ? 'Play it again' : 'Play the voice'}</button>
      <div id="qs" ${a.played ? '' : 'hidden'}>
        <div class="q">Could you hear the voice?</div>${opts('heard', HEARD, a.heard)}
        <div class="q">What did the music do?</div>${opts('music', MUSIC, a.music)}
        <p class="lead">If the music stopped for good, press play in Spotify again before the next one.</p></div>
      <button class="btn ghost mt24" data-act="next" data-n="${n}">${n < WAYS.length - 1 ? 'Next voice' : 'Go to part 2'}</button>`);
    app.dataset.way = w.id;
    const pick = document.getElementById('pick');
    if (pick) {
      list.forEach((v, i) => { pick.options[i].textContent = v.name; pick.options[i].value = v.voiceURI; });
      pick.value = list.some((v) => v.voiceURI === saved.voice) ? saved.voice : list[0].voiceURI;
      pick.addEventListener('change', () => { saved.voice = pick.value; save(); });
    }
  },
  demo() {
    frame(`<div class="step">Part 2 of 3</div>${title('Mini workout', 'A 90 second demonstration that runs by itself. You don\'t need to exercise. Put the phone down, don\'t touch it, and check the screen stays on.')}
      <label class="q" style="display:block" for="way">Voice to use</label>${wayPicker()}
      <p class="lead">Keep Spotify playing. Nothing here is saved as a workout.</p>
      <button class="btn mt16" data-act="startdemo">Start demonstration</button>
      <button class="btn ghost mt12" data-act="go" data-to="lock">Skip to part 3</button>`);
  },
  demoq() {
    const d = saved.demo;
    frame(`<div class="step">Part 2 of 3</div>${title('How was that?', 'Tap one answer for each.')}
      <div class="q">Were the instructions and countdown on time?</div>${opts('d:timing', ['Yes', 'A little late', 'Some were missing'], d.timing)}
      <div class="q">Did the screen stay on by itself?</div>${opts('d:stayed', ['Yes', 'No, it went dark'], d.stayed)}
      <div class="q">How was the music?</div>${opts('d:music', ['Good to exercise to', 'It jumped up and down too much', 'It stopped'], d.music)}
      <button class="btn mt24" data-act="go" data-to="lock">Go to part 3</button>
      <button class="btn ghost mt12" data-act="go" data-to="demo">Run it again</button>`);
  },
  lock() {
    frame(`<div class="step">Part 3 of 3</div>${title('Screen locked', 'This checks whether the voice keeps going when the phone is locked.')}
      <div class="card mt16"><ol class="list" style="margin-top:0"><li>Tap Start below.</li><li>Straight away, press the side button to lock the phone.</li><li>Listen for one minute. It should count down from five, one number every 10 seconds, then say well done.</li><li>Unlock the phone and come back here.</li></ol></div>
      <label class="q" style="display:block" for="way">Voice to use</label>${wayPicker()}
      <button class="btn mt16" data-act="startlock">Start</button>
      <button class="btn ghost mt12" data-act="go" data-to="results">Skip to results</button>`);
  },
  lockq() {
    frame(`<div class="step">Part 3 of 3</div>${title('While it was locked', 'Tap one answer.')}
      <div class="q">Did you hear the voice while the phone was locked?</div>${opts('l:heard', ['Yes, all of it', 'Some of it', 'No'], saved.lock.heard)}
      <button class="btn mt24" data-act="go" data-to="results">See my results</button>
      <button class="btn ghost mt12" data-act="go" data-to="lock">Run it again</button>`);
  },
  results() {
    frame(`${title('Your results', 'Tap Copy, then paste them into your chat with Claude.')}
      <button class="btn mt16" data-act="copy">Copy my results</button>
      <div class="card mt16"><pre id="out"></pre></div>
      <button class="btn ghost mt16" data-act="go" data-to="home">Back to the start</button>
      <div class="center mt16"><button class="linkbtn" data-act="clear">Clear my answers</button></div>`);
    document.getElementById('out').textContent = report();
  },
};
const wayPicker = () => `<select class="pick" id="way">${WAYS.map((w) => `<option value="${w.id}" ${w.id === bestWay() ? 'selected' : ''}>${w.name}: ${w.about}</option>`).join('')}</select>`;

function report() {
  const say = (list, i) => (i == null ? 'not answered' : list[i]);
  const d = saved.demo, l = saved.lock, nameOf = (id) => WAYS.find((w) => w.id === id)?.name || 'not run';
  const ver = navigator.userAgent.match(/Version\/([\d.]+)/)?.[1] || navigator.userAgent.match(/OS (\d+_\d+)/)?.[1] || 'unknown';
  return ['VOICE TEST RESULTS', `Opened from Home Screen: ${installed ? 'yes' : 'no'}`, `Safari version: ${ver}`,
    `Audio settings: ${navigator.audioSession ? 'available' : 'not available'}`, `Australian voices: ${auVoices().map((v) => v.name).join(', ') || 'none found'}`, '',
    ...WAYS.map((w) => { const a = saved.answers[w.id] || {}; return `${w.name} (${w.id}, got ${a.got || 'nothing'})\n  Heard: ${say(HEARD, a.heard)}\n  Music: ${say(MUSIC, a.music)}`; }), '',
    `Mini workout: ${nameOf(d.way)}${d.way ? (d.completed ? '' : ', stopped early') : ''}`,
    `  Timing: ${say(['on time', 'a little late', 'some missing'], d.timing)}`, `  Screen stayed on: ${say(['yes', 'no'], d.stayed)}; request ${d.screen || 'not made'}`,
    `  Music: ${say(['good', 'jumped too much', 'stopped'], d.music)}`, `  Spoken ${d.spoken ?? '-'}, missed ${d.missed ?? '-'}, longest freeze ${d.gap ?? '-'}s`, '',
    `Locked: ${nameOf(l.way)}${l.way && !l.hidden ? ', but the phone was not locked' : ''}`, `  Heard: ${say(['all', 'some', 'none'], l.heard)}`,
    `  Spoken ${l.spoken ?? '-'}, missed ${l.missed ?? '-'}, longest freeze ${l.gap ?? '-'}s`].join('\n');
}
const secs = (ms) => Math.round(ms / 100) / 10;

const COUNT = (end) => [5, 4, 3, 2, 1].map((n) => ({ at: end - n, say: `n${n}` }));
const DEMO = [
  { at: 0, say: 'welcome' }, { at: 8, say: 'ready' }, { at: 18, say: 'begin' }, { at: 29, say: 'ten' }, ...COUNT(39),
  { at: 39, say: 'swap' }, { at: 54, say: 'begin' }, { at: 65, say: 'ten' }, ...COUNT(75), { at: 75, say: 'done' },
];
const PHASES = [
  { to: 18, label: 'Get ready', a: 'Chair sit-to-stand', b: 'Calf raises' }, { to: 39, label: 'Exercise', a: 'Chair sit-to-stand', b: 'Calf raises' },
  { to: 54, label: 'Recover and swap', a: 'Calf raises', b: 'Chair sit-to-stand' }, { to: 75, label: 'Exercise', a: 'Calf raises', b: 'Chair sit-to-stand' },
  { to: 85, label: 'Finished', a: 'Rest', b: 'Rest' },
];
const LOCKED = [...[5, 4, 3, 2, 1].map((n, i) => ({ at: (i + 1) * 10, say: `n${n}` })), { at: 60, say: 'done' }];

function chosenWay() { const id = document.getElementById('way').value; saved.way = id; save(); return WAYS.find((w) => w.id === id); }
const usable = (w) => {
  if (w.voice === 'phone' ? window.speechSynthesis : buffers.done && Object.keys(buffers).length === Object.keys(LINES).length) return true;
  toast(w.voice === 'phone' ? 'This phone has no built-in voice for web pages.' : 'The recorded voice is still loading. Try again in a moment.');
  return false;
};

let sample = null;
const acts = {
  go: (b) => show(b.dataset.to, b.dataset.n),
  play(b) {
    const w = WAYS[+b.dataset.n]; if (!usable(w)) return;
    sample?.close(); const sp = sample = new Speaker(w);
    const done = () => { if (sample === sp) sample = null; sp.close(); };
    sp.say('sample', { ended: done });
    saved.answers[w.id] = { ...saved.answers[w.id], played: true, got: sp.got }; save();
    b.textContent = 'Play it again'; document.getElementById('qs').hidden = false;
  },
  answer(b) {
    const q = b.dataset.q, v = +b.dataset.v;
    if (q.startsWith('d:')) saved.demo[q.slice(2)] = v; else if (q.startsWith('l:')) saved.lock[q.slice(2)] = v;
    else { const id = app.dataset.way; saved.answers[id] = { ...saved.answers[id], [q]: v }; saved.way = null; }
    save(); b.parentElement.querySelectorAll('.opt').forEach((x) => x.classList.toggle('on', x === b));
  },
  next: (b) => { const n = +b.dataset.n + 1; if (n < WAYS.length) show('voice', n); else show('demo'); },
  startdemo() {
    const w = chosenWay(); if (!usable(w)) return;
    saved.demo = { way: w.id }; keepAwake();
    frame(`<div class="center"><span class="chip">Demonstration, not saved</span></div><div class="phase mt24" id="ph"></div><div class="clock" id="ck"></div>
      <div class="duo"><div class="a"><small>First person</small><span id="pa"></span></div><div class="b"><small>Second person</small><span id="pb"></span></div></div>
      <div class="two"><button class="btn" data-act="pause">Pause</button><button class="btn ghost" data-act="stop">Stop</button></div>`);
    const el = (id) => document.getElementById(id);
    run = new Run(DEMO, 85, new Speaker(w), (r) => {
      const t = r.elapsed / 1000, p = PHASES.find((x) => t < x.to) || PHASES.at(-1);
      el('ph').textContent = p.label; el('ck').textContent = Math.max(0, Math.ceil(p.to - t)); el('pa').textContent = p.a; el('pb').textContent = p.b;
    }, (r, completed) => {
      Object.assign(saved.demo, { completed, spoken: r.spoken, missed: r.missed, gap: secs(r.biggestGap) }); save(); letSleep(); run = null; show('demoq');
    });
  },
  startlock() {
    const w = chosenWay(); if (!usable(w)) return;
    saved.lock = { way: w.id };
    frame(`<div class="phase mt24">Lock the phone now</div><div class="clock mt16" id="ck"></div><p class="lead center mt16">Press the side button, then listen for one minute.</p>
      <button class="btn ghost mt24" data-act="stop">Stop</button>`);
    run = new Run(LOCKED, 68, new Speaker(w), (r) => {
      if (document.hidden) saved.lock.hidden = true;
      document.getElementById('ck').textContent = Math.max(0, Math.ceil(68 - r.elapsed / 1000));
    }, (r) => { Object.assign(saved.lock, { spoken: r.spoken, missed: r.missed, gap: secs(r.biggestGap) }); save(); run = null; show('lockq'); });
  },
  pause(b) { if (!run) return; if (run.paused) run.resume(); else run.pause(); b.textContent = run?.paused ? 'Resume' : 'Pause'; },
  stop: () => run?.end(false),
  async copy() {
    try { await navigator.clipboard.writeText(report()); toast('Copied. Now paste it into the chat.'); } catch { toast('Couldn\'t copy. Press and hold the text to copy it.'); }
  },
  clear() { saved = { answers: {}, demo: {}, lock: {}, way: null, voice: saved.voice }; save(); show('home'); },
};
document.addEventListener('visibilitychange', () => { if (document.hidden && run && saved.lock.way && !wantLock) saved.lock.hidden = true; });
function show(name, arg) { sample?.close(); sample = null; screens[name](arg); }
app.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) acts[b.dataset.act](b); });
window.speechSynthesis?.getVoices(); // the list arrives a moment later on some phones
show('home');
