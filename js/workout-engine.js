// Runs a workout by the real clock, and speaks over music.
import { cuesFor, info, EXERCISES } from './workout-plan.js';

// ---------- the voice ----------
const CLIPS = ['welcome', 'welcome_demo', 'welcome_walk', 'equip', 'p1', 'p2', 'p3', 'p4', 'x_treadmill', 'x_floorwalk', 'x_march', 'x_sidestep', 'x_sit', 'x_calf',
  'x_curl', 'x_curl_bare', 'x_row', 'x_wall', 'x_side', 'x_leg', 'x_ham', 'x_rest', 'begin', 'begin_warm', 'ten_swap', 'ten_last', 'ten_ready', 'n5', 'n4', 'n3', 'n2', 'n1',
  'rest', 'swap', 'sides', 'newpair', 'round', 'extra', 'cool', 'done', 'walk_begin', 'half', 'minute', 'walk_done', 'demo_done', 'skip'];
const buffers = {};
let loading = null;
const decoder = () => new OfflineAudioContext(1, 1, 32000); // turns files into sound without interrupting music
export function loadVoice() {
  loading ||= (async () => {
    const dec = decoder();
    await Promise.all(CLIPS.map(async (k) => {
      const res = await fetch(`audio/${k}.mp3`);
      if (!res.ok) throw new Error('The voice didn\'t load');
      buffers[k] = await dec.decodeAudioData(await res.arrayBuffer());
    }));
    const c = dec.createBuffer(1, 32000 * 0.55, 32000), d = c.getChannelData(0); // a soft two-note chime
    for (let i = 0; i < d.length; i++) { const t = i / 32000, u = t - 0.16; d[i] = 0.38 * (Math.sin(4146 * t) * Math.exp(-9 * t) + (u > 0 ? Math.sin(5526 * u) * Math.exp(-9 * u) : 0)) * Math.min(1, t * 200); }
    buffers.chime = c;
  })().catch((e) => { loading = null; throw e; });
  return loading;
}
// A person's recorded name comes from the family's private database, never from the app's public files
export async function loadName(id, base64) {
  if (!base64 || buffers[`name:${id}`]) return;
  try { buffers[`name:${id}`] = await decoder().decodeAudioData(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer); } catch { /* falls back to "First person" */ }
}
export const nameClip = (id, i) => (buffers[`name:${id}`] ? `name:${id}` : `p${i + 1}`);

export class Voice {
  constructor(volume = 1) { // create this from a tap, or the phone blocks the sound
    this.muted = false; this.playing = [];
    // "transient" is the setting that let music keep playing in the iPhone test
    if (navigator.audioSession) { try { navigator.audioSession.type = 'transient'; } catch { /* older phones */ } }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC(); this.gain = this.ctx.createGain(); this.gain.gain.value = volume; this.gain.connect(this.ctx.destination);
    this.wake();
  }
  wake() { return this.ctx?.resume().catch(() => {}); }
  get working() { return this.ctx?.state === 'running'; }
  hush() { this.playing.forEach((s) => { try { s.stop(); } catch { /* finished */ } }); this.playing = []; }
  // Replaces whatever is being said, so old instructions never pile up
  say(keys) {
    this.hush();
    if (this.muted || !this.working) return;
    let at = this.ctx.currentTime + 0.03;
    for (const k of keys) {
      if (!buffers[k]) continue;
      const s = this.ctx.createBufferSource(); s.buffer = buffers[k]; s.connect(this.gain); s.start(at);
      at += buffers[k].duration + 0.08; this.playing.push(s);
    }
    this.until = at;
  }
  get speaking() { return !!this.ctx && this.playing.length > 0 && this.ctx.currentTime < this.until; }
  close() { this.hush(); this.ctx?.close().catch(() => {}); this.ctx = null; if (navigator.audioSession) { try { navigator.audioSession.type = 'auto'; } catch { /* fine */ } } }
}

// ---------- keeping the screen on ----------
export class Awake {
  constructor() { this.want = true; this.ask(); this.again = () => { if (!document.hidden) this.ask(); }; document.addEventListener('visibilitychange', this.again); }
  async ask() {
    try { const l = await navigator.wakeLock.request('screen'); if (this.want) this.lock = l; else l.release(); } catch { /* the phone may dim as usual */ }
  }
  stop() { this.want = false; this.lock?.release().catch(() => {}); document.removeEventListener('visibilitychange', this.again); }
}

