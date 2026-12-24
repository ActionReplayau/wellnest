// Badges on screen: collecting what they're based on, showing them, and saying congratulations
import { esc, sheet, today, iso, fmtDay } from './util.js';
import { state, amParent, ageOf, rows } from './store.js';
import { milestones, newlyEarned } from './milestones.js';

const none = () => [];
// Only for me and my children under 16, so nobody's private history is guessed at.
// Reviews are only ever mine, and the family's menus belong to the parents who plan them.
export const badgesFor = (m) => m.id === state.me.id || (amParent() && (ageOf(m) ?? 99) < 16);
export async function badgeData(m) {
  const me = m.id === state.me.id;
  const [sessions, reviews, meals] = await Promise.all([
    state.me.workouts_on || !me ? rows('workout_sessions', (q) => q.eq('member_id', m.id).order('day')) : null,
    me && state.me.routine_on ? rows('wellbeing_reviews', (q) => q.eq('member_id', m.id)).catch(none) : null,
    me && state.me.meals_on && amParent() ? rows('meal_items', (q) => q.order('created_at')).catch(none) : null,
  ]);
  return { sessions, reviews, meals: meals && meals.map((x) => ({ ...x, day: iso(new Date(x.created_at)) })) };
}
export const badgesOf = async (m) => milestones(await badgeData(m), today());

export const medal = (b, day) => `<div class="medal"><div class="disc" aria-hidden="true">${b.art}</div><b>${b.name}</b><span>${day ? fmtDay(b.day, { day: 'numeric', month: 'short', year: 'numeric' }) : b.what}</span></div>`;

// Congratulations for any badge that the new things brought. Never gets in the way of saving.
export async function celebrate(m, isNew) {
  if (!badgesFor(m)) return;
  const fresh = await badgeData(m).then((d) => newlyEarned(d, isNew, today())).catch(none);
  if (!fresh.length) return;
  await new Promise((done) => {
    sheet(`<div class="cheer"><div class="confetti" aria-hidden="true">${'<i></i>'.repeat(14)}</div>
      <div class="h1">Congratulations, ${esc(m.display_name)}!</div><p class="lead mt4">${fresh.length > 1 ? `You've earned ${fresh.length} badges.` : 'You\'ve earned a badge.'}</p>
      <div class="medals mt16">${fresh.map((b) => medal(b)).join('')}</div>
      <button class="btn mt20" data-close>Thanks!</button></div>`, { onClose: done });
  });
}
