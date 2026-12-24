// What a workout is made of: the exercises, and how people are moved around the stations.
// Nothing here touches the screen, the sound or the database.

// equip: the one thing this station uses. Two people are never given the same one at the same time.
export const EXERCISES = {
  sit: { name: 'Chair sit-to-stand', equip: 'chair', reps: 8, clip: 'x_sit', how: ['Sit tall near the front of a sturdy chair.', 'Stand up slowly, then lower yourself back down with control.', 'Use your hands for support if you need to.'], avoid: 'Don\'t drop into the chair.' },
  calf: { name: 'Supported calf raises', equip: 'bench', reps: 10, clip: 'x_calf', how: ['Hold a steady benchtop.', 'Raise your heels slowly, then lower them under control.'], avoid: 'Keep your knees soft, not locked.' },
  curl: { name: 'Dumbbell bicep curls', equip: 'dumbbells', load: 'kg', reps: 8, clip: 'x_curl', how: ['Sit supported or stand, whichever is comfortable.', 'Keep your elbows close to your body.', 'Lift and lower slowly. Start with no weight or a very light one.'], avoid: 'No swinging or jerking.' },
  row: { name: 'Resistance tube rows', equip: 'tube', load: 'tube', reps: 8, clip: 'x_row', how: ['Check the tube for wear and tug the door anchor before you start.', 'Keep your body still and draw your elbows gently back.', 'Let the tube return slowly.'], avoid: 'Don\'t lean back or twist.' },
  wall: { name: 'Wall push-ups', equip: 'wall', reps: 8, clip: 'x_wall', how: ['Put your hands on the wall at chest height.', 'Bend your elbows to bring your chest closer, then press away.', 'Stand closer to the wall to make it easier.'], avoid: 'Don\'t lock your elbows.' },
  side: { name: 'Side arm raises', equip: 'dumbbells', load: 'kg', reps: 8, clip: 'x_side', how: ['Keep your elbows slightly bent.', 'Raise your arms out to the side as far as is comfortable, then lower slowly.', 'Start with no weight.'], avoid: 'There\'s no need to reach shoulder height.' },
  leg: { name: 'Supported side leg raises', equip: 'chair', reps: 8, each: true, clip: 'x_leg', how: ['Stand and hold the back of a sturdy chair.', 'Move one leg gently out to the side, then back.', 'Do one side, then the other.'], avoid: 'Don\'t lean. Keep your body steady.' },
  ham: { name: 'Supported hamstring curls', equip: 'bench', reps: 8, each: true, clip: 'x_ham', how: ['Stand and hold a steady benchtop.', 'Bend one knee slowly, lifting your heel towards your bottom.', 'Lower gently, then change sides.'], avoid: 'Keep your hips steady.' },
};
// Things that need no clearance and no shared equipment (except the treadmill)
export const EASY = {
  treadmill: { name: 'Treadmill walking', equip: 'treadmill', clip: 'x_treadmill', walk: true, note: 'Comfortable speed, no incline' },
  floorwalk: { name: 'Gentle floor walking', clip: 'x_floorwalk', walk: true, note: 'Easy pace' },
  march: { name: 'Easy marching on the spot', clip: 'x_march', note: 'Small, gentle steps' },
  sidestep: { name: 'Gentle side steps', clip: 'x_sidestep', note: 'Small, gentle steps' },
  rest: { name: 'Rest or walk gently', clip: 'x_rest', note: 'You\'ve done your sets' },
  cool: { name: 'Easy movement', note: 'Slow down and breathe' },
  walk: { name: 'Walking', walk: true, note: 'Comfortable pace' },
};
export const EQUIPMENT = { chair: 'Sturdy chair', bench: 'Steady benchtop', dumbbells: 'Dumbbells', tube: 'Resistance tube and door anchor', wall: 'Clear wall', treadmill: 'Treadmill' };
export const PAIRS = [['sit', 'calf'], ['curl', 'row'], ['wall', 'side'], ['leg', 'ham']];
export const TUBES = ['Extra light', 'Light', 'Medium', 'Heavy', 'Extra heavy'];
export const WEIGHTS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5];
export const MAX_PEOPLE = 4;
export const info = (id) => EXERCISES[id] || EASY[id];

// ---------- the eight-week plan (goals to choose from, never automatic) ----------
export const STAGES = [
  { to: 2, sets: 1, walk: [5, 15] }, { to: 4, sets: 2, walk: [10, 20] }, { to: 6, sets: 2, walk: [15, 25] }, { to: 8, sets: 3, walk: [20, 30] },
];
export const stageFor = (week) => STAGES.find((s) => week <= s.to) || STAGES[STAGES.length - 1];
export const DEFAULT_WEEK = ['rest', 'circuit', 'walk', 'circuit', 'walk', 'circuit', 'walk']; // Sunday first
export const KIND = { circuit: 'Full-body circuit', walk: 'Walk', rest: 'Rest and recover' };

