// Simple moving drawings of each exercise. Every figure is a set of joints in a start and a finish position.
// h head, s shoulder, p hip, a/a2 arms [elbow, hand], l/l2 legs [knee, ankle, toe]. Box is 120 wide, 136 high.
const stand = (x) => ({ h: [x + 1, 19], s: [x, 37], p: [x, 72], l: [[x + 1, 100], [x, 127], [x + 9, 128]] });
const front = { h: [60, 19], s: [60, 37], w: 10, p: [60, 72], pw: 6, l: [[53, 100], [52, 128], [47, 129]], l2: [[67, 100], [68, 128], [73, 129]] };
const chair = '<path d="M30 58V130M30 104H62V130"/>', bench = '<path d="M84 70H116M88 70V130"/>';
const A = {
  sit: { prop: chair, from: { h: [53, 46], s: [50, 63], p: [46, 97], a: [[62, 78], [76, 88]], l: [[74, 99], [74, 127], [83, 128]] }, to: { ...stand(73), a: [[80, 54], [88, 68]] } },
  calf: { prop: bench, from: { ...stand(58), a: [[70, 56], [86, 67]] }, to: { h: [59, 11], s: [58, 29], p: [58, 64], l: [[59, 92], [58, 118], [66, 128]], a: [[71, 52], [86, 67]] } },
  curl: { weight: true, from: { ...stand(56), a: [[55, 56], [60, 74]] }, to: { ...stand(56), a: [[56, 56], [71, 45]] } },
  row: { prop: '<path d="M112 20V130"/>', tube: [112, 54], from: { ...stand(48), a: [[63, 47], [80, 54]] }, to: { ...stand(48), a: [[38, 52], [56, 54]] } },
  wall: { prop: '<path d="M106 12V130"/>', from: { h: [77, 25], s: [72, 42], p: [62, 76], l: [[57, 102], [52, 127], [61, 128]], a: [[88, 45], [104, 48]] }, to: { h: [91, 31], s: [84, 47], p: [68, 78], l: [[60, 103], [52, 127], [61, 128]], a: [[86, 64], [104, 48]] } },
  side: { weight: true, from: { ...front, a: [[46, 55], [45, 73]], a2: [[74, 55], [75, 73]] }, to: { ...front, a: [[33, 43], [16, 47]], a2: [[87, 43], [104, 47]] } },
  leg: { prop: '<path d="M14 64H34M18 64V130M30 64V130M18 98H30"/>', from: { ...front, a: [[42, 54], [28, 63]], a2: [[74, 55], [68, 70]] }, to: { ...front, l2: [[78, 98], [91, 122], [97, 120]], a: [[42, 54], [28, 63]], a2: [[74, 55], [68, 70]] } },
  ham: { prop: bench, from: { ...stand(58), l2: [[58, 100], [56, 127], [65, 128]], a: [[70, 56], [86, 67]] }, to: { ...stand(58), l2: [[56, 100], [33, 96], [31, 105]], a: [[70, 56], [86, 67]] } },
  march: { from: { ...stand(58), l2: [[74, 84], [70, 110], [79, 113]], a: [[50, 54], [58, 68]], a2: [[66, 54], [76, 44]] }, to: { ...stand(58), l: [[74, 84], [70, 110], [79, 113]], l2: [[59, 100], [58, 127], [67, 128]], a: [[66, 54], [76, 44]], a2: [[50, 54], [58, 68]] } },
  floorwalk: { from: { ...stand(58), l: [[68, 98], [75, 125], [84, 124]], l2: [[54, 100], [38, 121], [45, 128]], a: [[50, 54], [48, 70]], a2: [[65, 54], [75, 66]] }, to: { ...stand(58), l: [[54, 100], [38, 121], [45, 128]], l2: [[68, 98], [75, 125], [84, 124]], a: [[65, 54], [75, 66]], a2: [[50, 54], [48, 70]] } },
  sidestep: { from: { ...front, a: [[45, 53], [54, 66]], a2: [[75, 53], [66, 66]] }, to: { ...front, l: [[46, 99], [38, 128], [33, 129]], l2: [[74, 99], [82, 128], [87, 129]], a: [[40, 50], [32, 64]], a2: [[80, 50], [88, 64]] } },
  rest: { from: { ...front, a: [[46, 55], [46, 73]], a2: [[74, 55], [74, 73]] }, to: { ...front, h: [60, 17], s: [60, 35], a: [[45, 54], [45, 72]], a2: [[75, 54], [75, 72]] } },
};
A.treadmill = { ...A.floorwalk, prop: '<path d="M22 133H102L108 62H94"/>' };
A.walk = A.floorwalk; A.cool = A.rest;

