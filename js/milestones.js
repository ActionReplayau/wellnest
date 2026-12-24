// Milestones: a small set of badges for turning up. Walks and gentler sessions count the same as circuits,
// rest is never held against anyone, and once earned a badge isn't taken away for having a quiet week.
import { addDays, parseDay } from './util.js';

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

const LIST = [
  ['first', '🌱', 'First session', 'You got started', sessions(1)],
  ['three', '⭐', 'Three-day week', 'Active on three days in one week', daysInWeek(3)],
  ['full', '🏅', 'Full week', 'Active on five days in one week', daysInWeek(5)],
  ['ten', '🎯', '10 sessions', 'Ten sessions done', sessions(10)],
  ['month', '🌿', 'Four active weeks', 'Moved in four different weeks', activeWeeks(4)],
  ['s25', '🚀', '25 sessions', 'Twenty-five sessions done', sessions(25)],
  ['eight', '🌳', 'Eight active weeks', 'Moved in eight different weeks', activeWeeks(8)],
  ['s50', '💎', '50 sessions', 'Fifty sessions done', sessions(50)],
  ['s100', '🏆', '100 sessions', 'One hundred sessions done', sessions(100)],
];
export function milestones(list, today) {
  const s = [...list].sort((a, b) => a.day.localeCompare(b.day));
  return LIST.map(([id, art, name, what, test]) => ({ id, art, name, what, ...test(s, today) }));
}
export const earned = (all) => all.filter((m) => m.day);
// The closest one still to come
export const nextUp = (all) => all.filter((m) => !m.day).sort((a, b) => b.have / b.need - a.have / a.need)[0] || null;
// Badges that this one session brought
export function newlyEarned(list, groupId, today) {
  const before = new Set(earned(milestones(list.filter((x) => x.group_id !== groupId), today)).map((m) => m.id));
  return earned(milestones(list, today)).filter((m) => !before.has(m.id));
}
