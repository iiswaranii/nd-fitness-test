import type { CardData } from '../feedData';
import { clamp, lerp, rgb, seeded, smooth, type MakePainter } from '../scenes/engine';
import { waterPainter } from '../scenes/water';
import { journeyPainter } from '../scenes/journey';
import { climbPainter } from '../scenes/climb';
import { nightPainter, sunrisePainter } from '../scenes/fields';
import { lotusPainter, treePainter } from '../scenes/garden';
import { kitesPainter } from '../scenes/kites';
import { H, pctOf, W, type Palette } from './kit';

/** Pictures painted on a canvas (too rich for shapes): the living scenes, the trail map and the engraving. */
export type Paint = (g: CanvasRenderingContext2D) => void;

/** The picture that belongs to a card: the challenge's own scene, or a good guess for older posts. */
export function sceneFor(c: CardData): MakePainter {
  if (c.unit === 'km') return journeyPainter(c.value);
  const by: Record<string, MakePainter> = { water: waterPainter, sunrise: sunrisePainter, night: nightPainter, tree: treePainter, lotus: lotusPainter, climb: climbPainter, kites: kitesPainter };
  const guess: Record<string, string> = { drop: 'water', moon: /amrit|wake|early ris/i.test(c.title) ? 'sunrise' : 'night', sparkle: 'lotus', heart: 'lotus', phone: 'kites', walk: 'climb', run: 'climb', ride: 'climb', pulse: 'climb', sun: 'sunrise' };
  return by[c.scene ?? guess[c.icon] ?? 'tree'] ?? treePainter;
}
/** One still frame of a scene, filling the top of the card. */
export const paintScene = (c: CardData, h: number): Paint => (g) => {
  const k = W / 360, m = g.getTransform().a * k, cv = document.createElement('canvas'); cv.width = 360 * m; cv.height = 300 * m;
  const s = cv.getContext('2d')!, p = sceneFor(c)(360, 300, m), v = c.unit === 'km' ? 1 : pctOf(c);
  s.setTransform(m, 0, 0, m, 0, 0);
  const n = c.scene === 'water' || c.icon === 'drop' ? 50 : 3;   // let the water settle
  for (let i = 0; i < n; i++) p.paint(s, { w: 360, h: 300, t: 3 + i * .05, dt: .05, p: v, goal: v, dark: false });
  const bleed = 16; g.drawImage(cv, -bleed, -bleed, W + bleed * 2, ((W + bleed * 2) * 300) / 360); void h;
};