const pts = (list) => list.map((p) => p.join(',')).join(' ');
function shapes(p) { // everything that moves, in drawing order
  const w = p.w || 0, pw = p.pw || 0, S = (d) => [p.s[0] + d, p.s[1]], H = (d) => [p.p[0] + d, p.p[1]];
  const out = [];
  if (p.a2) out.push([w ? 'limb' : 'limb far', [S(w), ...p.a2]]);
  if (p.l2) out.push([w ? 'limb leg' : 'limb leg far', [H(pw), ...p.l2]]);
  out.push(['limb leg', [H(-pw), ...p.l]]);
  if (w) out.push(['body', [S(-w + 1), S(w - 1), H(pw), H(-pw), S(-w + 1)]]); else out.push(['torso', [p.s, p.p]]);
  out.push(['limb', [S(-w), ...p.a]]);
  return out;
}
const loop = (attr, a, b) => (a === b ? '' : `<animate attributeName="${attr}" values="${a};${a};${b};${b};${a}" keyTimes="0;.1;.45;.6;1" dur="3.6s" repeatCount="indefinite" calcMode="spline" keySplines="0 0 1 1;.4 0 .3 1;0 0 1 1;.4 0 .3 1"/>`);

// mode: 'move' (animated), 'from' or 'to' (still)
// gear: what it's done with today, if that isn't the usual thing (null = no weights)
const PROPS = { chair: '<path d="M88 66V130M88 98H114V130"/>', bench, wall: '<path d="M88 12V130"/>' };
const PROPS_LEFT = { chair: null, bench: '<path d="M4 65H34M24 65V130"/>', wall: '<path d="M26 12V130"/>' }; // for side leg raises
export function figure(id, mode = 'move', gear) {
  const x = A[id]; if (!x) return '';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const a = mode === 'to' ? x.to : x.from, b = mode === 'move' && !still ? x.to : a;
  const line = (cls, p, q) => `<polyline class="${cls}" points="${pts(p)}">${loop('points', pts(p), pts(q))}</polyline>`;
  const sa = shapes(a), sb = shapes(b), hands = [a.a, a.a2].map((h, i) => h && [h[1], (i ? b.a2 : b.a)[1]]).filter(Boolean);
  return `<svg class="fig" viewBox="0 0 120 138" aria-hidden="true"><g class="prop"><path class="floor" d="M8 132H112"/>${(gear && (id === 'leg' ? PROPS_LEFT : ['calf', 'ham'].includes(id) ? PROPS : {})[gear]) || x.prop || ''}
    ${x.tube ? line('tube', [a.a[1], x.tube], [b.a[1], x.tube]) : ''}</g>
    ${sa.map(([c, p], i) => line(c, p, sb[i][1])).join('')}
    <circle class="head" cx="${a.h[0]}" cy="${a.h[1]}" r="10.5">${loop('cx', String(a.h[0]), String(b.h[0]))}${loop('cy', String(a.h[1]), String(b.h[1]))}</circle>
    ${x.weight && gear !== null ? hands.map(([p, q]) => line('db', [[p[0] - 7, p[1]], [p[0] + 7, p[1]]], [[q[0] - 7, q[1]], [q[0] + 7, q[1]]])).join('') : ''}</svg>`;
}
export const beforeAfter = (id) => `<div class="figs">${figure(id, 'from')}${figure(id, 'to')}</div>`;
