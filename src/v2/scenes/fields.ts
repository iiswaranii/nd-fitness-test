import { bird, clamp, fillRidge, keep, layer, lerp, mix, ramp, ridge, seeded, smooth, TAU, vertical, type MakePainter } from './engine';

/** A row of Punjab poplars as a dark cut-out, painted once. */
function poplars(W: number, H: number, scale: number, seed: number, count: number, base: number, size: number, color: string) {
  return layer(W, H, scale, (g) => {
    const r = seeded(seed); g.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const x = (i + .15 + r() * .7) * (W / count), h = size * (.72 + r() * .5), w = h * (.085 + r() * .03);
      g.fillRect(x - .7, base - h * .14, 1.4, h * .16);
      // a slim flame of upswept sprays
      g.beginPath(); g.moveTo(x, base - h);
      const n = 9; for (let k = 1; k <= n; k++) { const f = k / n, ww = w * Math.pow(Math.sin(Math.PI * Math.min(1, f * .86 + .06)), .75); g.lineTo(x + ww * (.72 + r() * .2), base - h * (1 - f * .9) - h * .02); g.lineTo(x + ww * (1 + r() * .18), base - h * (1 - f * .9) + h * .012); }
      for (let k = n; k >= 1; k--) { const f = k / n, ww = w * Math.pow(Math.sin(Math.PI * Math.min(1, f * .86 + .06)), .75); g.lineTo(x - ww * (1 + r() * .18), base - h * (1 - f * .9) + h * .012); g.lineTo(x - ww * (.72 + r() * .2), base - h * (1 - f * .9) - h * .02); }
      g.closePath(); g.fill();
    }
  });
}
/** A little village: flat roofs, a water tank and one big tree. Returns window positions. */
const HOUSES: [number, number, number][] = [[0, 26, 17], [22, 34, 24], [52, 24, 15], [73, 38, 20], [108, 26, 27], [131, 30, 16]];

/**
 * First light over mustard fields. The clock runs with the group's progress: from the dark of amrit vela,
 * through rose and gold, to a full sun over the rows.
 */