/** Smooth repeatable hills: value noise in a few octaves, on a coarse grid. */
function hills(seed: number, nx: number, ny: number) {
  const r = seeded(seed), G = 24, v = Array.from({ length: G * G }, () => r()), out = new Float32Array(nx * ny);
  const at = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b), q = (p: number, o: number) => v[((o % G + G) % G) * G + ((p % G + G) % G)]; return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), w); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (i / nx) * 3.1, y = (j / ny) * 4.3; out[j * nx + i] = at(x, y) * .62 + at(x * 2.1 + 5, y * 2.1 + 3) * .27 + at(x * 4.3 + 9, y * 4.3) * .11; }
  return out;
}
/** Trail map: shaded relief in the palette's colours, with contour lines. */
export const paintMap = (P: Palette, seed: number): Paint => (g) => {
  const s = Math.min(1.5, g.getTransform().a), w = Math.round((W + 60) * s), h = Math.round((H + 60) * s), nx = 88, ny = 122, F = hills(seed, nx + 2, ny + 2);
  // the summit the trail climbs to
  for (let j = 0; j < ny + 2; j++) for (let i = 0; i < nx + 2; i++) { const x = i / nx - .72, y = j / ny - .2; F[j * (nx + 2) + i] = F[j * (nx + 2) + i] * .72 + .52 * Math.exp(-(x * x * 7 + y * y * 9)); }
  // slopes at every grid point, so the shading is smooth between them
  const X = nx + 2, GX = new Float32Array(F.length), GY = new Float32Array(F.length);
  for (let j = 0; j < ny + 2; j++) for (let i = 0; i < X; i++) { const o = j * X + i, l = i ? o - 1 : o, r = i < X - 1 ? o + 1 : o, t = j ? o - X : o, b = j < ny + 1 ? o + X : o; GX[o] = (F[r] - F[l]) / (r - l); GY[o] = (F[b] - F[t]) / ((b - t) / X); }
  const im = new ImageData(w, h), D = im.data, low = rgb(P.bg2), mid = rgb(P.bg), pa = rgb(P.paper), ink = rgb(P.ink), STEP = .052;
  for (let y = 0; y < h; y++) {
    const fy = (y / h) * ny, j = Math.floor(fy), b = fy - j;
    for (let x = 0; x < w; x++) {
      const fx = (x / w) * nx, i = Math.floor(fx), a0 = fx - i, o = j * X + i;
      const mixAt = (A: Float32Array) => (A[o] * (1 - a0) + A[o + 1] * a0) * (1 - b) + (A[o + X] * (1 - a0) + A[o + X + 1] * a0) * b;
      const e = mixAt(F), dx = mixAt(GX), dy = mixAt(GY);
      const shade = clamp(.5 + (dx + dy) * 11, 0, 1), k = clamp((e - .22) / .75), q = e / STEP, n = Math.round(q), slope = Math.hypot(dx * nx / w, dy * ny / h) / STEP;
      const line = 1 - smooth(.5, 1.25, Math.abs(q - n) / Math.max(1e-5, slope) / s / (n % 4 === 0 ? 1.7 : 1)), li = line * (n % 4 === 0 ? .5 : .26), z = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) { let v = k < .55 ? lerp(low[c], mid[c], k / .55 * .75) : lerp(lerp(low[c], mid[c], .75), pa[c], (k - .55) / .45); v = shade > .5 ? lerp(v, pa[c], (shade - .5) * .75) : lerp(v, ink[c], (.5 - shade) * .62); D[z + c] = lerp(v, ink[c], li); }
      D[z + 3] = 255;
    }
  }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d')!.putImageData(im, 0, 0); g.drawImage(cv, -30, -30, W + 60, H + 60);
};

