// Spells: one entry each time pain, lightheadedness or a slipped joint comes on.
// This file holds the choices and the sums. The screens are in screens/flares.js.
import { avg, round1, daysBetween } from './util.js';

export const KINDS = {
  pain: { label: 'Pain', many: 'Pain', tile: 't-rose', icon: 'zap' },
  dizzy: { label: 'Lightheaded', many: 'Lightheadedness', tile: 't-indigo', icon: 'pulse' },
  slip: { label: 'Joint slipped', many: 'Joints slipping out', tile: 't-amber', icon: 'body' },
};
const BODY_DOING = ['After activity', 'During activity', 'Standing a while', 'Sitting a while', 'Writing or typing', 'Lifting or carrying', 'Woke up with it', 'In bed', 'On my period', 'No clear reason'];
export const DOING = {
  pain: BODY_DOING,
  slip: ['Reaching', 'Twisting', 'Walking or stairs', 'During activity', 'Lifting or carrying', 'In bed', 'No clear reason'],
  dizzy: ['Just stood up', 'Standing a while', 'Walking', 'During exercise', 'After exercise', 'Hot day', 'Hot shower or bath', 'After eating', 'Hadn\'t eaten', 'Sitting', 'Lying down', 'On my period', 'No clear reason'],
};
export const FELT = {
  pain: ['Aching', 'Sharp', 'Burning', 'Throbbing', 'Stiff', 'Swollen', 'Pins and needles', 'Felt weak', 'Very tired'],
  slip: ['Went back by itself', 'Had to push it back', 'Sore afterwards', 'Swollen', 'Pins and needles', 'Felt weak'],
  dizzy: ['Heart racing', 'Vision went dark or blurry', 'Room spinning', 'Shaky', 'Sweaty', 'Feeling sick', 'Headache', 'Foggy head', 'Short of breath', 'Chest pain', 'Very tired'],
};
export const HELPED = {
  pain: ['Rest', 'Heat pack', 'Ice', 'Pain relief', 'Brace or tape', 'Gentle movement', 'Nothing helped'],
  slip: ['Rest', 'Ice', 'Heat pack', 'Pain relief', 'Brace or tape', 'Nothing helped'],
  dizzy: ['Lying down', 'Sitting down', 'Drink of water', 'Salty food', 'Food', 'Cooling down', 'Nothing helped'],
};
export const LASTED = ['Seconds', 'Minutes', 'About an hour', 'A few hours', 'All day', 'Still going'];
export const IMPACT = [['barely', 'Barely'], ['slowed', 'Slowed me down'], ['had_to_stop', 'Had to stop']];
export const FAINT = [['no', 'No'], ['nearly', 'Nearly'], ['yes', 'Yes, fainted']];

// Fainting, or going lightheaded with chest pain or during exercise, shouldn't wait for a routine visit
export const needsDoctorSoon = (r) => r.kind === 'dizzy'
  && (r.fainted === 'yes' || (r.felt || []).includes('Chest pain') || (r.doing || []).includes('During exercise'));

const PARTS_OF_DAY = [['overnight', 0, 6], ['in the morning', 6, 12], ['in the afternoon', 12, 18], ['in the evening', 18, 24]];
export const partOfDay = (time) => {
  const h = +String(time || '').slice(0, 2);
  return time ? PARTS_OF_DAY.find(([, a, b]) => h >= a && h < b)?.[0] : null;
};

// [['Left knee', 5], ...] with the most common first
export function tally(list, pick) {
  const n = new Map();
  for (const r of list) for (const v of new Set([].concat(pick(r) ?? []))) n.set(v, (n.get(v) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

// Everything the patterns screen and the doctor report say about one kind of spell
export function kindStats(all, kind) {
  const list = all.filter((r) => r.kind === kind);
  const sev = list.map((r) => r.severity).filter((v) => v != null);
  return {
    list, count: list.length, days: new Set(list.map((r) => r.day)).size,
    average: sev.length ? round1(avg(sev)) : null, worst: sev.length ? Math.max(...sev) : null,
    areas: tally(list, (r) => r.areas), doing: tally(list, (r) => r.doing), felt: tally(list, (r) => r.felt),
    helped: tally(list, (r) => r.helped), lasted: tally(list, (r) => r.lasted), time: tally(list, (r) => partOfDay(r.at_time)),
    stopped: list.filter((r) => r.impact === 'had_to_stop').length,
    fainted: list.filter((r) => r.fainted === 'yes'), nearly: list.filter((r) => r.fainted === 'nearly').length,
  };
}

export const newestFirst = (a, b) => (b.day + (b.at_time || '')).localeCompare(a.day + (a.at_time || '')) || String(b.created_at || '').localeCompare(String(a.created_at || ''));

// Are spells getting more or less common? Compares the two halves of the time shown.
export function direction(list, from, to) {
  const half = Math.floor((daysBetween(from, to) + 1) / 2);
  const early = list.filter((r) => daysBetween(from, r.day) < half).length;
  const late = list.filter((r) => daysBetween(r.day, to) < half).length;
  return { half, early, late };
}
