import { QUOTES, type CardData, type CardLayout } from '../feedData';
import { lerp, paintEngraving, paintMap, paintScene, seeded, type Paint } from './art';
import { arc, blend, brand, inkOn, readable, clip, dayLine, H, HEAVY, MEDIUM, num, ofLine, outline, paletteOf, pctOf, streakLine, unitLine, txt, W, widthOf } from './kit';

/**
 * Eight cards, each a different object with its own way of showing progress. Every design returns flat layers
 * (back, mid, front) that slide at different depths when the card is tilted, and `foil`: the parts that shine.
 */
export type Art = { back: string; paint?: Paint; key?: string; mid: string; front: string; foil: string };
export type Info = { c: CardData; name: string; city: string | null; quote: number; u: string };

export const DESIGNS: { id: CardLayout; name: string; multi?: boolean; days?: boolean }[] = [
  { id: 'scene', name: 'Landscape' }, { id: 'phulkari', name: 'Phulkari' }, { id: 'poster', name: 'Big number', multi: true }, { id: 'garland', name: 'Day by day', days: true },
  { id: 'track', name: 'Track', multi: true }, { id: 'bib', name: 'Race bib' }, { id: 'trail', name: 'Trail map' }, { id: 'stamp', name: 'Stamp', multi: true },
];
const OLD: Record<string, CardLayout> = { classic: 'scene', bold: 'poster', ring: 'phulkari', stack: 'bib', minimal: 'stamp' };
/** The design a card uses (older posts are shown in their closest new design). */
export function designOf(c: CardData): CardLayout {
  const want = OLD[c.layout ?? 'classic'] ?? c.layout!, d = DESIGNS.find((x) => x.id === want) ?? DESIGNS[0];
  if (c.multi) return d.multi ? d.id : 'track';
  return d.days && !c.log ? 'poster' : d.id;
}