export const sunrisePainter: MakePainter = (W, H, scale) => {
  const horizon = H * .6, r = seeded(31), sc = Math.min(scale, 2.4);
  const back = poplars(W, H, sc, 4, 38, horizon + 3, 34, '#000'), front = poplars(W, H, sc, 11, 8, horizon + 8, 78, '#000');
  const stars = Array.from({ length: 70 }, () => ({ x: r() * W, y: r() * horizon * .85, s: .5 + r() * 1.1, w: r() * TAU }));
  const flowers = Array.from({ length: 620 }, () => { const d = Math.pow(r(), .55); return { d, x: (r() - .5) * 2.6, s: .6 + r() * .7, c: r(), w: r() * TAU }; }).sort((a, b) => a.d - b.d);
  const birds = Array.from({ length: 9 }, (_, i) => ({ x: r() * W, y: 40 + r() * 60, s: 4 + r() * 3.5, v: 9 + r() * 6, f: r() * TAU + i }));
  const stainB = keep(W, H, sc), stainF = keep(W, H, sc);
  const stained = (at: typeof stainB, img: HTMLCanvasElement, c: string) => at(c, (q) => { q.drawImage(img, 0, 0, W, H); q.globalCompositeOperation = 'source-in'; q.fillStyle = c; q.fillRect(0, 0, W, H); });
  const hill = ridge(6, 9, .018, .5);
  return {
    paint(g, { t, dt, p }) {
      const top = ramp([[0, '#241B44'], [.3, '#4A3269'], [.6, '#8C6FA0'], [.82, '#8FB3C9'], [1, '#79B4CF']], p);
      const mid = ramp([[0, '#4B2E5E'], [.3, '#B25A77'], [.6, '#F0A27F'], [.82, '#F6CFA0'], [1, '#CFE3DC']], p);
      const low = ramp([[0, '#7A4463'], [.3, '#F08A6B'], [.6, '#FFC98A'], [.82, '#FFE6AE'], [1, '#FFF2CC']], p);
      g.fillStyle = vertical(g, 0, horizon, top, mid, low); g.fillRect(0, 0, W, horizon + 4);
      const st = 1 - smooth(.12, .5, p); if (st > 0) for (const s of stars) { g.fillStyle = `rgba(255,246,230,${st * (.55 + .45 * Math.sin(t * 1.7 + s.w))})`; g.beginPath(); g.arc(s.x, s.y, s.s, 0, TAU); g.fill(); }
      // the sun: below the line at first, then up
      const sx = W * .62, sy = lerp(horizon + 52, horizon - 104, smooth(.18, 1.02, p)), warm = smooth(.12, .4, p);
      const halo = g.createRadialGradient(sx, sy, 0, sx, sy, 210); halo.addColorStop(0, `rgba(255,226,160,${.85 * warm})`); halo.addColorStop(.25, `rgba(255,178,110,${.38 * warm})`); halo.addColorStop(1, 'rgba(255,150,90,0)'); g.fillStyle = halo; g.fillRect(0, 0, W, horizon + 6);
      const disc = g.createRadialGradient(sx, sy - 6, 2, sx, sy, 27); disc.addColorStop(0, '#FFFBE8'); disc.addColorStop(1, ramp([[0, '#F2603A'], [.55, '#FFB04A'], [1, '#FFE27A']], p)); g.fillStyle = disc; g.beginPath(); g.arc(sx, sy, 27, 0, TAU); g.fill();
      // long thin clouds, lit from below
      for (let i = 0; i < 6; i++) { const cy = 46 + i * 19, w = 90 + ((i * 53) % 90), x = ((i * 97 + t * (2 + i * .4)) % (W + 240)) - 130; const c = g.createLinearGradient(x, 0, x + w, 0); const col = ramp([[0, '#6B4A7C'], [.35, '#F58E72'], [.7, '#FFD9A6'], [1, '#FFFFFF']], p, .55); c.addColorStop(0, 'rgba(255,255,255,0)'); c.addColorStop(.5, col); c.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = c; g.beginPath(); g.ellipse(x + w / 2, cy, w / 2, 2.6 + (i % 3), 0, 0, TAU); g.fill(); }
      const haze = ramp([[0, '#3A2650'], [.35, '#9A5670'], [.7, '#C99A8A'], [1, '#9DB79C']], p), tree = ramp([[0, '#1C1533'], [.4, '#4A2A48'], [.75, '#5B5A4A'], [1, '#48703F']], p), treeN = ramp([[0, '#130E26'], [.4, '#33203A'], [.75, '#3F4232'], [1, '#2F5A30']], p);
      fillRidge(g, hill, horizon - 5, W, horizon + 6, haze);
      g.drawImage(stained(stainB, back, tree), 0, 0, W, H);
      // village
      const vx = 26, vy = horizon + 5; g.fillStyle = tree; for (const [x, w, h] of HOUSES) g.fillRect(vx + x, vy - h, w, h + 2);
      g.fillRect(vx + 116, vy - 40, 2, 14); g.fillRect(vx + 126, vy - 40, 2, 14); g.beginPath(); g.ellipse(vx + 122, vy - 42, 9, 5, 0, 0, TAU); g.fill();
      const lamps = 1 - smooth(.55, .8, p); HOUSES.forEach(([x, w, h], i) => { if (i % 2 && p < .08) return; g.fillStyle = `rgba(255,205,110,${lamps * (.8 + .2 * Math.sin(t * 3 + i))})`; g.fillRect(vx + x + w * .3, vy - h * .62, 4, 5); if (w > 28) g.fillRect(vx + x + w * .66, vy - h * .62, 4, 5); });
      g.drawImage(stained(stainF, front, treeN), 0, 0, W, H);
      // mustard field in rows, running to the horizon
      g.fillStyle = vertical(g, horizon, H, ramp([[0, '#2A1E36'], [.4, '#7A5236'], [.75, '#C99A2C'], [1, '#D9B02A']], p), ramp([[0, '#140F20'], [.4, '#3A3222'], [.75, '#5C6A22'], [1, '#5E8A2C']], p)); g.fillRect(0, horizon + 3, W, H);
      const vX = W * .46; for (let i = -11; i <= 11; i++) { g.beginPath(); g.moveTo(vX + i * 3, horizon + 4); g.lineTo(vX + i * 58 - 6, H); g.lineTo(vX + i * 58 + 7 + Math.abs(i), H); g.closePath(); g.fillStyle = ramp([[0, '#0E0A18'], [.4, '#2B2618'], [1, '#3F6A22']], p, .45); g.fill(); }
      const petal = ramp([[0, '#5A4654'], [.35, '#B5783C'], [.7, '#F6BE2E'], [1, '#FFD72E']], p), petal2 = ramp([[0, '#43364A'], [.35, '#8E5A34'], [.7, '#E09A1E'], [1, '#F2B705']], p);
      // all flowers of one colour are one shape, which is far quicker than 620 small ones
      const at: [number, number, number][][] = [[], [], []];
      for (const f of flowers) { const y = lerp(horizon + 5, H + 6, f.d * f.d), x = vX + f.x * lerp(120, 360, f.d) + Math.sin(t * 1.3 + f.w + f.x * 3) * 2.4 * f.d, s = f.s * lerp(.7, 4.6, f.d * f.d); if (x < -6 || x > W + 6) continue; at[f.c < .6 ? 0 : 1].push([x, y, s]); if (f.d > .8) at[2].push([x - s * .3, y - s * .35, s * .35]); }
      [petal2, petal, `rgba(255,255,220,${.5 * p})`].forEach((c, i) => { g.fillStyle = c; g.beginPath(); for (const [x, y, s] of at[[1, 0, 2][i]]) { g.moveTo(x + s, y); g.arc(x, y, s, 0, TAU); } g.fill(); });
      // mist lying in the field, thinning as the sun climbs
      for (let i = 0; i < 4; i++) { const a = (.34 - i * .05) * (1 - smooth(.55, 1, p)) * smooth(0, .2, p + .1); const y = horizon + 8 + i * 13; const m = g.createLinearGradient(0, y - 9, 0, y + 9); const c = ramp([[0, '#6A4A78'], [.4, '#F5B79C'], [1, '#FFF6DE']], p, a); m.addColorStop(0, 'rgba(255,255,255,0)'); m.addColorStop(.5, c); m.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = m; g.fillRect(0, y - 9, W, 18); }
      const fly = smooth(.35, .55, p); if (fly > 0) { g.globalAlpha = fly; for (const b of birds) { b.x += b.v * dt; if (b.x > W + 20) b.x = -20; bird(g, b.x, b.y + Math.sin(t * .8 + b.f) * 5, b.s, Math.sin(t * 7 + b.f), treeN); } g.globalAlpha = 1; }
    },
  };
};

