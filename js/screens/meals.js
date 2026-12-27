// Meals: the week's menu, the recipe catalogue, familiar alternatives and the shopping list
import { route, frame, go } from '../app.js';
import { esc, icon, toast, on, sheet, confirmBox, today, addDays, parseDay, fmtDay, dayName, loadingHtml } from '../util.js';
import { sb, state, amParent, rows, insert, update, remove, errText } from '../store.js';
import { celebrate } from '../badges.js';
import { RECIPES, INGREDIENTS, CATEGORIES, SLOTS, amount, toBuy, packs, wants, ingredientOf, shoppingTotals, tickState, daysOf, withDays } from '../recipes.js';

const redo = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
const mondayOf = (d) => addDays(d, -((parseDay(d).getDay() + 6) % 7));
let week = null, slot = 'dinner', find = '', swapping = null;
const wk = () => (week ||= mondayOf(today()));
export const household = () => state.family?.household || Math.max(1, state.members.length);
const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;
const often = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

// Open the menu, recipes or shopping list on a chosen week
export function showWeek(w, s) { week = w; swapping = null; if (s) slot = s; }

// ---------- loading ----------
let D = { items: [], own: [], favs: new Set() };
async function load() {
  const w = wk();
  const [items, own, favs] = await Promise.all([
    rows('meal_items', (q) => q.eq('week_start', w).order('created_at')), rows('family_recipes', (q) => q.order('created_at')), rows('meal_favourites'),
  ]);
  D = { items, own: own.map((r) => ({ ...r.data, id: `own:${r.id}`, row: r.id })), favs: new Set(favs.map((f) => f.recipe_id)) };
}
const recipeOf = (id) => D.own.find((r) => r.id === id) || RECIPES.find((r) => r.id === id);
const catalogue = () => { const replaced = new Set(D.own.map((r) => r.base).filter(Boolean)); return [...D.own, ...RECIPES.filter((r) => !replaced.has(r.id))]; };
const mains = (s) => D.items.filter((i) => !i.alt_of && (recipeOf(i.recipe_id)?.slot || 'dinner') === s);
const alts = (id) => D.items.filter((i) => i.alt_of === id);
const art = (r, big = '') => { const one = [...new Intl.Segmenter().segment(r?.art || '🍽️')].length === 1; return `<div class="art ${r?.slot || 'dinner'} ${one ? 'one' : ''} ${big}" aria-hidden="true">${esc(r?.art || '🍽️')}</div>`; };
const step = (act, v, attr = '') => `<div class="stepper"><button data-s="${act}" data-d="-1" ${attr} aria-label="Less">−</button><b>${v}</b><button data-s="${act}" data-d="1" ${attr} aria-label="More">+</button></div>`;
const dayAt = (n, w = wk()) => dayName(addDays(w, n));
const tog = (v, act, label, attr = '') => `<button class="toggle ${v ? 'on' : ''}" data-t="${act}" ${attr} aria-pressed="${!!v}" aria-label="${esc(label)}"></button>`;
const sideOf = (id) => recipeOf(id)?.ing.find((x) => x.side);
async function attempt(fn, msg) { try { await fn(); if (msg) toast(msg); return true; } catch (e) { toast(e.message); return false; } }

function head(which, count) {
  const w = wk(), now = mondayOf(today()), label = w === now ? 'This week' : w === addDays(now, 7) ? 'Next week' : w === addDays(now, -7) ? 'Last week' : 'Week of';
  return `<div class="on-hero"><div class="h1">Meals</div>
    <div class="wknav"><button class="round-btn" data-act="wk" data-d="-7" aria-label="Week before">${icon('left')}</button><b>${label}<small>${fmtDay(w)} to ${fmtDay(addDays(w, 6))}</small></b><button class="round-btn" data-act="wk" data-d="7" aria-label="Week after">${icon('right')}</button></div></div>
    <div class="seg mt16">${[['meals', 'Menu'], ['shopping', 'Shopping'], ['recipes', 'Recipes']].map(([r, l]) => `<button class="${which === r ? 'on' : ''}" data-act="tab" data-r="${r}">${l}${r === 'shopping' && count ? ` (${count})` : ''}</button>`).join('')}</div>`;
}
const nav = { wk: (b) => { week = addDays(wk(), +b.dataset.d); redo(); }, tab: (b) => { swapping = null; go(b.dataset.r); } };
const shell = (which, body, count) => frame({ heroH: 250, tabs: 'meals', body: head(which, count) + body });

// What has been planned and bought for a week, for the Monday checklist
export async function weekSummary(w) {
  const [items, own, marks, extras] = await Promise.all([
    rows('meal_items', (q) => q.eq('week_start', w)), rows('family_recipes'), rows('shopping_marks', (q) => q.eq('week_start', w)), rows('shopping_extras', (q) => q.eq('week_start', w)),
  ]);
  const find = (id) => { const r = own.find((x) => `own:${x.id}` === id); return r ? r.data : RECIPES.find((x) => x.id === id); };
  const slotOf = (i) => find(i.recipe_id)?.slot || 'dinner';
  const n = (s) => items.filter((i) => !i.alt_of && slotOf(i) === s).length;
  const needed = [...shoppingTotals(items, find).values()].map((t) => {
    const m = marks.find((x) => x.key === t.key);
    return { off: m?.hidden || m?.have, got: m?.ticked_q != null && (t.ing.unit === 'taste' || ['done', 'less'].includes(tickState(t.q, +m.ticked_q))) };
  }).filter((x) => !x.off).concat(extras.filter((x) => !x.cleared || !x.ticked).map((x) => ({ got: x.ticked })));
  return { breakfast: n('breakfast'), lunch: n('lunch'), dinner: n('dinner'), familiar: items.filter((i) => i.alt_of || slotOf(i) === 'familiar').length, total: needed.length, left: needed.filter((x) => !x.got).length };
}