export function targetText(id, person) {
  const x = EXERCISES[id];
  if (!x) return EASY[id]?.note || '';
  const set = person.ex?.[id] || {};
  const load = x.load === 'kg' ? (set.kg ? ` · ${set.kg} kg` : ' · no weight') : x.load === 'tube' ? ` · ${set.tube || TUBES[0]} tube` : '';
  return `Up to ${set.reps ?? x.reps}${x.each ? ' each side' : ''}${load}`;
}

// What one person does at a station, given what they're cleared for and how many sets they chose
function assign(id, person, round) {
  if (!EXERCISES[id]) return id;
  if (round > (person.sets || 1)) return 'rest';
  if (!person.cleared || person.ex?.[id]?.off) return 'march';
  return id;
}

/* A workout is a list of parts, each { type, dur, at, round }.
   type: ready, warm, rest, work, walk, cool, done.   at: what each person is doing (for rest and ready: what's next). */
export function buildCircuit(people, { work = 60, rest = 60, cool = 120, demo = false } = {}) {
  const n = people.length, slots = Math.max(2, n), parts = [];
  const rounds = demo ? 1 : Math.max(1, ...people.filter((p) => p.cleared).map((p) => p.sets || 1));
  const push = (type, dur, at, extra) => parts.push({ type, dur, at, ...extra });
  const before = (dur, at, extra) => push(parts.length ? 'rest' : 'ready', parts.length ? dur : 18 + 5 * n, at, extra);
  if (!demo) {
    for (let s = 0; s < slots; s++) {
      const at = people.map((_, i) => ((i + s) % slots === 0 ? 'treadmill' : 'floorwalk'));
      before(30, at, { cue: 'swap' });
      push('warm', n > 2 ? 120 : 180, at);
    }
  }
  for (let r = 1; r <= rounds; r++) {
    (demo ? PAIRS.slice(0, 1) : PAIRS).forEach((pair, b) => {
      const stations = [...pair, 'march', 'sidestep'].slice(0, slots);
      for (let s = 0; s < slots; s++) {
        const at = people.map((p, i) => assign(stations[(i + s) % slots], p, r));
        before(rest, at, { cue: s ? 'swap' : b === 0 && r > 1 ? 'round' : 'newpair', round: r });
        push('work', work, at, { round: r });
      }
    });
  }
  if (!demo) push('cool', cool, people.map(() => 'cool'));
  push('done', 7, people.map(() => 'cool'), { cue: demo ? 'demo_done' : 'done' });
  parts.rounds = rounds; parts.welcome = demo ? 'welcome_demo' : 'welcome';
  return parts;
}
export function buildWalk(people, minutes) {
  const at = people.map(() => 'walk');
  const parts = [{ type: 'ready', dur: 10, at }, { type: 'walk', dur: minutes * 60, at }, { type: 'done', dur: 6, at: people.map(() => 'cool'), cue: 'walk_done' }];
  parts.rounds = 1; parts.welcome = 'welcome_walk';
  return parts;
}
export const totalSeconds = (parts) => parts.reduce((a, p) => a + p.dur, 0);
export const equipmentFor = (parts) => [...new Set(parts.flatMap((p) => p.at.map((id) => info(id).equip)).filter(Boolean))];

// The spoken lines for one part. `end: true` counts back from the end, so extra recovery time moves them.
export function cuesFor(parts, i, names) {
  const p = parts[i], next = parts[i + 1], out = [];
  const people = () => p.at.flatMap((id, k) => [...(names.length > 1 ? [names[k]] : []), info(id).clip]).filter(Boolean);
  const count = () => { for (let n = 5; n >= 1; n--) out.push({ t: n, end: true, say: [`n${n}`] }); };
  if (p.type === 'ready') out.push({ t: 0, say: ['chime', parts.welcome, ...(p.at[0] === 'walk' ? [] : ['equip', ...people()])] });
  if (p.type === 'rest') {
    out.push({ t: 0, say: ['rest', 'chime', p.cue, ...people()] });
    if (p.dur >= 45) out.push({ t: 10, end: true, say: ['ten_ready'] });
  }
  if (p.type === 'warm' || p.type === 'work') {
    out.push({ t: 0, say: [p.type === 'warm' ? 'begin_warm' : 'begin'] });
    out.push({ t: 10, end: true, say: [next?.cue === 'swap' ? 'ten_swap' : 'ten_last'] });
    count();
  }
  if (p.type === 'walk') {
    out.push({ t: 0, say: ['walk_begin'] });
    if (p.dur >= 240) out.push({ t: p.dur / 2, say: ['chime', 'half'] });
    if (p.dur >= 120) out.push({ t: 60, end: true, say: ['chime', 'minute'] });
    count();
  }
  if (p.type === 'cool') out.push({ t: 0, say: ['rest', 'chime', 'cool'] });
  if (p.type === 'done') out.push({ t: 0, say: ['chime', p.cue] });
  return out;
}