/**
 * Night over the rooftops. Every good night adds stars and rounds out the moon; the village lamps go out
 * one by one as more people sleep on time.
 */
export const nightPainter: MakePainter = (W, H, scale) => {
  const base = H - 46, r = seeded(17), sc = Math.min(scale, 2.4);
  const stars = Array.from({ length: 210 }, (_, i) => ({ x: r() * W, y: Math.pow(r(), 1.15) * (base - 24), s: .45 + Math.pow(r(), 4) * 1.7, w: r() * TAU, k: i / 210 }));
  const way = layer(W, H, 1, (g) => { const q = seeded(5); for (let i = 0; i < 240; i++) { const f = q(), x = lerp(-20, W + 20, f), y = lerp(196, 8, f) + (q() + q() - 1) * 54, s = 8 + q() * 26; const c = g.createRadialGradient(x, y, 0, x, y, s); c.addColorStop(0, i % 3 ? 'rgba(214,190,255,.06)' : 'rgba(255,214,190,.07)'); c.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = c; g.fillRect(x - s, y - s, s * 2, s * 2); } });
  const MR = 30, moonTex = layer(80, 80, sc, (g) => { const q = seeded(8); const c = g.createRadialGradient(34, 32, 4, 40, 40, MR); c.addColorStop(0, '#FFFDF2'); c.addColorStop(1, '#F1DFB4'); g.fillStyle = c; g.beginPath(); g.arc(40, 40, MR, 0, TAU); g.fill(); g.clip(); for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(178,150,104,${.1 + q() * .14})`; g.beginPath(); g.ellipse(18 + q() * 44, 18 + q() * 44, 2 + q() * 8, 2 + q() * 6, q() * 3, 0, TAU); g.fill(); } });
  const roofs = layer(W, H, sc, (g) => {
    const q = seeded(23); g.fillStyle = '#3B2C5C'; let x = -6; while (x < W) { const w = 26 + q() * 40, h = 18 + q() * 34; g.fillRect(x, base - 14 - h, w, h + 80); x += w - 1; }
    g.fillStyle = '#231A3E'; x = -10; while (x < W) { const w = 44 + q() * 46, h = 10 + q() * 28; g.fillRect(x, base - h + 6, w, h + 80); g.fillRect(x - 1, base - h + 3, w + 2, 3); if (q() < .4) { g.fillRect(x + w * .6, base - h - 12, 1.6, 16); g.fillRect(x + w * .6 - 6, base - h - 12, 13, 1.4); } x += w; }
    // a neem tree
    g.fillStyle = '#1A1330'; g.fillRect(298, base - 58, 7, 70); for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(301 + (q() - .5) * 74, base - 78 + (q() - .5) * 46, 8 + q() * 13, 0, TAU); g.fill(); }
    // a charpai on the near roof, with someone asleep
    g.fillStyle = '#150F28'; g.fillRect(0, H - 22, W, 22); const cx = 74, cy = H - 24; g.fillRect(cx, cy - 11, 74, 3); [2, 69].forEach((o) => g.fillRect(cx + o, cy - 14, 3, 16)); g.fillStyle = '#5B4A86'; g.beginPath(); g.moveTo(cx + 12, cy - 11); g.bezierCurveTo(cx + 22, cy - 24, cx + 38, cy - 17, cx + 48, cy - 19); g.bezierCurveTo(cx + 60, cy - 20, cx + 68, cy - 15, cx + 70, cy - 11); g.fill(); g.fillStyle = '#EADFCB'; g.beginPath(); g.roundRect(cx + 3, cy - 15, 11, 4.5, 2); g.fill(); g.fillStyle = '#A97B5E'; g.beginPath(); g.arc(cx + 11, cy - 17, 4, 0, TAU); g.fill();
  });
  const windows = Array.from({ length: 15 }, (_, i) => ({ x: 10 + i * 23 + r() * 8, y: base - 6 - r() * 26, k: r() }));
  let shoot = 3.5, sx = 0, sy = 0, sk = 2;
  return {
    paint(g, { t, dt, p }) {
      g.fillStyle = vertical(g, 0, base, '#1D1440', '#3A2766', '#7A4C82', '#C97F85'); g.fillRect(0, 0, W, H);
      g.globalAlpha = smooth(.2, 1, p); g.drawImage(way, 0, 0, W, H); g.globalAlpha = 1;
      const lit = .06 + p * .94;
      for (const s of stars) { const a = smooth(0, .05, lit - s.k); if (a <= 0) continue; const tw = .62 + .38 * Math.sin(t * (1 + s.s) + s.w); g.fillStyle = `rgba(255,244,222,${a * tw})`; g.beginPath(); g.arc(s.x, s.y, s.s, 0, TAU); g.fill(); if (s.s > 1.35) { g.strokeStyle = `rgba(255,244,222,${a * tw * .5})`; g.lineWidth = .7; g.beginPath(); g.moveTo(s.x - s.s * 4, s.y); g.lineTo(s.x + s.s * 4, s.y); g.moveTo(s.x, s.y - s.s * 4); g.lineTo(s.x, s.y + s.s * 4); g.stroke(); } }
      // moon with a true curved shadow line
      const mx = W * .72, my = lerp(104, 74, p), ph = clamp(.08 + p * .92);
      const hl = g.createRadialGradient(mx, my, MR * .8, mx, my, 120); hl.addColorStop(0, `rgba(255,236,190,${.16 + .34 * p})`); hl.addColorStop(1, 'rgba(255,220,180,0)'); g.fillStyle = hl; g.fillRect(mx - 130, my - 130, 260, 260);
      g.fillStyle = 'rgba(50,34,92,.9)'; g.beginPath(); g.arc(mx, my, MR, 0, TAU); g.fill();
      g.save(); g.beginPath(); g.arc(mx, my, MR + .3, -Math.PI / 2, Math.PI / 2); const e = Math.cos(ph * Math.PI) * MR; g.ellipse(mx, my, Math.abs(e), MR + .3, 0, Math.PI / 2, -Math.PI / 2, e > 0); g.clip(); g.drawImage(moonTex, mx - 40, my - 40, 80, 80); g.restore();
      shoot -= dt; if (shoot < 0 && p > .25) { shoot = 5 + Math.random() * 6; sx = 30 + Math.random() * 180; sy = 20 + Math.random() * 60; sk = 0; }
      if (sk < 1) { sk += dt * 1.5; const x = sx + sk * 110, y = sy + sk * 42; const q = g.createLinearGradient(x - 52, y - 20, x, y); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, `rgba(255,250,235,${1 - sk})`); g.strokeStyle = q; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 52, y - 20); g.lineTo(x, y); g.stroke(); }
      g.drawImage(roofs, 0, 0, W, H);
      for (const w of windows) { const a = 1 - smooth(-.06, .04, p - w.k); if (a <= 0) continue; g.fillStyle = `rgba(255,196,104,${a})`; g.fillRect(w.x, w.y, 4.5, 6); const q = g.createRadialGradient(w.x + 2, w.y + 3, 0, w.x + 2, w.y + 3, 13); q.addColorStop(0, `rgba(255,186,92,${.4 * a})`); q.addColorStop(1, 'rgba(255,186,92,0)'); g.fillStyle = q; g.fillRect(w.x - 11, w.y - 10, 26, 26); }
      // sleeper's breath
      for (let i = 0; i < 3; i++) { const k = ((t * .28 + i / 3) % 1); g.fillStyle = `rgba(255,244,222,${.8 * Math.sin(k * Math.PI)})`; g.font = `800 ${7 + k * 6}px -apple-system, Roboto, sans-serif`; g.textAlign = 'left'; g.fillText('z', 92 + k * 16 + Math.sin(k * 6 + i) * 3, H - 46 - k * 26); }
      void mix;
    },
  };
};
