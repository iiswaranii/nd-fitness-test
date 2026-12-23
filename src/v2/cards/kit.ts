import appIcon from '../../assets/app-icon.svg?raw';
import type { CardData } from '../feedData';
import { HEAVY, MEDIUM } from './glyphs';

/** Cards are drawn in a 630 × 880 space (the proportions of a playing card). */
export const W = 630, H = 880;

// ---------- colour ----------
/** Each palette has the same roles, so every design works in every palette. */
export type Palette = {
  id: string; name: string;
  /** main ground, a lighter partner, the darkest ink, the lightest paper, a hot accent, a quiet deep accent */
  bg: string; bg2: string; ink: string; paper: string; hot: string; cool: string;
};
export const PALETTES: Palette[] = [
  { id: 'saffron', name: 'Mustard field', bg: '#F3AE2A', bg2: '#FBD572', ink: '#46190A', paper: '#FFF5DC', hot: '#D8401F', cool: '#2C6A4C' },
  { id: 'sunset', name: 'Dusk', bg: '#E8665A', bg2: '#F8B27E', ink: '#421230', paper: '#FFEFE1', hot: '#FFC64A', cool: '#7B2A5C' },
  { id: 'clay', name: 'Brick', bg: '#C4603A', bg2: '#EAA772', ink: '#381610', paper: '#FBEBD8', hot: '#F8C14C', cool: '#2B6763' },
  { id: 'meadow', name: 'Monsoon', bg: '#86A93B', bg2: '#DCE07C', ink: '#18301E', paper: '#FAF8DD', hot: '#EE7F22', cool: '#2A6843' },
  { id: 'emerald', name: 'Canal', bg: '#178A7C', bg2: '#80CFB3', ink: '#062F2F', paper: '#F0FAEF', hot: '#FFB53A', cool: '#0B585B' },
  { id: 'rosegold', name: 'Rose', bg: '#E48890', bg2: '#F8CCBD', ink: '#4C162F', paper: '#FFF2EB', hot: '#BF2D58', cool: '#7A3C57' },
  { id: 'plum', name: 'Jamun', bg: '#87397F', bg2: '#DD9FCB', ink: '#2C0C34', paper: '#FCEFF6', hot: '#FFB23F', cool: '#50205F' },
  { id: 'onyx', name: 'Maroon', bg: '#7A2030', bg2: '#C75C50', ink: '#2A0A12', paper: '#FBEEDC', hot: '#EDB24C', cool: '#4B1220' },
  { id: 'midnight', name: 'Indigo', bg: '#33498A', bg2: '#8AA3D6', ink: '#121B40', paper: '#F5F1E4', hot: '#F7AC30', cool: '#1F2F64' },
  { id: 'ivory', name: 'Khadi', bg: '#EADBBD', bg2: '#FBF3E0', ink: '#2C2017', paper: '#FFFCF4', hot: '#D44B28', cool: '#2B6B60' },
];
const BY_TONE: Record<string, string> = { lime: 'meadow', coral: 'sunset', sky: 'emerald', aqua: 'emerald', lavender: 'plum', sun: 'saffron', peach: 'clay', rose: 'rosegold', violet: 'plum', mint: 'meadow', sand: 'ivory' };
export const paletteOf = (c: Pick<CardData, 'tone' | 'theme'>): Palette =>
  PALETTES.find((p) => p.id === c.theme) ?? PALETTES.find((p) => p.id === (BY_TONE[c.tone] ?? 'saffron'))!;

