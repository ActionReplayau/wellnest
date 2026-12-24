// Wellbeing reviews: the questions, and when the next one is due. No screen code here.
import { addDays, daysBetween } from './util.js';

// Every rating runs from 1 to 5 and 5 is always the most comfortable, so answers can be compared over time.
export const QUESTIONS = [
  ['energy', 'How has your energy been?', 'Very low', 'Very good'],
  ['sleep', 'How well have you been sleeping?', 'Very poorly', 'Very well'],
  ['mood', 'How is your overall mood?', 'Very low', 'Very good'],
  ['move', 'How comfortably can you move?', 'Not comfortably', 'Very comfortably'],
  ['back', 'How is your back feeling?', 'A lot of pain', 'No pain'],
  ['comfort', 'How is your body feeling overall?', 'Very sore', 'Comfortable'],
  ['daily', 'How easy are everyday activities?', 'Very hard', 'Easy'],
  ['walking', 'How is your walking endurance?', 'Very short walks', 'Long walks are fine'],
  ['recovery', 'How well do you recover after exercise?', 'Slowly', 'Quickly'],
  ['strength', 'How strong do you feel?', 'Not strong yet', 'Strong'],
  ['drive', 'How motivated are you to keep going?', 'Not at all', 'Very'],
  ['clothes', 'How comfortable does your clothing feel?', 'Uncomfortable', 'Comfortable'],
  ['meals', 'How well are the meals working at home?', 'Not well', 'Very well'],
];
export const EVERY = 28;
export const reviewName = (week) => (week === 0 ? 'Starting point' : `Week ${week}`);

// Reviews count from the workout start date when it is close to the first review, otherwise from the first review.
export function anchorDay(reviews, start) {
  const first = reviews.find((r) => r.week === 0);
  if (!first) return null;
  return start && Math.abs(daysBetween(first.day, start)) <= EVERY ? start : first.day;
}
export const dueDay = (anchor, week) => addDays(anchor, week * 7 - 1); // the last day of that week

// The review to do next: { week, day, due }. If some were missed, only the most recent is asked for.
export function nextReview(reviews, start, day) {
  const anchor = anchorDay(reviews, start);
  if (!anchor) return { week: 0, day, due: true };
  const last = Math.max(...reviews.map((r) => r.week));
  const reached = Math.floor((daysBetween(anchor, day) + 1) / EVERY) * 4;
  if (reached > last) return { week: reached, day: dueDay(anchor, reached), due: true };
  return { week: last + 4, day: dueDay(anchor, last + 4), due: false };
}

// Short names for the summaries
const SHORT = {
  energy: 'Energy', sleep: 'Sleep', mood: 'Mood', move: 'Moving comfortably', back: 'Back comfort', comfort: 'Body comfort', daily: 'Everyday activities',
  walking: 'Walking endurance', recovery: 'Recovery', strength: 'Strength', drive: 'Motivation', clothes: 'Clothing comfort', meals: 'Meals at home',
};
// What went up, stayed the same or went down between two reviews. Only questions answered both times count.
export function changes(now, then) {
  const out = { up: [], same: [], down: [], now, then };
  QUESTIONS.forEach(([k]) => {
    const a = now.ratings[k], b = then.ratings[k];
    if (a && b) out[a > b ? 'up' : a < b ? 'down' : 'same'].push({ k, name: SHORT[k], by: Math.abs(a - b), from: b, to: a });
  });
  out.up.sort((x, y) => y.by - x.by); out.down.sort((x, y) => y.by - x.by);
  return out;
}
// The one-page summary for a GP or physio: health questions only, the starting point plus the five latest reviews
const NOT_HEALTH = ['clothes', 'meals'];
export function clinicTable(reviews) {
  const all = inOrder(reviews), cols = all.length > 6 ? [all[0], ...all.slice(-5)] : all;
  const rows = QUESTIONS.filter(([k]) => !NOT_HEALTH.includes(k) && cols.some((r) => r.ratings[k])).map(([k, , lo, hi]) => ({ k, name: SHORT[k], lo, hi, scores: cols.map((r) => r.ratings[k] || null) }));
  const notes = cols.map((r) => ({ week: r.week, list: QUESTIONS.filter(([k]) => !NOT_HEALTH.includes(k) && r.notes?.[k]).map(([k]) => ({ name: SHORT[k], text: r.notes[k] })) })).filter((n) => n.list.length);
  return { cols, rows, notes };
}
const inOrder = (reviews) => [...reviews].sort((a, b) => a.week - b.week);
// The latest review against the one before it
export function sinceLast(reviews) { const r = inOrder(reviews); return r.length > 1 ? changes(r[r.length - 1], r[r.length - 2]) : null; }
// About every six months (24 weeks of four-weekly reviews), a longer look back
export const LONG = 24;
export function longLook(reviews) {
  const r = inOrder(reviews), mark = Math.floor((r[r.length - 1]?.week || 0) / LONG) * LONG;
  if (!mark) return null;
  const now = r.find((x) => x.week >= mark), then = r.filter((x) => x.week <= mark - LONG).pop();
  return then ? { ...changes(now, then), months: mark / 4 } : null;
}

// How an answer compares with the starting point, in plain words
export const compared = (now, before) => (now == null || before == null ? '' : now === before ? 'Same as the start' : `${Math.abs(now - before)} ${now > before ? 'higher' : 'lower'} than the start`);