const box = (x: number, y: number, w: number, h: number, fill: string, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
const bleed = (fill: string) => box(-30, -30, W + 60, H + 60, fill);
const who = (i: Info) => (i.city ? `${i.name}, ${i.city}` : i.name);
const M = (fill: string, more: object = {}) => ({ face: MEDIUM, fill, ...more });

/** Landscape: the challenge's painting on top; the seam under it is the progress line. */
function scene(i: Info): Art {
  const { c } = i, P = paletteOf(c), p = pctOf(c), Y = 528, v = num(c.value), size = Math.min(210, 330 / widthOf(v, 1)), x2 = 44 + widthOf(v, size) + 20;
  return {
    back: '', paint: paintScene(c, Y), key: `scene|${c.scene ?? c.icon}|${c.unit}|${c.value}|${c.pct}|${c.title}`,
    mid: `${box(-30, Y, W + 60, H - Y + 30, P.paper)}${box(-30, Y, W + 60, 12, blend(P.paper, P.ink, .14))}${box(-30, Y, 30 + W * p, 12, P.hot)}<circle cx="${Math.max(16, Math.min(W - 17, W * p))}" cy="${Y + 6}" r="15" fill="${P.hot}" stroke="${P.paper}" stroke-width="5"/>`,
    front: `${txt(clip(c.title, 30), 44, Y + 74, 46, { fill: P.ink, max: 540 })}
      ${txt(v, 40, Y + 232, size, { fill: P.cool })}
      ${txt(ofLine(c), x2, Y + 160, 42, { fill: P.ink, max: 586 - x2 })}${txt(dayLine(c), x2, Y + 197, 32, M(blend(P.ink, P.paper, .25), { max: 586 - x2 }))}${c.streak ? txt(streakLine(c), x2, Y + 232, 32, M(blend(P.ink, P.paper, .25), { max: 586 - x2 })) : ''}
      ${box(44, Y + 262, 542, 2, blend(P.paper, P.ink, .18))}
      ${txt(i.name, 44, Y + 312, 38, { fill: P.ink, max: 210 })}${brand(586, Y + 311, P.ink, 'end')}`,
    foil: `${box(0, 0, W, Y, '#2c2c2c')}<path d="${outline(v, 40, Y + 232, size)}" fill="#fff"/>${box(0, Y, W * p, 12, '#fff')}`,
  };
}

/** Phulkari: Punjab's embroidery. The cloth is stitched from the middle outwards as the goal fills. */
function phulkari(i: Info): Art {
  const { c } = i, P = paletteOf(c), p = pctOf(c), s = 35, cx = W / 2, cy = 300, cloth = blend(P.cool, P.ink, .25), sub = readable(cloth, P.bg2, blend(P.bg2, P.paper, .5), P.paper), thread = [P.hot, P.bg2, P.paper, P.bg];
  const cells: { x: number; y: number; ring: number; o: number; a: number; b: number }[] = [];
  for (let b = -8; b <= 8; b++) for (let a = -8; a <= 8; a++) { if ((a + b) % 2) continue; const x = cx + a * s, y = cy + b * s; if (y < 18 || y > 582) continue; const man = (Math.abs(a) + Math.abs(b)) / 2, off = Math.min(Math.abs(a), Math.abs(b)) / (man + 1); cells.push({ x, y, ring: man, o: man + off * .9, a, b }); }
  cells.sort((q, w) => q.o - w.o);
  // Whole matching groups of stitches at a time, so the pattern stays even on all sides.
  let on = 0; for (let k = 0; k < cells.length;) { let e = k; while (e < cells.length && Math.abs(cells[e].o - cells[k].o) < 1e-6) e++; if ((k + e) / 2 <= cells.length * p + .5 || (!k && p > 0)) on = e; k = e; }
  if (p >= 1) on = cells.length;
  const T: Record<string, string> = {}, add = (k: string, d: string) => { T[k] = (T[k] ?? '') + d; };
  const dia = (x: number, y: number, r: number) => `M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z`;
  const wedge = (x: number, y: number, r: number, side: 'v' | 'h') => (side === 'v' ? `M${x} ${y}L${x - r} ${y}L${x} ${y - r}ZM${x} ${y}L${x + r} ${y}L${x} ${y + r}Z` : `M${x} ${y}L${x} ${y - r}L${x + r} ${y}ZM${x} ${y}L${x} ${y + r}L${x - r} ${y}Z`);
  let foil = '', todo = '';
  cells.forEach((q, k) => {
    if (k >= on) { todo += dia(q.x, q.y, s - 6); return; }
    const ring = Math.round(q.ring), main = thread[[0, 1, 0, 3, 2, 0, 1, 3, 0][ring % 9]], second = thread[[2, 0, 3, 1, 0, 2, 0, 1, 2][ring % 9]];
    add(main + 'v', wedge(q.x, q.y, s - 2, 'v')); add(main + 'h', wedge(q.x, q.y, s - 2, 'h'));
    if (ring % 2 === 0) { add(second + 'V', wedge(q.x, q.y, s * .52, 'v')); add(second + 'H', wedge(q.x, q.y, s * .52, 'h')); add(main + 'W', dia(q.x, q.y, s * .18)); }
    else add(second + 'W', dia(q.x, q.y, s * .3));
    foil += dia(q.x, q.y, s - 2);
  });
  const order = ['v', 'h', 'V', 'H', 'W'], paths = Object.entries(T).sort((a, b) => order.indexOf(a[0].slice(7)) - order.indexOf(b[0].slice(7)))
    .map(([k, d]) => { const col = k.slice(0, 7), t = k.slice(7), dark = t === 'h' || t === 'H'; return `<path d="${d}" fill="${dark ? blend(col, P.ink, .2) : col}"/><path d="${d}" fill="url(#${dark ? 'th' : 'tv'}${i.u})"/>`; }).join('');
  const v = `${Math.floor(c.pct)}%`;
  return {
    back: `<defs><pattern id="wv${i.u}" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 1H5M0 3.5H5" stroke="#fff" stroke-opacity=".05"/><path d="M1 0V5M3.5 0V5" stroke="#000" stroke-opacity=".1"/></pattern></defs>${bleed(cloth)}${bleed(`url(#wv${i.u})`)}`,
    mid: `<defs><pattern id="tv${i.u}" width="3.2" height="9" patternUnits="userSpaceOnUse"><path d="M.5 0V9" stroke="#fff" stroke-opacity=".3" stroke-width=".9"/><path d="M2.4 0V9" stroke="#000" stroke-opacity=".2" stroke-width=".9"/></pattern><pattern id="th${i.u}" width="9" height="3.2" patternUnits="userSpaceOnUse"><path d="M0 .5H9" stroke="#fff" stroke-opacity=".22" stroke-width=".9"/><path d="M0 2.4H9" stroke="#000" stroke-opacity=".22" stroke-width=".9"/></pattern></defs>
      <path d="${todo}" fill="none" stroke="${P.bg2}" stroke-opacity=".34" stroke-width="1.8" stroke-dasharray="5 4"/>${paths}`,
    front: `<path d="M0 604H${W}" stroke="${P.hot}" stroke-width="5" stroke-dasharray="14 7"/><path d="M0 614H${W}" stroke="${P.bg2}" stroke-width="3" stroke-dasharray="7 7"/>
      ${txt(v, 42, 770, 178, { fill: P.paper })}
      ${txt(clip(c.title, 30), 62 + widthOf(v, 178), 688, 44, { fill: P.paper, max: 524 - widthOf(v, 178) })}${txt(`${num(c.value)} ${ofLine(c)}`, 62 + widthOf(v, 178), 730, 34, M(sub, { max: 524 - widthOf(v, 178) }))}${txt(dayLine(c), 62 + widthOf(v, 178), 768, 34, M(sub, { max: 524 - widthOf(v, 178) }))}
      ${txt(i.name, 44, 840, 38, { fill: P.paper, max: 210 })}${brand(586, 839, P.paper, 'end')}`,
    foil: `<path d="${foil}" fill="#fff"/><path d="${outline(v, 42, 770, 178)}" fill="#bbb"/>`,
  };
}

/** Big number: wood type that is also the gauge; ink rises up the figures. */
function poster(i: Info): Art {
  const { c } = i, P = paletteOf(c), p = pctOf(c), I = inkOn(P.bg, P);
  if (c.multi) {
    const rows = c.multi.slice(0, 5), top = 168, rh = Math.min(150, 560 / rows.length), dark = blend(P.bg, I, .16);
    return {
      back: bleed(P.bg), mid: rows.map((m, k) => box(0, top + k * rh, W, rh - 6, dark) + box(0, top + k * rh, W * Math.min(1, m.pct / 100), rh - 6, k % 2 ? P.bg2 : P.paper)).join(''),
      front: `${txt('My challenges', 40, 92, 74, { fill: I, max: 550 })}${txt(who(i), 42, 136, 36, M(I, { max: 540 }))}
        ${rows.map((m, k) => { const y = top + k * rh + rh / 2 + 14, t = (f: string) => txt(clip(m.title, 24), 42, y, Math.min(54, rh * .46), { fill: f, max: 380 }) + txt(`${Math.floor(m.pct)}%`, 588, y + 6, Math.min(78, rh * .62), { fill: f, anchor: 'end' }); return `<clipPath id="r${k}${i.u}">${box(-30, top + k * rh, 30 + W * Math.min(1, m.pct / 100), rh, '#fff')}</clipPath>${t(I)}<g clip-path="url(#r${k}${i.u})">${t(P.ink)}</g>`; }).join('')}
        ${txt(QUOTES[i.quote], 42, 782, 34, M(I, { max: 540 }))}${brand(42, 840, I)}`,
      foil: rows.map((m, k) => box(0, top + k * rh, W * Math.min(1, m.pct / 100), rh - 6, '#fff')).join(''),
    };
  }
  const v = num(c.value).replace(/,/g, ''), top = 158, bot = 652, size = 556 / widthOf(v, 1), sy = (bot - top) / (.655 * size), d = outline(v, 37, bot, size, HEAVY, sy), y = lerp(bot, top, p), empty = blend(P.bg, P.ink, .2);
  return {
    back: `${bleed(P.bg)}<defs><clipPath id="up${i.u}"><rect x="-30" y="${y}" width="${W + 60}" height="${H}"/></clipPath></defs>`,
    mid: `<path d="${d}" fill="${empty}"/><g clip-path="url(#up${i.u})"><path d="${d}" fill="${P.ink}" transform="translate(5 5)" opacity=".28"/><path d="${d}" fill="${P.paper}"/></g>
      <path d="M0 ${y}H${W}" stroke="${P.hot}" stroke-width="4"/>`,
    front: `${txt(clip(c.title, 30), 40, 92, 62, { fill: I, max: 550 })}${txt(`${dayLine(c)}${c.streak ? `, ${streakLine(c)}` : ''}`, 42, 132, 34, M(I, { max: 540 }))}
      ${box(W - 118, Math.min(bot - 46, Math.max(top, y - 25)), 118, 50, P.hot)}${txt(`${Math.floor(c.pct)}%`, W - 59, Math.min(bot - 46, Math.max(top, y - 25)) + 40, 46, { fill: inkOn(P.hot, P), anchor: 'middle' })}
      ${txt(unitLine(c), 40, 722, 60, { fill: I, max: 550 })}${txt(QUOTES[i.quote], 42, 766, 34, M(I, { max: 540 }))}
      ${txt(i.name, 42, 840, 38, { fill: I, max: 210 })}${brand(588, 839, I, 'end')}`,
    foil: `<defs><clipPath id="fu${i.u}"><rect x="0" y="${y}" width="${W}" height="${H}"/></clipPath></defs><path d="${d}" fill="#fff" clip-path="url(#fu${i.u})"/>`,
  };
}

/** Day by day: a marigold for every good day, bigger for a fuller day. */
function garland(i: Info): Art {
  const { c } = i, P = paletteOf(c), log = c.log!, n = log.length, bw = 556, bh = 484, top = 186;
  let cols = 1; while (Math.ceil(n / cols) * (bw / cols) > bh) cols++;
  const s = Math.min(112, bw / cols), rows = Math.ceil(n / cols), x0 = (W - cols * s) / 2, y0 = top + (bh - rows * s) / 2, ground = blend(P.cool, P.ink, .1), sub = readable(ground, P.bg2, blend(P.bg2, P.paper, .5), P.paper);
  const ring = (r: number, k: number, d: number, ph: number) => { let q = ''; for (let a = 0; a <= k * 8; a++) { const t = (a / (k * 8)) * Math.PI * 2, rr = r * (1 - d * Math.pow(Math.abs(Math.cos((t * k) / 2 + ph)), 2.2)); q += `${a ? 'L' : 'M'}${(Math.cos(t) * rr).toFixed(1)} ${(Math.sin(t) * rr).toFixed(1)}`; } return q + 'Z'; };
  const two = [[P.hot, blend(P.hot, P.paper, .28)], [blend(P.hot, P.bg2, .75), blend(P.bg2, P.paper, .4)]];
  const flower = (k: number) => { const [a, b] = two[k]; return `<g id="mg${k}${i.u}"><path d="${ring(50, 13, .2, 0)}" fill="${blend(a, P.ink, .22)}"/><path d="${ring(45, 13, .2, .8)}" fill="${a}"/><path d="${ring(35, 11, .22, 0)}" fill="${blend(a, b, .5)}"/><path d="${ring(26, 9, .24, .6)}" fill="${a}"/><path d="${ring(18, 8, .26, 0)}" fill="${b}"/><path d="${ring(9, 6, .3, .4)}" fill="${blend(a, P.ink, .12)}"/></g>`; };
  let marks = '', leaves = '', foil = '';
  [...log].forEach((ch, k) => {
    const x = x0 + ((k % cols) + .5) * s, y = y0 + (Math.floor(k / cols) + .5) * s, e = ch === '-' ? -1 : +ch;
    if (e < 0) { marks += `<circle cx="${x}" cy="${y}" r="${s * .1}" fill="none" stroke="${P.bg2}" stroke-opacity=".4" stroke-width="2"/>`; return; }
    if (!e) { marks += `<circle cx="${x}" cy="${y}" r="${s * .07}" fill="${P.bg2}" fill-opacity=".45"/>`; return; }
    const r = s * lerp(.24, .5, Math.pow(e / 9, .8)), a = ((k * 47) % 90) - 45;
    leaves += [a, a + 130, a + 235].map((t) => `<path transform="translate(${x} ${y}) rotate(${t})" d="M${r * .7} 0Q${r * 1.05} ${-r * .3} ${r * 1.28} 0Q${r * 1.05} ${r * .3} ${r * .7} 0Z"/>`).join('');
    marks += `<use href="#mg${(k + Math.floor(k / cols)) % 2}${i.u}" transform="translate(${x} ${y}) rotate(${a}) scale(${(r / 50).toFixed(3)})"/>`; foil += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`;
  });
  return {
    back: `<defs><radialGradient id="gg${i.u}" cx=".5" cy=".45" r=".8"><stop offset="0" stop-color="${blend(ground, P.bg, .4)}"/><stop offset="1" stop-color="${ground}"/></radialGradient></defs>${bleed(`url(#gg${i.u})`)}`,
    mid: `<defs>${flower(0)}${flower(1)}</defs><g fill="${blend(P.cool, '#8FC46A', .55)}">${leaves}</g>${marks}`,
    front: `${txt(clip(c.title, 30), 40, 92, 62, { fill: P.paper, max: 550 })}${txt(c.unit === 'km' ? 'Each flower is a day out, bigger for more km' : 'Each flower is a good day', 42, 134, 34, M(sub, { max: 540 }))}
      ${txt(num(c.value), 40, 780, 112, { fill: P.paper })}${txt(ofLine(c), 56 + widthOf(num(c.value), 112), 738, 40, { fill: P.paper, max: 280 })}${txt(dayLine(c), 56 + widthOf(num(c.value), 112), 778, 34, M(sub, { max: 280 }))}
      ${txt(i.name, 42, 842, 38, { fill: P.paper, max: 210 })}${brand(588, 841, P.paper, 'end')}`,
    foil,
  };
}

/** A title on two lines when one would have to be very small. */
const two = (t: string, max: number, size: number) => {
  const w = t.split(' '); if (widthOf(t, size) <= max * 1.15 || w.length < 2) return [t];
  let best = 1, d = 1e9; for (let k = 1; k < w.length; k++) { const q = Math.abs(w.slice(0, k).join(' ').length - w.slice(k).join(' ').length); if (q < d) { d = q; best = k; } }
  return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
};

/** Track: the lanes of a stadium. Each lane is one measure (or one challenge). */
function track(i: Info): Art {
  const { c } = i, P = paletteOf(c), lw = c.multi && c.multi.length > 3 ? 46 : 54, R0 = 306, cy = 322, end = H + 6;
  const lanes = c.multi ? c.multi.slice(0, 4).map((m) => ({ k: clip(m.title, 26), v: m.pct })) : [{ k: 'Goal', v: c.pct }, { k: 'Days gone', v: (c.day / c.days) * 100 }, { k: 'Today', v: c.today ?? 0 }];
  const path = (r: number) => `M${315 - r} ${end}V${cy}A${r} ${r} 0 0 1 ${315 + r} ${cy}V${end}`, len = (r: number) => 2 * (end - cy) + Math.PI * r, cols = [P.hot, P.paper, P.bg2, P.cool], on = (x: string) => inkOn(x, P), off = inkOn(P.bg, P), infield = blend(P.cool, P.ink, .08), sub = readable(infield, P.bg2, blend(P.bg2, P.paper, .5), P.paper);
  const inner = R0 - lanes.length * lw, q = seeded(5), v = num(c.value), room = inner * 2 - 44, size = Math.min(190, room / widthOf(v, 1));
  const specks = Array.from({ length: 420 }, () => `M${(q() * 690 - 30).toFixed(0)} ${(q() * 940 - 30).toFixed(0)}h1.6`).join('');
  const bands = lanes.map((l, k) => { const r = R0 - lw * (k + .5), L = len(r), f = Math.max(.0, Math.min(1, l.v / 100)); return { r, L, f, col: cols[k] }; });
  return {
    back: `${bleed(P.bg)}<path d="${specks}" stroke="${P.ink}" stroke-opacity=".16" stroke-width="1.6"/><path d="${specks}" transform="translate(9 14)" stroke="#fff" stroke-opacity=".2" stroke-width="1.6"/>
      <path d="${path(inner)}Z" fill="${infield}"/>`,
    mid: `${bands.map((b) => (b.f > .004 ? `<path d="${path(b.r)}" fill="none" stroke="${b.col}" stroke-width="${lw - 12}" stroke-dasharray="${(b.L * b.f).toFixed(1)} ${b.L}"/>` : '')).join('')}
      ${Array.from({ length: lanes.length + 1 }, (_, k) => `<path d="${path(R0 - lw * k)}" fill="none" stroke="#fff" stroke-width="3.4" stroke-opacity=".92"/>`).join('')}`,
    front: `${lanes.map((l, k) => { const x = 315 - bands[k].r, long = bands[k].L * bands[k].f > 330 || bands[k].f > .24; return `<g transform="rotate(-90 ${x} 858)">${txt(l.k, x, 858 + 12, 33, { fill: long ? on(cols[k]) : off, max: 270 })}</g><g transform="rotate(90 ${315 + bands[k].r} ${cy + 12})">${txt(`${Math.floor(l.v)}%`, 315 + bands[k].r, cy + 24, 34, { fill: bands[k].f > .82 ? on(cols[k]) : off })}</g>`; }).join('')}
      ${c.multi ? `${txt('My challenges', 315, 300, 48, { fill: sub, anchor: 'middle', max: room * .86 })}${txt(`${Math.floor(c.pct)}%`, 315, 440, Math.min(170, room / 1.3), { fill: P.paper, anchor: 'middle' })}${txt('done on average', 315, 486, 36, M(P.paper, { anchor: 'middle', max: room }))}`
        : `${two(clip(c.title, 30), room * .82, 44).map((l, k, a) => txt(l, 315, 268 - (a.length - 1 - k) * 40, 44, { fill: sub, anchor: 'middle', max: room * (a.length > 1 && !k ? .7 : .82) })).join('')}${txt(v, 315, 430, size, { fill: P.paper, anchor: 'middle' })}${txt(unitLine(c), 315, 476, 36, M(P.paper, { anchor: 'middle', max: room }))}${txt(dayLine(c), 315, 520, 36, M(sub, { anchor: 'middle', max: room }))}${c.streak ? txt(streakLine(c), 315, 560, 36, M(sub, { anchor: 'middle', max: room })) : ''}`}
      ${txt(i.name, 315, 736, 50, { fill: P.paper, anchor: 'middle', max: room })}${brand(315, 800, P.paper, 'middle', Math.min(25, room / 11))}`,
    foil: bands.map((b) => (b.f > .004 ? `<path d="${path(b.r)}" fill="none" stroke="#fff" stroke-width="${lw - 12}" stroke-dasharray="${b.L * b.f} ${b.L}"/>` : '')).join(''),
  };
}

/** Race bib: pinned to the shirt, with the number you have earned. */
function bib(i: Info): Art {
  const { c } = i, P = paletteOf(c), p = pctOf(c), v = num(c.value), x = 46, y = 92, w = 538, h = 600, size = Math.min(330, 470 / widthOf(v, 1)), sy = Math.min(1.5, 236 / (.655 * size)), light = blend(P.paper, '#FFFFFF', .5);
  const pin = (px: number, py: number, a: number) => `<g transform="translate(${px} ${py}) rotate(${a})"><circle r="9" fill="${blend(P.paper, P.ink, .5)}"/><path d="M-30 -5C-38 -5 -38 8 -30 8L28 8M-30 -5L22 -5" fill="none" stroke="#6E6A66" stroke-width="3.6" stroke-linecap="round" transform="translate(2 3)" opacity=".35"/><path d="M-30 -5C-38 -5 -38 8 -30 8L28 8M-30 -5L22 -5" fill="none" stroke="#D9D5CE" stroke-width="3.4" stroke-linecap="round"/><rect x="18" y="-9" width="17" height="20" rx="7" fill="#C9C4BC"/><rect x="21" y="-7" width="5" height="16" rx="2.5" fill="#fff" opacity=".7"/></g>`;
  return {
    back: `<defs><pattern id="ms${i.u}" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="2.5" fill="${P.ink}" opacity=".2"/><circle cx="10.5" cy="10.5" r="2.5" fill="${P.ink}" opacity=".2"/></pattern><linearGradient id="fd${i.u}" x1="0" x2="1" y2=".4"><stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".22" stop-color="#fff" stop-opacity=".12"/><stop offset=".45" stop-color="#000" stop-opacity=".1"/><stop offset=".72" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#000" stop-opacity=".26"/></linearGradient></defs>${bleed(P.bg)}<path d="M-30 -30H150L250 910H-30Z" fill="${P.cool}" opacity=".9"/><path d="M150 -30L250 910H270L170 -30Z" fill="${P.paper}"/>${bleed(`url(#ms${i.u})`)}${bleed(`url(#fd${i.u})`)}`,
    mid: `<g transform="rotate(-2.2 315 400)"><rect x="${x + 6}" y="${y + 14}" width="${w}" height="${h}" rx="10" fill="${P.ink}" opacity=".3"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${light}"/>
        <path d="M${x} ${y + 10}a10 10 0 0 1 10 -10H${x + w - 10}a10 10 0 0 1 10 10V${y + 116}H${x}Z" fill="${P.hot}"/>
        <path d="M${x + 330} ${y}L${x + 250} ${y + h}H${x + w}V${y}Z" fill="#000" opacity=".035"/><path d="M${x} ${y + 330}L${x + w} ${y + 390}V${y + h}H${x}Z" fill="#000" opacity=".03"/>
        <path d="M${x} ${y + 478}H${x + w}" stroke="${blend(light, P.ink, .35)}" stroke-width="2.5" stroke-dasharray="3 8" stroke-linecap="round"/>
        ${box(x + 34, y + 418, w - 68, 20, blend(light, P.ink, .1))}${box(x + 34, y + 418, (w - 68) * p, 20, P.cool)}</g>`,
    front: `<g transform="rotate(-2.2 315 400)">${txt(clip(c.title, 28), 315, y + 80, 58, { fill: inkOn(P.hot, P), anchor: 'middle', max: 410 })}
        ${txt(v, 315, y + 384, size, { fill: P.ink, anchor: 'middle', sy })}
        ${txt(unitLine(c), x + 34, y + 470, 30, M(P.ink, { max: 330 }))}${txt(`${Math.floor(c.pct)}%`, x + w - 34, y + 470, 32, { fill: P.ink, anchor: 'end' })}
        ${txt(i.name, x + 34, y + 548, 62, { fill: P.ink, max: 270 })}${i.city ? txt(clip(i.city, 24), x + 34, y + 580, 28, M(blend(P.ink, light, .3), { max: 270 })) : ''}
        ${txt(dayLine(c), x + w - 34, y + 532, 36, { fill: P.ink, anchor: 'end', max: 190 })}${c.streak ? txt(streakLine(c), x + w - 34, y + 570, 30, M(blend(P.ink, light, .3), { anchor: 'end', max: 190 })) : ''}
        ${pin(x + 32, y + 26, -18)}${pin(x + w - 32, y + 26, 200)}${pin(x + 26, y + h - 14, 12)}${pin(x + w - 26, y + h - 14, 168)}</g>
      ${txt(QUOTES[i.quote], 586, 768, 38, { fill: inkOn(P.bg, P), anchor: 'end', max: 330 })}${brand(586, 836, inkOn(P.bg, P), 'end', 29)}`,
    foil: `<g transform="rotate(-2.2 315 400)"><path d="${outline(v, 315 - widthOf(v, size) / 2, y + 384, size, HEAVY, sy)}" fill="#fff"/>${box(x, y, w, 116, '#999')}${box(x + 34, y + 418, (w - 68) * p, 20, '#fff')}</g>`,
  };
}

/** Trail map: relief and contours, with the climb to the summit drawn as far as you have come. */
function trail(i: Info): Art {
  const { c } = i, P = paletteOf(c), p = pctOf(c), seed = [...c.title].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) % 99991, 7) + 1, q = seeded(seed + 3);
  // a wandering line from the bottom edge to the summit
  const K: [number, number][] = [[70, 600], [180 + q() * 60, 540], [90 + q() * 60, 440], [250 + q() * 60, 400], [380 + q() * 50, 480], [520, 390 + q() * 30], [420 + q() * 50, 300], [540, 240], [454, 176]];
  const pts: [number, number][] = []; for (let k = 0; k < K.length - 1; k++) for (let t = 0; t < 1; t += .05) { const a = K[Math.max(0, k - 1)], b = K[k], d = K[k + 1], e = K[Math.min(K.length - 1, k + 2)], f = (m: 0 | 1) => .5 * (2 * b[m] + (d[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * d[m] - e[m]) * t * t + (3 * b[m] - a[m] - 3 * d[m] + e[m]) * t ** 3); pts.push([f(0), f(1)]); } pts.push(K[K.length - 1]);
  const D = [0]; for (let k = 1; k < pts.length; k++) D.push(D[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])); const L = D[D.length - 1], at = (f: number) => { const x = f * L, k = Math.max(1, D.findIndex((e) => e >= x - .01)), t = (x - D[k - 1]) / (D[k] - D[k - 1]); return [lerp(pts[k - 1][0], pts[k][0], t), lerp(pts[k - 1][1], pts[k][1], t)]; };
  const line = pts.map((z, k) => `${k ? 'L' : 'M'}${z[0].toFixed(1)} ${z[1].toFixed(1)}`).join(''), me = at(p), done = `stroke-dasharray="${(L * p).toFixed(1)} ${L.toFixed(0)}"`;
  const stops = [.25, .5, .75].map((f) => { const [x, y] = at(f), on = p >= f; return `<circle cx="${x}" cy="${y}" r="8" fill="${on ? P.hot : P.paper}" stroke="${on ? P.paper : P.ink}" stroke-width="4"/>`; }).join('');
  const v = num(c.value), size = Math.min(150, 250 / widthOf(v, 1)), hot = P.hot === P.bg ? P.ink : P.hot;
  return {
    back: '', paint: paintMap(P, seed), key: `map|${P.id}|${seed}`,
    mid: `<path d="${line}" fill="none" stroke="${P.paper}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><path d="${line}" fill="none" stroke="${P.ink}" stroke-width="4.5" stroke-dasharray="3 12" stroke-linecap="round"/>
      ${p > .005 ? `<path d="${line}" fill="none" stroke="${P.ink}" stroke-width="12" stroke-linejoin="round" ${done}/><path d="${line}" fill="none" stroke="${hot}" stroke-width="7.5" stroke-linejoin="round" ${done}/>` : ''}${stops}
      <circle cx="70" cy="600" r="10" fill="${P.ink}" stroke="${P.paper}" stroke-width="4"/>`,
    front: `<g transform="translate(454 176)"><path d="M0 0V-92" stroke="${P.ink}" stroke-width="6" stroke-linecap="round"/><path d="M3 -90C30 -104 52 -76 84 -90V-46C52 -32 30 -60 3 -46Z" fill="${hot}"/><path d="M3 -90C30 -104 52 -76 84 -90V-46C52 -32 30 -60 3 -46Z" fill="none" stroke="${P.ink}" stroke-width="4" stroke-linejoin="round"/><circle r="8" fill="${P.ink}"/></g>
      <circle cx="${me[0]}" cy="${me[1]}" r="20" fill="${P.paper}" stroke="${P.ink}" stroke-width="5"/><circle cx="${me[0]}" cy="${me[1]}" r="10" fill="${hot}"/>
      ${box(-30, 652, W + 60, 260, P.paper)}${box(-30, 652, W + 60, 6, P.ink)}
      ${txt(v, 40, 770, size, { fill: P.ink })}
      ${txt(clip(c.title, 30), 64 + widthOf(v, size), 710, 44, { fill: P.ink, max: 522 - widthOf(v, size) })}${txt(unitLine(c), 64 + widthOf(v, size), 742, 32, M(P.ink, { max: 522 - widthOf(v, size) }))}${txt(`${dayLine(c)}${c.streak ? `, ${streakLine(c)}` : ''}`, 64 + widthOf(v, size), 774, 32, M(P.ink, { max: 522 - widthOf(v, size) }))}
      ${box(42, 792, 546, 2, blend(P.paper, P.ink, .25))}${txt(i.name, 42, 842, 38, { fill: P.ink, max: 210 })}${brand(588, 841, P.ink, 'end')}`,
    foil: `${box(0, 0, W, 652, '#2c2c2c')}<path d="${line}" fill="none" stroke="#fff" stroke-width="12" ${done}/><path d="M457 86C484 72 506 100 538 86V130C506 144 484 116 457 130Z" fill="#fff"/><path d="${outline(v, 40, 770, size)}" fill="#ccc"/>`,
  };
}

/** Stamp: an engraved picture for the activity, valued at what you have done, with the day as its postmark. */
const ENGRAVE: Record<string, string> = { drop: 'drop', moon: 'moon', leaf: 'leaf', sparkle: 'lotus', heart: 'lotus', phone: 'kites' };
const perf = (x: number, y: number, w: number, h: number, r: number, gap: number) => {
  const nx = Math.round(w / gap), ny = Math.round(h / gap), gx = w / nx, gy = h / ny; let d = `M${x} ${y}`;
  const hole = (ax: number, ay: number, bx: number, by: number, g: number) => { const ux = (bx - ax) / g, uy = (by - ay) / g, m = g / 2; d += `L${(ax + ux * (m - r)).toFixed(1)} ${(ay + uy * (m - r)).toFixed(1)}A${r} ${r} 0 0 0 ${(ax + ux * (m + r)).toFixed(1)} ${(ay + uy * (m + r)).toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`; };
  for (let k = 0; k < nx; k++) hole(x + k * gx, y, x + (k + 1) * gx, y, gx); for (let k = 0; k < ny; k++) hole(x + w, y + k * gy, x + w, y + (k + 1) * gy, gy);
  for (let k = nx; k > 0; k--) hole(x + k * gx, y + h, x + (k - 1) * gx, y + h, gx); for (let k = ny; k > 0; k--) hole(x, y + k * gy, x, y + (k - 1) * gy, gy);
  return d + 'Z';
};
function stamp(i: Info): Art {
  const { c } = i, P = paletteOf(c), paper = blend(P.paper, '#FFFFFF', .35), v = num(c.value), I = inkOn(P.bg, P);
  const mark = (x: number, y: number, r: number, top: string, bottom: string, a: string, b: string) => `<g opacity=".82" transform="rotate(-14 ${x} ${y})"><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${P.ink}" stroke-width="4"/><circle cx="${x}" cy="${y}" r="${r * .66}" fill="none" stroke="${P.ink}" stroke-width="2.4"/>${arc(top, x, y, r * .75, r * .24, -Math.PI / 2, P.ink)}${arc(bottom, x, y, r * .92, r * .24, Math.PI / 2, P.ink, true)}${txt(a, x, y + r * .02, r * .5, { fill: P.ink, anchor: 'middle', max: r * 1.1 })}${txt(b, x, y + r * .34, r * .28, M(P.ink, { anchor: 'middle', max: r }))}
    ${[0, 1, 2, 3].map((k) => { const yy = y - r * .5 + k * r * .34; let d = `M${x + r * 1.02} ${yy}`; for (let z = 0; z < 6; z++) d += `q14 ${z % 2 ? 11 : -11} 28 0`; return `<path d="${d}" fill="none" stroke="${P.ink}" stroke-width="4"/>`; }).join('')}</g>`;
  if (c.multi) {
    const rows = c.multi.slice(0, 4), one = rows.length === 1, cw = one ? 520 : 264, chh = rows.length <= 2 ? 520 : 296, X = (k: number) => (one ? 55 : 45 + (k % 2) * 276), Y = (k: number) => (rows.length <= 2 ? 170 : 134 + Math.floor(k / 2) * 308);
    return {
      back: '', key: `sheet|${P.id}|${rows.map((m) => m.icon + Math.round(m.pct)).join()}|${rows.length}`,
      paint: (g) => { g.fillStyle = P.bg; g.fillRect(-30, -30, W + 60, H + 60); rows.forEach((m, k) => { g.save(); g.shadowColor = 'rgba(20,8,8,.35)'; g.shadowBlur = 14 * g.getTransform().a; g.shadowOffsetY = 6 * g.getTransform().a; g.fillStyle = paper; g.fill(new Path2D(perf(X(k), Y(k), cw, chh, 5, 16))); g.restore(); paintEngraving(ENGRAVE[m.icon] ?? 'sun', m.pct / 100, X(k) + 20, Y(k) + 20, cw - 40, chh - 96, k % 2 ? blend(P.hot, P.ink, .3) : P.cool, blend(P.paper, P.bg2, .3), 4)(g); }); },
      mid: '', front: `${txt('My challenges', 44, 84, 66, { fill: I, max: 330 })}${txt(i.name, 588, 84, 44, { fill: I, anchor: 'end', max: 200 })}
        ${rows.map((m, k) => txt(clip(m.title, 24), X(k) + 20, Y(k) + chh - 30, 32, { fill: P.ink, max: cw - 132 }) + txt(`${Math.floor(m.pct)}%`, X(k) + cw - 20, Y(k) + chh - 26, 50, { fill: P.ink, anchor: 'end' })).join('')}
        ${txt(QUOTES[i.quote], 44, 792, 36, M(I, { max: 540 }))}${brand(44, 842, I)}`,
      foil: rows.map((_, k) => box(X(k) + 20, Y(k) + 20, cw - 40, chh - 96, '#aaa')).join(''),
    };
  }
  const x = 58, y = 58, w = 514, h = 690, size = Math.min(150, 225 / widthOf(v, 1)), eng = blend(P.cool, P.ink, .15);
  return {
    back: '', key: `stamp|${P.id}|${c.icon}|${Math.round(c.pct)}`,
    paint: (g) => { g.fillStyle = P.bg; g.fillRect(-30, -30, W + 60, H + 60); const a = g.getTransform().a; g.save(); g.shadowColor = 'rgba(20,8,8,.42)'; g.shadowBlur = 26 * a; g.shadowOffsetY = 12 * a; g.fillStyle = paper; g.fill(new Path2D(perf(x, y, w, h, 8.4, 25.7))); g.restore(); paintEngraving(ENGRAVE[c.icon] ?? 'sun', pctOf(c), x + 36, y + 88, w - 72, 410, eng, blend(P.paper, P.bg2, .38))(g); },
    mid: `<rect x="${x + 36}" y="${y + 88}" width="${w - 72}" height="410" fill="none" stroke="${eng}" stroke-width="4"/>`,
    front: `${txt(clip(c.title, 28), x + 36, y + 70, 50, { fill: P.ink, max: w - 72 })}
      ${txt(v, x + 34, y + 624, size, { fill: readable(paper, P.hot, blend(P.hot, P.ink, .3), P.cool) })}${txt(c.unit, x + 48 + widthOf(v, size), y + 580, 44, { fill: P.ink, max: 412 - x - 48 - widthOf(v, size) })}${txt(ofLine(c), x + 48 + widthOf(v, size), y + 622, 34, M(P.ink, { max: 412 - x - 48 - widthOf(v, size) }))}
      ${txt(who(i), x + 36, y + 664, 30, M(P.ink, { max: 300 }))}
      ${mark(496, 606, 74, c.done ? 'Goal complete' : 'On the way', 'Fitness Connect', c.done ? 'Done' : `Day ${c.day}`, `of ${c.days}`)}
      ${txt(QUOTES[i.quote], 60, 800, 34, M(I, { max: 510 }))}${brand(60, 846, I)}`,
    foil: `${box(x + 36, y + 88, w - 72, 410, '#999')}<path d="${outline(v, x + 34, y + 624, size)}" fill="#fff"/>`,
  };
}

const MAKE: Record<string, (i: Info) => Art> = { scene, phulkari, poster, garland, track, bib, trail, stamp };
export const artOf = (i: Info): Art => MAKE[designOf(i.c)](i);