// Today's meals, for the Today screen. Only meals that have been given a day.
let served = [];
export async function mealsToday() {
  if (!state.me.meals_on) return '';
  const w = mondayOf(today()), n = (parseDay(today()).getDay() + 6) % 7;
  const items = await rows('meal_items', (q) => q.eq('week_start', w).order('created_at'));
  const on = items.filter((i) => !i.alt_of && daysOf(i).includes(n)); if (!on.length) return '';
  const own = await rows('family_recipes');
  const find = (id) => { const r = own.find((x) => `own:${x.id}` === id); return r ? { ...r.data, id, row: r.id } : RECIPES.find((x) => x.id === id); };
  served = on.flatMap((i) => [i, ...items.filter((a) => a.alt_of === i.id)]).map((item) => ({ item, r: find(item.recipe_id), of: find(items.find((m) => m.id === item.alt_of)?.recipe_id) })).filter((x) => x.r);
  const at = (x) => SLOTS.findIndex(([s]) => s === (x.of || x.r).slot);
  served.sort((a, b) => at(a) - at(b));
  return served.length ? `<div class="card mt16"><div class="row between"><div class="h2">Today's meals</div><button class="linkbtn" data-act="menu">Full menu</button></div>
    ${served.map(({ item, r, of }) => `<button class="meal ${of ? 'alt' : ''}" data-act="meal" data-id="${item.id}">${art(r)}<div class="grow"><b>${esc(r.name)}</b><span class="sub">${of ? 'Familiar option' : SLOTS.find(([s]) => s === r.slot)?.[1] || 'Dinner'} · ${people(item.servings)}</span></div><span class="chev muted">${icon('right')}</span></button>`).join('')}</div>` : '';
}
export const openMeal = (id) => { const x = served.find((y) => y.item.id === id); if (x) recipeSheet(x.r, x.item); };
export const openMenu = () => { showWeek(mondayOf(today())); go('meals'); };

// =====================================================================
// This week's menu
// =====================================================================
route('meals', async (el, _a, alive) => {
  if (!D.items.length) el.innerHTML = shell('meals', loadingHtml);
  await load(); if (!alive()) return;
  const edit = amParent();
  const row = (i, alt) => { const r = recipeOf(i.recipe_id); return `<button class="meal ${alt ? 'alt' : ''}" data-act="item" data-id="${i.id}">${art(r)}<div class="grow"><b>${esc(r?.name || 'This recipe was deleted')}</b><span class="sub">${r?.id === 'l-leftovers' ? 'Nothing to buy' : people(i.servings)}${i.times > 1 && daysOf(i).length !== i.times ? `, ${often(i.times)}` : ''}${i.side_from ? ', same side' : ''}${daysOf(i).length && !alt ? ` · ${daysOf(i).length === 7 ? 'every day' : daysOf(i).map((n) => dayAt(n)).join(', ')}` : ''}</span></div><span class="chev muted">${icon('right')}</span></button>`; };
  const dated = D.items.filter((i) => !i.alt_of && daysOf(i).length && recipeOf(i.recipe_id)), nowDay = wk() === mondayOf(today()) ? (parseDay(today()).getDay() + 6) % 7 : -1;
  const byDay = () => `<div class="card daylist mt16"><div class="h2">Day by day</div>${[0, 1, 2, 3, 4, 5, 6].map((n) => { const list = SLOTS.flatMap(([s]) => mains(s)).filter((i) => dated.includes(i) && daysOf(i).includes(n)); return `<div class="dayrow ${n === nowDay ? 'now' : ''}"><span class="dayname">${dayAt(n)}${n === nowDay ? '<small>Today</small>' : ''}</span><div class="grow">${list.length ? list.map((i) => { const r = recipeOf(i.recipe_id); return `<button data-act="how" data-id="${i.id}"><span aria-hidden="true">${esc(r.art || '🍽️')}</span>${esc(r.name)}</button>`; }).join('') : '<span class="muted">Nothing set</span>'}</div></div>`; }).join('')}</div>`;
  const last = edit && !D.items.length ? await rows('meal_items', (q) => q.eq('week_start', addDays(wk(), -7))).catch(() => []) : [];
  if (!alive()) return;
  el.innerHTML = shell('meals', `
    ${!D.items.length ? `<div class="card mt16 center"><div style="font-size:44px">🍽️</div><div class="h2 mt8">What would you like this week?</div><p class="lead mt4">${edit ? 'Pick meals in any order. You can give them a day afterwards, or not.' : 'No meals have been picked yet.'}</p>
      ${last.length ? '<button class="btn mt16" data-act="lastweek">Repeat last week</button>' : ''}${edit ? '<button class="btn ghost mt12" data-act="menus">Use a saved menu</button>' : ''}</div>` : ''}
    ${dated.length ? byDay() : D.items.length && edit ? '<p class="pill-note mt16">Want to see your week day by day? Tap a meal below and choose its day.</p>' : ''}
    ${SLOTS.filter(([s]) => s !== 'familiar' || mains(s).length || edit).map(([s, l]) => { const list = mains(s); return !list.length && !edit ? '' : `<div class="section-label">${s === 'familiar' ? 'Familiar meals on their own' : l}</div><div class="card">
      ${list.map((i) => `<div class="mealgroup">${row(i)}${alts(i.id).map((a) => row(a, true)).join('')}${edit && ['lunch', 'dinner'].includes(s) && recipeOf(i.recipe_id)?.ing.length && i.servings > 1 ? `<button class="mini" data-act="alt" data-id="${i.id}">+ Someone needs a familiar option</button>` : ''}</div>`).join('')}
      ${edit ? `<button class="addslot" data-act="pick" data-s="${s}">${icon('plus')} Add ${s === 'snack' ? 'a snack' : s === 'familiar' ? 'a familiar meal' : `a ${s}`}</button>` : ''}</div>`; }).join('')}
    ${D.items.length ? `<button class="btn mt16" data-act="tab" data-r="shopping">See the shopping list</button>${edit ? '<div class="row gap8 mt12"><button class="btn ghost" data-act="savemenu">Save this menu</button><button class="btn ghost" data-act="menus">Saved menus</button></div>' : ''}` : ''}
    ${edit ? `<div class="card"><div class="pickrow"><span>People we usually cook for</span>${step('house', household())}</div></div>` : ''}`);
  on(el, {
    ...nav,
    pick: (b) => { slot = b.dataset.s; go('recipes'); },
    item: (b) => itemSheet(D.items.find((i) => i.id === b.dataset.id)),
    how: (b) => { const i = D.items.find((x) => x.id === b.dataset.id); recipeSheet(recipeOf(i.recipe_id), i); },
    alt: (b) => altSheet(D.items.find((i) => i.id === b.dataset.id)),
    savemenu: () => saveMenu(), menus: () => menuSheet(),
    lastweek: async () => { if (await attempt(() => copyIn(pack(last)), 'Last week\'s menu added')) redo(); },
  });
  el.querySelectorAll('[data-s="house"]').forEach((b) => b.addEventListener('click', async () => {
    const n = Math.min(30, Math.max(1, household() + +b.dataset.d));
    if (await attempt(async () => { const { error } = await sb.from('families').update({ household: n }).eq('id', state.family.id); if (error) throw new Error(errText(error)); state.family.household = n; })) redo();
  }));
});

