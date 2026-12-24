// Milestones: a small set of badges for turning up. Walks and gentler sessions count the same as circuits,
// rest is never held against anyone, and once earned a badge isn't taken away for having a quiet week.
import { addDays, daysBetween, parseDay } from './util.js';

const mondayOf = (d) => addDays(d, -((parseDay(d).getDay() + 6) % 7));
// The day the nth thing happened, and how many there have been
const nth = (days, need) => ({ need, have: Math.min(days.length, need), day: days[need - 1] || null });
const sessions = (need) => (s) => nth(s.map((x) => x.day), need);
const activeWeeks = (need) => (s) => { const seen = new Set(); return nth(s.map((x) => x.day).filter((d) => { const w = mondayOf(d); return !seen.has(w) && seen.add(w); }), need); };
// Active days inside one week: the first week to get there wins, otherwise show how this week is going
const daysInWeek = (need) => (s, today) => {
  const weeks = new Map();
  for (const d of new Set(s.map((x) => x.day))) {
    const w = mondayOf(d); weeks.set(w, [...(weeks.get(w) || []), d]);
    if (weeks.get(w).length === need) return { need, have: need, day: d };
  }
  return { need, have: (weeks.get(mondayOf(today)) || []).length, day: null };
};

// Coming back after two quiet weeks or more. Never shown as something to aim for.
const comeback = (s) => { const d = s.map((x) => x.day), i = d.findIndex((x, n) => n && daysBetween(d[n - 1], x) >= 14); return { need: 1, have: i > 0 ? 1 : 0, day: i > 0 ? d[i] : null, quiet: true }; };
// Any circuit and any walk inside one week
const mix = (s, today) => {
  const weeks = new Map();
  for (const x of s) { const w = mondayOf(x.day), k = weeks.get(w) || new Set(); weeks.set(w, k.add(x.kind)); if (k.size > 1) return { need: 2, have: 2, day: x.day }; }
  return { need: 2, have: weeks.get(mondayOf(today))?.size || 0, day: null };
};
const walked = (need) => (s) => { let t = 0; for (const x of s) { t += +x.walk_minutes || 0; if (t >= need) return { need, have: need, day: x.day }; } return { need, have: Math.floor(t), day: null }; };
// Weeks with five or more meals on the menu. A meal cooked three times counts three times; familiar options go with their meal.
const menuWeeks = (need) => (items) => {
  const count = new Map(), full = [];
  for (const x of items.filter((y) => !y.alt_of)) { const was = count.get(x.week_start) || 0, now = was + x.times; count.set(x.week_start, now); if (was < 5 && now >= 5) full.push(x.day); }
  return nth(full, need);
};

// [id, picture, name, what it's for, where it comes from, test]
const LIST = [
  ['first', '🌱', 'First session', 'You got started', 'sessions', sessions(1)],
  ['three', '⭐', 'Three-day week', 'Active on three days in one week', 'sessions', daysInWeek(3)],
  ['full', '🏅', 'Full week', 'Active on five days in one week', 'sessions', daysInWeek(5)],
  ['mix', '🎨', 'Good mix', 'A circuit and a walk in one week', 'sessions', mix],
  ['back', '👋', 'Back at it', 'Started again after a break', 'sessions', comeback],
  ['w100', '👟', '100 minutes walked', 'One hundred minutes of walking', 'sessions', walked(100)],
  ['w500', '🥾', '500 minutes walked', 'Five hundred minutes of walking', 'sessions', walked(500)],
  ['ten', '🎯', '10 sessions', 'Ten sessions done', 'sessions', sessions(10)],
  ['s25', '🚀', '25 sessions', 'Twenty-five sessions done', 'sessions', sessions(25)],
  ['s50', '💎', '50 sessions', 'Fifty sessions done', 'sessions', sessions(50)],
  ['s100', '🏆', '100 sessions', 'One hundred sessions done', 'sessions', sessions(100)],
  ['month', '🌿', 'Four active weeks', 'Moved in four different weeks', 'sessions', activeWeeks(4)],
  ['eight', '🌳', 'Eight active weeks', 'Moved in eight different weeks', 'sessions', activeWeeks(8)],
  ['r1', '💜', 'First check-in', 'Your first wellbeing review', 'reviews', sessions(1)],
  ['r4', '🌈', 'Four check-ins', 'Four wellbeing reviews done', 'reviews', sessions(4)],
  ['menu', '🍽️', 'Week planned', 'Five meals on one week\'s menu', 'meals', menuWeeks(1)],
  ['menu4', '🧺', 'Four weeks planned', 'Four weeks of family menus', 'meals', menuWeeks(4)],
];
// data: { sessions, reviews, meals }, each a list of things with a day. Leave one out and its badges are left out too.
export function milestones(data, today) {
  const ready = Object.fromEntries(Object.entries(data).filter(([, l]) => l).map(([k, l]) => [k, [...l].sort((a, b) => a.day.localeCompare(b.day))]));
  return LIST.filter(([, , , , from]) => ready[from]).map(([id, art, name, what, from, test]) => ({ id, art, name, what, ...test(ready[from], today) }));
}
export const earned = (all) => all.filter((m) => m.day);
export const toCome = (all) => all.filter((m) => !m.day && !m.quiet);
// The closest one still to come
export const nextUp = (all) => toCome(all).sort((a, b) => b.have / b.need - a.have / a.need)[0] || null;
// Badges brought by the things that isNew picks out
export function newlyEarned(data, isNew, today) {
  const old = Object.fromEntries(Object.entries(data).map(([k, l]) => [k, l && l.filter((x) => !isNew(x))]));
  const before = new Set(earned(milestones(old, today)).map((m) => m.id));
  return earned(milestones(data, today)).filter((m) => !before.has(m.id));
}