export const blend = (a: string, b: string, t: number) => {
  const p = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const x = p(a), y = p(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

const lum = (h: string) => { const n = parseInt(h.slice(1), 16), f = (v: number) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(n >> 16) + .7152 * f((n >> 8) & 255) + .0722 * f(n & 255); };
const ratio = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/** The palette's paper or ink, whichever reads better on this colour. */
export const inkOn = (bg: string, P: Palette) => (ratio(P.paper, bg) >= ratio(P.ink, bg) * .92 ? P.paper : P.ink);
/** The first of these colours that is easy to read on `bg`. */
export const readable = (bg: string, ...cs: string[]) => cs.find((c) => ratio(c, bg) >= 4.2) ?? cs[cs.length - 1];

// ---------- lettering ----------
export type Face = typeof HEAVY;
export { HEAVY, MEDIUM };
type Tx = { face?: Face; fill?: string; anchor?: 'start' | 'middle' | 'end'; max?: number; sy?: number; more?: string };
const r1 = (v: number) => Math.round(v * 10) / 10;
const known = (s: string, f: Face) => [...s].every((ch) => f[ch]);
/** Outline of one letter, moved and scaled into place. */
function place(d: string, dx: number, x: number, y: number, sx: number, sy: number) {
  return d.replace(/([MLHVQCZ])([^MLHVQCZ]*)/g, (_, cmd: string, rest: string) => {
    const n = (rest.match(/-?\d+/g) ?? []).map(Number);
    if (cmd === 'H') return 'H' + n.map((v) => r1(x + (v + dx) * sx)).join(' ');
    if (cmd === 'V') return 'V' + n.map((v) => r1(y + v * sy)).join(' ');
    return cmd + n.map((v, i) => (i % 2 ? r1(y + v * sy) : r1(x + (v + dx) * sx))).join(' ');
  });
}
export const widthOf = (s: string, size: number, face: Face = HEAVY) => (known(s, face) ? [...s].reduce((w, ch) => w + face[ch][0], 0) / 1000 : s.length * .52) * size;
export const esc = (s: string) => s.replace(/[&<>"]/g, (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[k]!));
/** Outline of a whole line. `sy` stretches it upwards, like tall wood type. */
export function outline(s: string, x: number, y: number, size: number, face: Face = HEAVY, sy = 1) {
  let dx = 0, d = ''; for (const ch of s) { const [w, p] = face[ch]; if (p) d += place(p, dx, x, y, size / 1000, (size * sy) / 1000); dx += w; } return d;
}
/** A line of lettering. Shrinks to `max` wide. Scripts the lettering does not have use the phone's own font. */
export function txt(s: string, x: number, y: number, size: number, { face = HEAVY, fill = '#000', anchor = 'start', max, sy = 1, more = '' }: Tx = {}) {
  let w = widthOf(s, size, face);
  if (max && w > max) { size *= max / w; w = max; }
  if (!known(s, face)) return `<text x="${x}" y="${y}" font-size="${r1(size * .8)}" font-weight="${face === HEAVY ? 800 : 600}" fill="${fill}" text-anchor="${anchor}" ${more}>${esc(s)}</text>`;
  return `<path d="${outline(s, anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x, y, size, face, sy)}" fill="${fill}" ${more}/>`;
}
/** Letters along a circle (for the postmark). `a` is the middle angle; `flip` reads along the bottom. */
export function arc(s: string, cx: number, cy: number, r: number, size: number, a: number, fill: string, flip = false, face: Face = MEDIUM) {
  if (!known(s, face)) return ''; const w = widthOf(s, size, face) * 1.08; let t = -w / 2, out = '';
  for (const ch of s) {
    const cw = (face[ch][0] / 1000) * size * 1.08, m = t + cw / 2, th = a + (flip ? -m / r : m / r), px = cx + Math.cos(th) * r, py = cy + Math.sin(th) * r;
    if (face[ch][1]) out += `<path transform="translate(${r1(px)} ${r1(py)}) rotate(${r1((th * 180) / Math.PI + (flip ? -90 : 90))}) scale(${size / 1000}) translate(${-face[ch][0] / 2} 0)" d="${face[ch][1]}"/>`;
    t += cw;
  }
  return `<g fill="${fill}">${out}</g>`;
}
export const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

// ---------- words ----------
export const num = (v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: v >= 1000 ? 0 : 1 });
export const pctOf = (c: CardData) => Math.max(0, Math.min(1, c.pct / 100));
export const dayLine = (c: CardData) => (c.done ? `Finished in ${c.days} days` : `Day ${c.day} of ${c.days}`);
export const ofLine = (c: CardData) => `of ${num(c.target)} ${c.unit}`;
/** Follows the big number: “61.2 km of 100”. */
export const unitLine = (c: CardData) => `${c.unit} of ${num(c.target)}`;
export const streakLine = (c: CardData) => (c.streak ? `${c.streak} days in a row` : '');

// ---------- the app's mark ----------
export const LOGO = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(appIcon);
const BRAND = 'Namdhari Fitness Connect';
/** App icon and name; `x` is the left edge, or the right edge / centre with `anchor`. */
export function brand(x: number, y: number, fill: string, anchor: 'start' | 'middle' | 'end' = 'start', size = 27) {
  const w = widthOf(BRAND, size, MEDIUM) + size * 1.45, x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x, s = size * 1.18;
  return `<image href="${LOGO}" x="${r1(x0)}" y="${r1(y - s * .82)}" width="${r1(s)}" height="${r1(s)}"/>${txt(BRAND, x0 + size * 1.45, y, size, { face: MEDIUM, fill })}`;
}