// One meal on the menu: who it's for, how often, and what to buy for it
function itemSheet(item) {
  const r = recipeOf(item.recipe_id), edit = amParent(), main = D.items.find((i) => i.id === item.alt_of);
  if (!r) { if (edit) confirmBox('Take this off the menu?', 'Its recipe has been deleted.', 'Take it off').then(async (y) => { if (y && await attempt(() => remove('meal_items', item.id))) redo(); }); return; }
  if (!edit) return recipeSheet(r, item);
  const v = { servings: item.servings, times: item.times, pick: { ...item.pick }, side: !!item.side_from, days: [...daysOf(item)] };
  const mainSide = main && sideOf(main.recipe_id), canShare = mainSide && r.ing.some((x) => x.side);
  const sh = sheet('<div class="body"></div>'), box = sh.el.querySelector('.body');
  const paint = () => {
    box.innerHTML = `<div class="h2">${esc(r.name)}</div>
      ${main ? '' : `<div class="section-label" id="dl">Which day? Optional</div><div class="daypick" role="group" aria-labelledby="dl">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<button data-day="${n}" class="${v.days.includes(n) ? 'on' : ''}" aria-pressed="${v.days.includes(n)}">${dayAt(n, item.week_start)}</button>`).join('')}</div>`}
      ${r.ing.length ? `<div class="pickrow"><span>For how many people?</span>${step('servings', v.servings)}</div>
      ${main ? '' : `<div class="pickrow"><span>How many times this week?</span>${step('times', v.times)}</div>`}
      ${canShare ? `<div class="pickrow"><span>Share the ${ingredientOf(mainSide).name.toLowerCase()} from ${esc(recipeOf(main.recipe_id).name)}</span>${tog(v.side, 'side', 'Share the side')}</div>` : ''}
      <div class="section-label">Put on the shopping list</div>
      ${r.ing.map((x) => { const g = ingredientOf(x), shared = v.side && canShare && x.side; return `<div class="pickrow"><span>${esc(g.name)}<br><span class="muted small">${shared ? 'Shared, so not counted twice' : `${amount(x.q * v.servings * v.times, g.unit)}${x.opt ? ', optional' : ''}`}</span></span>${shared ? '' : tog(wants(v, x), 'pick', g.name, `data-k="${esc(x.k)}"`)}</div>`; }).join('')}` : '<p class="lead mt8">Leftovers don\'t add anything to the shopping list.</p>'}
      ${r.ing.length || !main ? '<button class="btn mt16" data-b="save">Save</button>' : ''}
      <button class="btn ghost mt12" data-b="how">See the recipe</button>
      <div class="row gap8 mt12"><button class="btn ghost" data-b="swap">Swap</button><button class="btn ghost" data-b="off">Take off</button></div>`;
  };
  paint();
  sh.el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.s) { const k = b.dataset.s, max = k === 'times' ? 21 : 60; v[k] = Math.min(max, Math.max(1, v[k] + +b.dataset.d)); if (k === 'times') v.days.length = Math.min(v.days.length, v.times); paint(); }
    if (b.dataset.day) { const n = +b.dataset.day, auto = v.times === Math.max(1, v.days.length); v.days = v.days.includes(n) ? v.days.filter((x) => x !== n) : [...v.days, n]; v.times = auto ? Math.max(1, v.days.length) : Math.max(v.times, v.days.length); paint(); } // one cook for each day
    if (b.dataset.t === 'side') { v.side = !v.side; paint(); }
    if (b.dataset.t === 'pick') { const x = r.ing.find((i) => i.k === b.dataset.k); v.pick[x.k] = !wants(v, x); paint(); }
    if (b.dataset.b === 'how') { sh.close(); recipeSheet(r, item); }
    if (b.dataset.b === 'swap') { sh.close(); swapping = item; slot = r.slot; go('recipes'); }
    if (b.dataset.b === 'save') {
      b.disabled = true;
      const ok = await attempt(async () => {
        await update('meal_items', item.id, { servings: v.servings, times: v.times, pick: withDays(v.pick, v.days), side_from: v.side && main ? main.id : null });
        if (v.times !== item.times) await Promise.all(alts(item.id).map((a) => update('meal_items', a.id, { times: v.times })));
      });
      if (ok) { sh.close(); redo(); } else b.disabled = false;
    }
    if (b.dataset.b === 'off') {
      const kids = alts(item.id); sh.close();
      if (kids.length && !(await confirmBox('Take this off the menu?', 'The familiar option that goes with it comes off too.', 'Take it off'))) return;
      if (await attempt(async () => { await remove('meal_items', item.id); if (main) await update('meal_items', main.id, { servings: Math.min(60, main.servings + item.servings) }); }, 'Taken off the menu')) redo();
    }
  });
}

// "Five have the roast, two have nuggets"
function altSheet(main) {
  const r = recipeOf(main.recipe_id), side = r.ing.find((x) => x.side && wants(main, x));
  const list = catalogue().filter((x) => x.slot === 'familiar');
  const v = { id: null, n: Math.min(2, main.servings - 1), share: true };
  const sh = sheet('<div class="body"></div>'), box = sh.el.querySelector('.body');
  const paint = () => {
    const alt = recipeOf(v.id), both = side && alt?.ing.some((x) => x.side);
    box.innerHTML = `<div class="h2">A familiar option</div><p class="lead mt4">Instead of ${esc(r.name)}${r.family ? `. Idea: ${esc(r.family)}` : '.'}</p>
      <div class="pickrow mt8"><span>How many people need it?</span>${step('n', v.n)}</div>
      <div class="scrolly">${list.map((x) => `<button class="whorow ${v.id === x.id ? 'on' : ''}" data-id="${esc(x.id)}">${art(x)}<div class="grow"><b>${esc(x.name)}</b></div><div class="tickbox">${icon('check')}</div></button>`).join('')}</div>
      ${both ? `<div class="pickrow"><span>Same ${ingredientOf(side).name.toLowerCase()} for everyone<br><span class="muted small">So you don't buy two sides</span></span>${tog(v.share, 'share', 'Same side for everyone')}</div>` : ''}
      <p class="pill-note">${esc(r.name)}: ${people(main.servings - v.n)}.${alt ? ` ${esc(alt.name)}: ${people(v.n)}.` : ''}</p>
      <button class="btn mt16" data-b="save" ${v.id ? '' : 'disabled'}>Add it</button>`;
  };
  paint();
  sh.el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.s) { v.n = Math.min(main.servings - 1, Math.max(1, v.n + +b.dataset.d)); paint(); }
    if (b.dataset.id) { v.id = b.dataset.id; const y = sh.el.scrollTop; paint(); sh.el.scrollTop = y; }
    if (b.dataset.t) { v.share = !v.share; paint(); }
    if (b.dataset.b) {
      b.disabled = true;
      const both = side && recipeOf(v.id).ing.some((x) => x.side);
      const ok = await attempt(async () => {
        await insert('meal_items', { week_start: main.week_start, recipe_id: v.id, servings: v.n, times: main.times, alt_of: main.id, side_from: both && v.share ? main.id : null });
        await update('meal_items', main.id, { servings: main.servings - v.n });
      });
      if (ok) { sh.close(); redo(); } else b.disabled = false;
    }
  });
}

// ---------- saved menus, and copying a week ----------
const pack = (items) => { const at = (id) => { const n = items.findIndex((i) => i.id === id); return n < 0 ? null : n; }; return items.map((i) => ({ recipe_id: i.recipe_id, servings: i.servings, times: i.times, pick: i.pick, alt: at(i.alt_of), side: at(i.side_from) })); };
async function copyIn(list) {
  const ids = list.map(() => crypto.randomUUID()), t = Date.now();
  const made = list.map((x, n) => ({ id: ids[n], week_start: wk(), recipe_id: x.recipe_id, servings: x.servings, times: x.times, pick: x.pick || {}, alt_of: x.alt == null ? null : ids[x.alt], side_from: x.side == null ? null : ids[x.side], created_at: new Date(t + n).toISOString() }));
  const { error } = await sb.from('meal_items').insert(made); // one request, so it's all or nothing
  if (error) throw new Error(errText(error));
  await celebrate(state.me, (x) => ids.includes(x.id));
}
function saveMenu() {
  const sh = sheet(`<div class="h2">Save this menu</div><p class="lead mt4">Use it again any week with one tap.</p><label class="field"><span>Name</span><input class="input" id="n" maxlength="60" placeholder="e.g. Easy winter week"></label><button class="btn mt16" id="ok">Save</button>`);
  sh.el.querySelector('#ok').addEventListener('click', async () => { const name = sh.el.querySelector('#n').value.trim(); if (!name) return toast('Give it a name first'); if (await attempt(() => insert('saved_menus', { name, items: pack(D.items) }), 'Menu saved')) sh.close(); });
}
async function menuSheet() {
  let list; try { list = await rows('saved_menus', (q) => q.order('created_at')); } catch (e) { return toast(e.message); }
  const sh = sheet(`<div class="h2">Saved menus</div>${list.length ? list.map((m) => `<div class="medrow"><div class="grow"><b>${esc(m.name)}</b><span>${m.items.length} meals</span></div><button class="takebtn" data-use="${m.id}">Add</button><button class="xbtn" data-del="${m.id}" aria-label="Delete ${esc(m.name)}">${icon('trash')}</button></div>`).join('') : '<p class="lead mt8">None yet. Pick some meals, then tap Save this menu.</p>'}<button class="btn ghost mt16" data-close>Close</button>`);
  sh.el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.use) { b.disabled = true; if (await attempt(() => copyIn(list.find((m) => m.id === b.dataset.use).items), 'Added to your menu')) { sh.close(); redo(); } else b.disabled = false; }
    if (b.dataset.del) { sh.close(); if (await confirmBox('Delete this saved menu?', 'Weeks you\'ve already planned with it stay as they are.', 'Delete', true)) await attempt(() => remove('saved_menus', b.dataset.del), 'Deleted'); }
  });
}

// =====================================================================
// Recipes
// =====================================================================
route('recipes', async (el, _a, alive) => {
  if (!RECIPES.length || !D.items.length) el.innerHTML = shell('recipes', loadingHtml);
  await load(); if (!alive()) return;
  const edit = amParent();
  const listHtml = () => {
    const words = find.trim().toLowerCase();
    const list = catalogue().filter((r) => (words ? `${r.name} ${r.ing.map((x) => ingredientOf(x).name).join(' ')}`.toLowerCase().includes(words) : slot === 'fav' ? D.favs.has(r.id) : slot === 'own' ? r.row : r.slot === slot));
    return list.length ? `<div class="card">${list.map((r) => { const used = D.items.some((i) => i.recipe_id === r.id); return `<div class="row" style="gap:4px;border-bottom:1px solid var(--card-border)"><button class="meal grow" data-act="see" data-id="${esc(r.id)}">${art(r)}<div class="grow"><b>${esc(r.name)}</b><span class="sub">${r.mins > 1 ? `${r.mins} minutes` : 'No cooking'}${used ? ' · on the menu' : ''}</span></div></button>
      ${edit ? `<button class="heart ${D.favs.has(r.id) ? 'on' : ''}" data-act="fav" data-id="${esc(r.id)}" aria-pressed="${D.favs.has(r.id)}" aria-label="Favourite ${esc(r.name)}">${D.favs.has(r.id) ? '♥' : '♡'}</button><button class="plus" data-act="add" data-id="${esc(r.id)}" aria-label="${swapping ? 'Swap to' : 'Add'} ${esc(r.name)}">${icon(swapping ? 'flip' : 'plus')}</button>` : ''}</div>`; }).join('')}</div>`
      : `<div class="card empty">${words ? 'No recipes match that.' : slot === 'fav' ? 'Tap the heart on a recipe to keep it here.' : 'Nothing here yet.'}</div>`;
  };
  el.innerHTML = shell('recipes', `
    ${swapping ? `<div class="pill-note mt16">Choose a swap for <b>${esc(recipeOf(swapping.recipe_id)?.name || 'this meal')}</b>. <button class="linkbtn" data-act="noswap">Cancel</button></div>` : ''}
    <input class="input mt16" id="find" type="search" placeholder="Search meals or ingredients" aria-label="Search recipes" value="${esc(find)}">
    <div class="hscroll">${[...SLOTS, ['fav', '♥ Favourites'], ['own', 'Our own']].map(([s, l]) => `<button class="chip ${slot === s ? 'sel' : ''}" data-act="slot" data-s="${s}">${l}</button>`).join('')}</div>
    <div id="list">${listHtml()}</div>
    ${edit ? `<a class="btn ghost mt16" href="#/recipe-edit/new">${icon('plus')} Add our own recipe</a>` : ''}`);
  const listEl = el.querySelector('#list');
  el.querySelector('#find').addEventListener('input', (e) => { find = e.target.value; listEl.innerHTML = listHtml(); });
  on(el, {
    ...nav,
    noswap: () => { swapping = null; redo(); },
    slot: (b) => { slot = b.dataset.s; find = ''; el.querySelector('#find').value = ''; el.querySelectorAll('.hscroll .chip').forEach((c) => c.classList.toggle('sel', c === b)); listEl.innerHTML = listHtml(); },
    see: (b) => recipeSheet(recipeOf(b.dataset.id)),
    fav: async (b) => {
      const id = b.dataset.id, had = D.favs.has(id); if (had) D.favs.delete(id); else D.favs.add(id); listEl.innerHTML = listHtml();
      const ok = await attempt(async () => { const q = sb.from('meal_favourites'); const { error } = had ? await q.delete().eq('recipe_id', id) : await q.insert({ recipe_id: id }); if (error && error.code !== '23505') throw new Error(errText(error)); });
      if (!ok) { if (had) D.favs.add(id); else D.favs.delete(id); listEl.innerHTML = listHtml(); }
    },
    add: async (b) => { b.disabled = true; await addMeal(recipeOf(b.dataset.id)); b.disabled = false; if (document.body.contains(listEl)) listEl.innerHTML = listHtml(); },
  });
});
async function addMeal(r, servings = household()) {
  if (swapping) {
    const it = swapping;
    if (await attempt(() => update('meal_items', it.id, { recipe_id: r.id, pick: withDays({}, daysOf(it)) }), `Swapped to ${r.name}`)) { swapping = null; go('meals'); }
    return;
  }
  let made;
  if (await attempt(async () => { made = await insert('meal_items', { week_start: wk(), recipe_id: r.id, servings }); D.items.push(made); }, `${r.name} added for ${people(servings)}`)) celebrate(state.me, (x) => x.id === made.id);
}
function recipeSheet(r, item) {
  let n = item?.servings || household();
  const edit = amParent(), sh = sheet('<div class="body"></div>'), box = sh.el.querySelector('.body');
  const paint = () => {
    box.innerHTML = `<div class="sheet-head"><div class="h2">${esc(r.name)}</div><button class="xbtn" data-close aria-label="Close">${icon('x')}</button></div>${art(r, 'big')}
      <div class="chips mt12">${r.mins > 1 ? `<span class="chip">About ${r.mins} minutes</span>` : ''}</div>
      ${r.ing.length ? `<div class="pickrow mt8"><span>Amounts for</span>${step('n', n)}</div>
      ${r.ing.map((x) => { const g = ingredientOf(x); return `<div class="pickrow"><span>${esc(g.name)}${x.opt ? ' <span class="muted small">optional</span>' : ''}</span><span class="muted">${amount(x.q * n, g.unit)}</span></div>`; }).join('')}<p class="muted small mt8">A shopping guide, not a limit on how much anyone eats.</p>` : ''}
      <div class="section-label">How to make it</div><ol style="padding-left:22px;line-height:1.55;font-size:16px">${r.how.map((h) => `<li style="margin-top:6px">${esc(h)}</li>`).join('')}</ol>
      ${r.family ? `<p class="pill-note mt16"><b>Family option:</b> ${esc(r.family)}</p>` : ''}
      ${edit && !item ? `<button class="btn mt16" data-b="add">${swapping ? 'Swap to this' : `Add for ${people(n)}`}</button>` : ''}
      ${edit ? `<button class="btn ghost mt12" data-b="edit">${r.row ? 'Change this recipe' : 'Make our own version'}</button>` : ''}`;
    box.querySelector('[data-close]').addEventListener('click', sh.close);
  };
  paint();
  sh.el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.s) { n = Math.min(60, Math.max(1, n + +b.dataset.d)); paint(); }
    if (b.dataset.b === 'add') { b.disabled = true; sh.close(); await addMeal(r, n); if (location.hash === '#/recipes') redo(); }
    if (b.dataset.b === 'edit') { sh.close(); go(`recipe-edit/${encodeURIComponent(r.id)}`); }
  });
}

// ---------- your own recipes ----------
const byName = (name) => { const n = name.trim().toLowerCase(); return Object.entries(INGREDIENTS).find(([, g]) => g.name.toLowerCase() === n || g.name.toLowerCase() === `${n}s`); };
route('recipe-edit', async (el, id, alive) => {
  if (!amParent()) return go('recipes');
  await load(); if (!alive()) return;
  const r = id === 'new' ? null : recipeOf(id);
  const ing = (r?.ing || []).map((x) => ({ name: ingredientOf(x).name, q: x.q, unit: ingredientOf(x).unit, opt: x.opt, side: x.side }));
  if (!ing.length) ing.push({ name: '', q: '', unit: 'g' });
  const line = (x, i) => `<div class="ingrow" data-i="${i}"><input class="input" data-f="name" list="ings" placeholder="Ingredient" aria-label="Ingredient" maxlength="60" value="${esc(x.name)}"><input class="input" data-f="q" inputmode="decimal" placeholder="Amount" aria-label="Amount" value="${x.unit === 'taste' ? '' : esc(x.q)}"><select class="input" data-f="unit" aria-label="Unit">${[['g', 'g'], ['ml', 'mL'], ['each', 'whole'], ['slice', 'slices'], ['can', 'cans'], ['pack', 'packs'], ['head', 'heads'], ['taste', 'to taste']].map(([u, l]) => `<option value="${u}" ${x.unit === u ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="xbtn" type="button" data-act="rm" data-i="${i}" aria-label="Remove">${icon('x')}</button></div>`;
  el.innerHTML = frame({ heroH: 200, body: `<div class="topbar on-hero"><a class="backbtn" href="#/recipes" aria-label="Back">${icon('left')}</a><div class="h2">${r?.row ? 'Change recipe' : r ? 'Our own version' : 'Our own recipe'}</div></div>
    <form id="f"><div class="card mt16"><label class="field" style="margin-top:0"><span>Name</span><input class="input" name="name" required maxlength="80" value="${esc(r?.name || '')}"></label>
      <label class="field"><span>Type of meal</span><select class="input" name="slot">${SLOTS.map(([s, l]) => `<option value="${s}" ${(r?.slot || (SLOTS.some((x) => x[0] === slot) ? slot : 'dinner')) === s ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field"><span>Minutes to make</span><input class="input" name="mins" inputmode="numeric" maxlength="3" value="${r?.mins || 30}"></label></div>
      <div class="section-label">Ingredients</div><div class="card"><label class="field" style="margin-top:0"><span>These amounts feed how many people?</span><input class="input" name="feeds" inputmode="numeric" maxlength="2" value="1"></label><div id="ing" class="mt8">${ing.map(line).join('')}</div><button class="addslot" type="button" data-act="more">${icon('plus')} Another ingredient</button></div>
      <div class="section-label">How to make it</div><div class="card"><textarea class="input" name="how" rows="6" maxlength="3000" aria-label="Steps, one on each line" placeholder="One step on each line">${esc((r?.how || []).join('\n'))}</textarea></div>
      <datalist id="ings">${Object.values(INGREDIENTS).map((g) => `<option value="${esc(g.name)}">`).join('')}</datalist>
      <div class="err mt12" id="err"></div><button class="btn mt8" type="submit">Save recipe</button>${r?.row ? '<button class="btn ghost mt12" type="button" data-act="del">Delete recipe</button>' : ''}</form>` });
  const f = el.querySelector('#f'), read = () => [...el.querySelectorAll('.ingrow')].map((d) => { const o = ing[+d.dataset.i]; return { ...o, name: d.querySelector('[data-f=name]').value, q: d.querySelector('[data-f=q]').value, unit: d.querySelector('[data-f=unit]').value }; });
  const redraw = (list) => { ing.splice(0, ing.length, ...list); el.querySelector('#ing').innerHTML = ing.map(line).join(''); };
  // choosing a known ingredient fills in the unit it's bought in, so amounts add up with other recipes
  f.addEventListener('change', (e) => { if (e.target.dataset.f === 'name') { const m = byName(e.target.value); if (m) { e.target.value = m[1].name; e.target.closest('.ingrow').querySelector('[data-f=unit]').value = m[1].unit; } } });
  on(el, {
    more: () => redraw([...read(), { name: '', q: '', unit: 'g' }]),
    rm: (b) => redraw(read().filter((_, i) => i !== +b.dataset.i)),
    del: async () => { if (await confirmBox('Delete this recipe?', 'It also disappears from any weeks that use it.', 'Delete', true)) if (await attempt(() => remove('family_recipes', r.row), 'Recipe deleted')) go('recipes'); },
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = new FormData(f), err = el.querySelector('#err'), feeds = Number(d.get('feeds')) || 1, list = read().filter((x) => x.name.trim());
    const bad = list.find((x) => x.unit !== 'taste' && !(Number(String(x.q).replace(',', '.')) > 0));
    if (bad) { err.textContent = `How much ${bad.name.trim()}? Enter a number, or choose "to taste".`; return; }
    const seen = new Set(), out = [];
    for (const x of list) {
      const m = byName(x.name), known = m && m[1].unit === x.unit, name = known ? m[1].name : x.name.trim(), k = known ? m[0] : `c:${name.toLowerCase()}:${x.unit}`;
      if (seen.has(k)) { err.textContent = `${name} is there twice.`; return; } seen.add(k);
      out.push({ k, q: x.unit === 'taste' ? 0 : Number(String(x.q).replace(',', '.')) / feeds, opt: !!x.opt, side: !!x.side, ...(known ? {} : { name, unit: x.unit, cat: m?.[1].cat || 'other' }) });
    }
    const data = { name: d.get('name').trim(), slot: d.get('slot'), art: r?.art || '🍽️', mins: Math.max(1, Number(d.get('mins')) || 30), ing: out, how: d.get('how').split('\n').map((h) => h.trim()).filter(Boolean), family: r?.family || '', base: r?.row ? r.base || null : r?.id || null };
    const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    if (await attempt(() => (r?.row ? update('family_recipes', r.row, { data }) : insert('family_recipes', { data })), 'Recipe saved')) { slot = data.slot; find = ''; go('recipes'); } else btn.disabled = false;
  });
});

// =====================================================================
// Shopping list
// =====================================================================
let S = null;
const waiting = new Map(); // ticks made with no signal, saved when it comes back
async function flush() {
  for (const [k, job] of [...waiting]) { try { await job(); if (waiting.get(k) === job) waiting.delete(k); } catch { return; } }
}
setInterval(() => { if (waiting.size) flush().then(() => { if (!waiting.size) toast('Shopping list saved'); }); }, 6000);
window.addEventListener('online', flush);
document.addEventListener('visibilitychange', () => { if (!document.hidden && location.hash === '#/shopping' && !document.querySelector('.sheet')) flush().then(redo); });
// Show the change straight away; if there's no signal, keep trying
function keep(key, job) {
  const run = async () => { const { error } = await job(); if (error) throw error; };
  waiting.set(key, run);
  run().then(() => { if (waiting.get(key) === run) waiting.delete(key); }).catch((e) => {
    if (/fetch|network|load failed/i.test(e.message || '')) toast('No signal. Keep Wellnest open and it will save when you\'re back online.');
    else { waiting.delete(key); toast(errText(e)); redo(); }
  });
}
const blankMark = { ticked_q: null, have: false, hidden: false, cleared: false, buy_q: null };

route('shopping', async (el, _a, alive) => {
  const w = wk();
  if (!S || S.w !== w) el.innerHTML = shell('shopping', loadingHtml);
  await flush();
  const [, marks, extras] = await Promise.all([load(), rows('shopping_marks', (q) => q.eq('week_start', w)), rows('shopping_extras', (q) => q.eq('week_start', w).order('created_at'))]);
  if (!alive()) return;
  if (!waiting.size || !S || S.w !== w) S = { w, marks: new Map(marks.map((m) => [m.key, m])), extras };
  const mark = (k) => S.marks.get(k) || blankMark;
  const setMark = (k, fields) => { const row = { week_start: w, key: k, ...blankMark, ...S.marks.get(k), ...fields }; S.marks.set(k, row); keep(`m:${w}:${k}`, () => sb.from('shopping_marks').upsert(row, { onConflict: 'family_id,week_start,key' })); };
  const setExtra = (x, fields) => { Object.assign(x, fields); keep(`x:${x.id}`, () => sb.from('shopping_extras').update(fields).eq('id', x.id)); };

  // Everything on the list, worked out fresh from the menu every time
  const build = () => {
    const list = [...shoppingTotals(D.items, recipeOf).values()].map((t) => {
      const m = mark(t.key), st = m.ticked_q == null ? 'open' : t.ing.unit === 'taste' ? 'done' : tickState(t.q, +m.ticked_q);
      return { ...t, m, st, name: t.ing.name, cat: t.ing.cat, got: st === 'done' || st === 'less', buy: m.buy_q != null ? +m.buy_q : toBuy(t.q, t.ing.unit) };
    });
    S.extras.forEach((x) => list.push({ extra: x, more: list.some((i) => !i.extra && !i.m.hidden && i.name.toLowerCase() === x.name.toLowerCase()), key: x.id, name: x.name, cat: x.cat, got: x.ticked, m: { ...blankMark, cleared: x.cleared }, st: x.ticked ? 'done' : 'open' }));
    return { all: list, shown: list.filter((i) => !i.m.hidden && !i.m.have && !(i.got && i.m.cleared)), have: list.filter((i) => i.m.have && !i.m.hidden), gone: list.filter((i) => i.m.hidden) };
  };
  const qty = (i) => (i.extra ? i.extra.amount || (i.more ? 'on top of the menu' : '') : `${amount(i.buy, i.ing.unit)}${packs(i.buy, i.ing) ? `, ${packs(i.buy, i.ing)}` : ''}`);
  const flag = (i) => (i.extra ? '' : i.st === 'more' ? `Now ${amount(i.q, i.ing.unit)}, was ${amount(+i.m.ticked_q, i.ing.unit)}. Get ${amount(toBuy(i.q - i.m.ticked_q, i.ing.unit), i.ing.unit)} more` : i.st === 'less' ? 'You need less than before' : i.m.buy_q != null && i.q > i.m.buy_q + 0.01 ? `Your menu needs ${amount(i.q, i.ing.unit)}` : '');
  const text = (L) => `Shopping list, ${fmtDay(w)} to ${fmtDay(addDays(w, 6))}\n${CATEGORIES.map(([c, l]) => { const g = L.shown.filter((i) => i.cat === c && !i.got); return g.length ? `\n${l}\n${g.map((i) => `- ${i.name}${qty(i) ? `: ${qty(i)}` : ''}`).join('\n')}\n` : ''; }).join('')}`;
  const line = (i) => `<div class="shop ${i.got ? 'got' : ''}"><button class="tick" data-act="tick" data-k="${esc(i.key)}" role="checkbox" aria-checked="${i.got}"><span class="box">${icon('check')}</span><span class="grow"><b>${esc(i.name)}</b><span class="qty">${esc(qty(i))}</span>${flag(i) ? `<span class="flag">${esc(flag(i))}</span>` : ''}</span></button><button class="dots" data-act="more" data-k="${esc(i.key)}" aria-label="Options for ${esc(i.name)}">⋯</button></div>`;

  function draw() {
    const L = build(), left = L.shown.filter((i) => !i.got).length, y = window.scrollY, total = L.shown.length;
    el.innerHTML = shell('shopping', `
      <div class="card mt16"><div class="row between"><div class="h2">${total ? (left ? `${left} to get` : 'All done! 🎉') : 'Nothing to buy yet'}</div>${total ? `<button class="chip" data-act="share" style="height:42px">${icon('share')} Share or copy</button>` : ''}</div>
        ${total ? `<div class="progress mt12"><b style="width:${((total - left) / total) * 100}%"></b></div>` : '<p class="lead mt4">Pick some meals and the list fills itself in. You can also add things below.</p>'}
        <form class="inline-input mt16" id="addf"><input class="input" id="new" maxlength="80" placeholder="Add something else" aria-label="Add something else" enterkeyhint="done"><button class="plus" aria-label="Add">${icon('plus')}</button></form>
        <div class="chips mt12">${['Milk', 'Bread', 'Fruit', 'Eggs'].filter((n) => !S.extras.some((x) => x.name === n && !x.cleared)).map((n) => `<button class="chip" style="height:40px" data-act="staple" data-n="${n}">+ ${n}</button>`).join('')}</div></div>
      ${CATEGORIES.map(([c, l, e]) => { const g = L.shown.filter((i) => i.cat === c).sort((a, b) => a.got - b.got || a.name.localeCompare(b.name)); return g.length ? `<div class="section-label">${e} ${l}</div><div class="card">${g.map(line).join('')}</div>` : ''; }).join('')}
      ${L.shown.some((i) => i.got) ? '<button class="btn ghost mt16" data-act="clear">Clear ticked items</button>' : ''}
      ${L.have.length ? `<div class="section-label">Already at home</div><div class="card">${L.have.map((i) => `<div class="medrow"><div class="grow"><b>${esc(i.name)}</b><span>Menu needs ${amount(i.q, i.ing.unit)}</span></div><button class="takebtn" data-act="need" data-k="${esc(i.key)}">Need it</button></div>`).join('')}</div>` : ''}
      ${L.gone.length ? `<button class="btn ghost mt12" data-act="back">Bring back ${L.gone.length} removed item${L.gone.length > 1 ? 's' : ''}</button>` : ''}
      ${total ? '<p class="muted small mt16" style="line-height:1.5">Pack numbers are a guide based on common sizes. Drained weights are used for canned beans, chickpeas and tuna.</p>' : ''}`, left);
    window.scrollTo(0, y);
    el.querySelector('#addf').addEventListener('submit', (e) => { e.preventDefault(); const v = el.querySelector('#new').value.trim(); if (v) addExtra(v).then(() => el.querySelector('#new')?.focus()); });
  }
  async function addExtra(name) {
    const m = byName(name.replace(/\s+\d.*$/, '')) || Object.entries(INGREDIENTS).find(([, g]) => g.name.toLowerCase().includes(name.toLowerCase()) && name.length > 2);
    const cat = /^(milk|eggs)$/i.test(name) ? 'dairy' : /^bread$/i.test(name) ? 'bakery' : /^fruit$/i.test(name) ? 'veg' : m?.[1].cat || 'other';
    const old = S.extras.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (old) { setExtra(old, { ticked: false, cleared: false }); draw(); return; }
    if (await attempt(async () => { S.extras.push(await insert('shopping_extras', { week_start: w, name, cat })); })) draw();
  }
  draw();
  const get = (k) => build().all.find((i) => i.key === k);
  on(el, {
    ...nav,
    tick: (b) => { const i = get(b.dataset.k); if (!i) return; if (i.extra) setExtra(i.extra, { ticked: !i.got, cleared: false }); else setMark(i.key, { ticked_q: i.got ? null : i.q, cleared: false }); draw(); },
    staple: (b) => addExtra(b.dataset.n),
    need: (b) => { setMark(b.dataset.k, { have: false }); draw(); },
    clear: () => { build().shown.filter((i) => i.got).forEach((i) => (i.extra ? setExtra(i.extra, { cleared: true }) : setMark(i.key, { cleared: true }))); draw(); },
    back: () => { build().gone.forEach((i) => setMark(i.key, { hidden: false })); draw(); },
    share: async () => {
      const t = text(build());
      if (navigator.share) { try { await navigator.share({ text: t }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(t); toast('Shopping list copied'); } catch { toast('Couldn\'t share the list from here'); }
    },
    more: (b) => {
      const i = get(b.dataset.k); if (!i) return;
      const unit = i.extra ? null : i.ing.unit;
      const sh = sheet(`<div class="h2">${esc(i.name)}</div>${i.extra ? '' : `<p class="lead mt4">${unit === 'taste' ? 'For' : `${amount(i.q, unit)} for`} ${esc([...i.from].join(', '))}</p>`}
        ${unit === 'taste' ? '' : `<label class="field"><span>Amount to buy${unit === 'g' ? ', in grams' : unit === 'ml' ? ', in millilitres' : unit === 'slice' ? ', in slices' : ''}</span><input class="input" id="q" ${i.extra ? 'maxlength="40" placeholder="e.g. 2 L"' : 'inputmode="decimal"'} value="${esc(i.extra ? i.extra.amount || '' : i.buy)}"></label><button class="btn mt12" data-b="qty">Save amount</button>`}
        ${!i.extra && i.m.buy_q != null ? '<button class="btn ghost mt12" data-b="auto">Go back to the menu\'s amount</button>' : ''}
        ${i.extra ? '' : '<button class="btn ghost mt12" data-b="have">We already have this</button>'}<button class="btn ghost mt12" data-b="off">Take off the list</button>`);
      sh.el.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-b]')?.dataset.b; if (!a) return;
        const v = sh.el.querySelector('#q')?.value.trim();
        if (a === 'qty') { if (i.extra) setExtra(i.extra, { amount: v || null }); else { const n = Number(v.replace(',', '.')); if (!(n > 0)) return toast('Enter the amount as a number'); setMark(i.key, { buy_q: n }); } }
        if (a === 'auto') setMark(i.key, { buy_q: null });
        if (a === 'have') setMark(i.key, { have: true, ticked_q: null });
        if (a === 'off') { if (i.extra) { if (!(await attempt(() => remove('shopping_extras', i.extra.id)))) return; S.extras = S.extras.filter((x) => x !== i.extra); } else setMark(i.key, { hidden: true }); }
        sh.close(); draw();
      });
    },
  });
});