/** What the engraving shows, as darkness 0–1 at (x, y) in −1…1. */
type Tone2 = (x: number, y: number) => number;
const disc = (x: number, y: number, r: number, soft = .02) => 1 - smooth(r - soft, r + soft, Math.hypot(x, y));
const LAND = (x: number, y: number, h: (x: number) => number, d: number) => (y > h(x) ? d + Math.min(.3, (y - h(x)) * .5) : -1);
function picture(kind: string, p: number): Tone2 {
  const far = (x: number) => .28 + .1 * Math.sin(x * 3.1 + 1) + .05 * Math.sin(x * 7), near = (x: number) => .56 + .08 * Math.sin(x * 2.2 + 4) + .03 * Math.sin(x * 9);
  const sky = (y: number) => .3 - y * .16;
  const ground: Tone2 = (x, y) => Math.max(LAND(x, y, far, .5), LAND(x, y, near, .72));
  const with2 = (f: Tone2): Tone2 => (x, y) => { const g = ground(x, y); return g >= 0 ? g : f(x, y); };
  switch (kind) {
    case 'drop': return (x, y) => { const yy = y + .02, r = .46, t = clamp((yy + .72) / 1.0), hw = yy < .16 ? r * Math.pow(t / .88, 1.5) : Math.sqrt(Math.max(0, r * r - (yy - .16) ** 2)); const inside = 1 - smooth(hw - .02, hw + .02, Math.abs(x)); const lvl = lerp(.6, -.7, p) + .03 * Math.sin(x * 12); const body = yy > lvl ? .72 + x * .4 : .2; const hi = disc(x + .16, (y - .12) * .7, .1, .06); return lerp(.36 + .14 * Math.sin(Math.hypot(x, y - .15) * 26), clamp(body - hi * .7, .06, 1), inside); };
    case 'moon': return with2((x, y) => { const m = disc(x, y + .34, .4), d = Math.hypot(x, y + .34), lit = smooth(-.03, .03, x - lerp(.4, -.42, p) * Math.sqrt(Math.max(0, 1 - ((y + .34) / .4) ** 2))); return lerp(.86 - d * .18, lit > .5 ? .07 : .6, m); });
    case 'leaf': return (x, y) => { const u = (x + y) * .707, v = (x - y) * .707, half = .34 * Math.sin(Math.PI * clamp((v + .72) / 1.44)) ** .8, inside = 1 - smooth(half - .02, half + .02, Math.abs(u)); const vein = 1 - smooth(.012, .03, Math.abs(u)) + (1 - smooth(.02, .05, Math.abs(((v * 6 - Math.abs(u) * 5) % 1 + 1) % 1 - .5))) * .8; return lerp(.24 + .1 * Math.sin(Math.hypot(x, y) * 24), clamp((u > 0 ? .82 : .56) - vein * .5, .05, 1), inside); };
    case 'lotus': return (x, y) => { let v = .2 + .1 * Math.sin(Math.hypot(x, y) * 24); const Y = y - .42; if (y > .42) return .6 + .25 * Math.sin(y * 60 + Math.sin(x * 8) * 2); for (const [n, L, wd, d] of [[7, .98, .2, .72], [6, .78, .19, .5], [5, .56, .17, .3]] as const) for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + ((i / (n - 1)) * 2 - 1) * 1.28, u = x * Math.cos(a) + Y * Math.sin(a), q = -x * Math.sin(a) + Y * Math.cos(a); if (u > 0 && u < L) { const hw = wd * Math.sin(Math.PI * Math.pow(u / L, .8)) ** .8; if (Math.abs(q) < hw) v = d - (u / L) * .28 + Math.abs(q) / hw * .22; if (Math.abs(Math.abs(q) - hw) < .012) v = .95; } } return v; };
    case 'kites': return with2((x, y) => { let v = sky(y); for (const [kx, ky, s, a] of [[-.3, -.3, .42, .3], [.45, -.56, .26, -.3], [.5, .02, .18, .2]] as const) { const dx = x - kx, dy = y - ky, u = dx * Math.cos(a) + dy * Math.sin(a), w = -dx * Math.sin(a) + dy * Math.cos(a), d = Math.abs(u) + Math.abs(w); if (d < s) v = (u > 0) === (w > 0) ? .8 : .2; else if (Math.abs(d - s) < .018) v = .95; } return v; });
    default: return with2((x, y) => { const sy = y - lerp(.34, -.3, p), d = Math.hypot(x, sy), ray = Math.sin(Math.atan2(sy, x) * 22) > 0 ? .16 : -.02; return d < .34 ? .03 : clamp(.34 + ray + (d - .34) * .14, .08, .7); });
  }
}
/** A steel-engraving look: parallel lines that swell where the picture is dark. */
export const paintEngraving = (kind: string, p: number, x0: number, y0: number, w: number, h: number, ink: string, paper: string, gap = 5.2): Paint => (g) => {
  const f = picture(kind, p), n = Math.floor(h / gap), a = w / h;
  g.fillStyle = paper; g.fillRect(x0, y0, w, h); g.fillStyle = ink; g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  for (let i = 0; i <= n; i++) {
    const yc = y0 + (i + .5) * gap, bow = (x: number) => Math.sin(x * 3 + i * .02) * 1.6, up: number[] = [];
    g.beginPath(); for (let x = 0; x <= w; x += 2) { const u = (x / w) * 2 - 1, t = clamp(f(u * a, ((yc - y0) / h) * 2 - 1)) * gap * .52; up.push(t); const yy = yc + bow(u); if (x) g.lineTo(x0 + x, yy - t); else g.moveTo(x0, yy - t); }
    for (let k = up.length - 1; k >= 0; k--) { const x = k * 2; g.lineTo(x0 + x, yc + bow((x / w) * 2 - 1) + up[k]); } g.fill();
  }
  g.restore();
};
export { seeded, lerp };