// ---------- the timer ----------
const LATE = 1.5, ASLEEP = 3; // seconds
export class Runner {
  constructor({ parts, people, voice, paint, finish }) {
    Object.assign(this, { parts, people, voice, paint, finish, i: -1, paused: false, over: false, slept: false });
    this.names = people.map((p, k) => nameClip(p.id, k));
    this.record = people.map(() => ({ sets: {}, skipped: {}, walked: 0 }));
    this.active = 0; // seconds of real workout time, without pauses
    this.enter(0, Date.now());
    this.timer = setInterval(() => this.tick(), 100);
    this.hide = () => { if (document.hidden && !this.paused && !this.over) this.pause(true); };
    document.addEventListener('visibilitychange', this.hide);
    this.tick();
  }
  get part() { return this.parts[this.i]; }
  get elapsed() { return ((this.paused ? this.pausedAt : Date.now()) - this.t0) / 1000; }
  get left() { return Math.max(0, this.part.dur - this.elapsed); }
  get totalLeft() { return this.left + this.parts.slice(this.i + 1).reduce((a, p) => a + p.dur, 0); }
  enter(i, at) {
    this.i = i; this.t0 = this.last = at; this.cues = cuesFor(this.parts, i, this.names); this.out = new Set(this.outNext || []); this.outNext = null;
  }
  tick() {
    if (this.paused || this.over) return;
    const now = Date.now(), dt = (now - this.last) / 1000;
    if (dt > ASLEEP) { this.pause(true, this.last); return; } // the phone went to sleep: wait here rather than jump ahead
    this.count(dt); this.last = now;
    if (this.elapsed >= this.part.dur) { this.leave(true, this.t0 + this.part.dur * 1000); if (this.over) return; }
    const due = this.cues.filter((c) => !c.done && this.when(c) <= this.elapsed);
    due.forEach((c) => { c.done = true; });
    const cue = due[due.length - 1];
    if (cue && this.elapsed - this.when(cue) <= LATE) this.voice.say(cue.say);
    this.paint(this);
  }
  when(c) { return c.end ? this.part.dur - c.t : c.t; }
  count(dt) {
    if (['ready', 'done'].includes(this.part.type)) return;
    this.active += dt;
    if (['warm', 'walk'].includes(this.part.type)) this.part.at.forEach((id, k) => { if (info(id).walk && !this.out.has(k)) this.record[k].walked += dt; });
  }
  // Close off the current part: note what each person did, then move on
  leave(finished, at = Date.now()) {
    const p = this.part;
    if (p.type === 'work') {
      const enough = finished || this.elapsed >= p.dur / 2;
      p.at.forEach((id, k) => { if (EXERCISES[id]) { const box = enough && !this.out.has(k) ? 'sets' : 'skipped'; this.record[k][box][id] = (this.record[k][box][id] || 0) + 1; } });
    }
    if (this.i + 1 >= this.parts.length) return this.end(true);
    this.enter(this.i + 1, at);
  }
  pause(asleep = false, at = Date.now()) {
    if (this.paused || this.over) return;
    this.pausedAt = at; this.paused = true; this.slept = asleep; this.voice.hush(); this.paint(this);
  }
  resume() {
    if (!this.paused) return;
    const now = Date.now();
    this.t0 += now - this.pausedAt; this.last = now; this.paused = false; this.slept = false;
    this.voice.wake()?.then(() => { if (!this.paused && !this.over && this.elapsed < this.part.dur - 12 && ['ready', 'rest'].includes(this.part.type)) this.repeat(); });
    this.tick();
  }
  skipPart() { if (this.over) return; const was = this.paused; if (was) this.resume(); this.voice.hush(); this.leave(false); if (!this.over) this.tick(); }
  // One person sits this one out; the other carries on
  toggleSkip(k) {
    const set = ['ready', 'rest'].includes(this.part.type) ? (this.outNext ||= new Set()) : this.out;
    if (set.has(k)) set.delete(k); else set.add(k);
    this.paint(this);
  }
  isOut(k) { return (['ready', 'rest'].includes(this.part.type) ? this.outNext : this.out)?.has(k) || false; }
  addTime(secs) {
    this.part.dur += secs;
    this.cues.forEach((c) => { if (c.end && this.when(c) > this.elapsed) c.done = false; });
    if (!this.paused && !this.voice.speaking) this.voice.say(['extra']); // never talk over the station instructions
    this.paint(this);
  }
  repeat() { const c = this.cues.filter((x) => !x.end && x.t <= this.elapsed).pop(); if (c) this.voice.say(c.say); }
  end(completed = false) {
    if (this.over) return;
    this.over = true; clearInterval(this.timer); document.removeEventListener('visibilitychange', this.hide);
    if (completed) setTimeout(() => this.voice.close(), 400); else this.voice.close();
    this.finish(this, completed);
  }
  // Finish early: count the station in progress if it was mostly done
  finishEarly() { if (this.part.type === 'work' && this.elapsed >= this.part.dur / 2) this.noteCurrent(); this.end(false); }
  noteCurrent() { this.part.at.forEach((id, k) => { if (EXERCISES[id] && !this.out.has(k)) this.record[k].sets[id] = (this.record[k].sets[id] || 0) + 1; }); }
}
