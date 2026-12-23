import { bird, clamp, fillRidge, keep, layer, lerp, mix, ridge, seeded, smooth, TAU, vertical, type MakePainter } from './engine';

type Limb = { x: number; y: number; ang: number; len: number; w: number; born: number; dur: number; kids: Limb[]; depth: number; sway: number };
type Leaf = { limb: Limb; at: number; ox: number; oy: number; s: number; a: number; born: number; c: number; w: number };

/**
 * A mango tree that really grows: the trunk rises, branches split off, leaves open along them, then blossom
 * and fruit. All of it leans in the wind.
 */
export const treePainter: MakePainter = (W, H, scale) => {
  const r = seeded(1234), gy = H - 38, limbs: Limb[] = [], leaves: Leaf[] = [], fruit: { limb: Limb; ox: number; born: number; s: number; w: number }[] = [];
  const grow = (depth: number, ang: number, len: number, w: number, born: number): Limb => {
    const dur = .13, l: Limb = { x: 0, y: 0, ang, len, w, born, dur, kids: [], depth, sway: r() * TAU }; limbs.push(l);
    if (depth < 6) { const n = depth === 0 ? 3 : r() < .35 ? 3 : 2; for (let i = 0; i < n; i++) { const sp = (i - (n - 1) / 2) * (depth === 0 ? .62 : .72) + (r() - .5) * .34; l.kids.push(grow(depth + 1, sp + (depth ? -Math.sign(0) : 0), len * (.7 + r() * .15), w * .66, born + dur * (.6 + r() * .16))); } }
    // Leaves open just behind each growing tip; the ones on young inner twigs drop as the crown takes over.
    if (depth >= 1) for (let i = 0; i < (depth === 6 ? 10 : depth >= 4 ? 6 : 9); i++) leaves.push({ limb: l, at: .3 + r() * .8, ox: (r() - .5) * 24, oy: (r() - .5) * 19, s: 6 + r() * 5, a: r() * TAU, born: born + dur * .55 + r() * .1, c: r(), w: r() * TAU });
    if (depth === 5 && r() < .24) fruit.push({ limb: l, ox: (r() - .5) * 10, born: .72 + r() * .25, s: 4.6 + r() * 1.6, w: r() * TAU });
    return l;
  };
  const root = grow(0, 0, 58, 15, -.14), bs = Math.min(scale, 2.5), wood = keep(W, H, bs), crown = [0, 1, 2, 3].map(() => keep(W, H, bs)), ripe = keep(W, H, bs);
  let lastP = -1, calm = 0;
  leaves.sort((a, b) => a.c - b.c);
  const greens = ['#24572F', '#2F6E38', '#3C8442', '#54A04C', '#7FBE55', '#B5D86A'];
  const leafImg = greens.map((c) => layer(16, 8, Math.min(scale * 1.5, 4), (g) => { g.fillStyle = c; g.beginPath(); g.moveTo(.5, 4); g.quadraticCurveTo(7, -1.6, 15.5, 4); g.quadraticCurveTo(7, 9.6, .5, 4); g.fill(); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = .5; g.beginPath(); g.moveTo(1, 4); g.lineTo(14, 4); g.stroke(); }));
  const h1 = ridge(4, 12, .015), h2 = ridge(9, 8, .022);
  const grass = Array.from({ length: 170 }, () => ({ x: r() * W, y: gy + 4 + r() * 34, h: 5 + r() * 10, w: r() * TAU, c: r() }));
  const birds = Array.from({ length: 4 }, (_, i) => ({ x: r() * W, y: 36 + r() * 46, s: 4 + r() * 2, v: 12 + r() * 8, f: i * 2 }));
  const cloud = Array.from({ length: 4 }, (_, i) => ({ x: i * 110 + r() * 40, y: 26 + r() * 50, s: .7 + r() * .7 }));
  return {
    paint(g, { t, dt, p, dark }) {
      g.fillStyle = dark ? vertical(g, 0, gy, '#23423F', '#5E7A5C', '#C9A766') : vertical(g, 0, gy, '#A9D8D3', '#DDEBCB', '#FBEDC2'); g.fillRect(0, 0, W, H);
      const sun = g.createRadialGradient(292, 58, 6, 292, 58, 90); sun.addColorStop(0, 'rgba(255,250,220,.95)'); sun.addColorStop(.2, 'rgba(255,238,180,.6)'); sun.addColorStop(1, 'rgba(255,238,180,0)'); g.fillStyle = sun; g.fillRect(190, 0, 170, 160);
      for (const c of cloud) { const x = ((c.x + t * 2.4 * c.s) % (W + 120)) - 60; g.fillStyle = dark ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.75)'; for (const [ox, oy, rr] of [[0, 0, 13], [14, 3, 10], [-14, 4, 9], [4, 6, 12]] as const) { g.beginPath(); g.ellipse(x + ox * c.s, c.y + oy * c.s, rr * c.s * 1.35, rr * c.s * .72, 0, 0, TAU); g.fill(); } }
      fillRidge(g, h1, gy - 20, W, H, dark ? '#4A6B52' : '#B7D3A0'); fillRidge(g, h2, gy - 6, W, H, dark ? '#365A40' : '#93BD7C');
      g.fillStyle = vertical(g, gy, H, dark ? '#2B4C31' : '#77A957', dark ? '#1B3523' : '#4F8640'); g.fillRect(0, gy + 3, W, H);
      const size = lerp(.5, 1.02, Math.pow(clamp(p * 1.02 + .02), .8)), gust = Math.sin(t * .7) * .5 + Math.sin(t * 1.9) * .25;
      g.fillStyle = 'rgba(20,50,20,.26)'; g.beginPath(); g.ellipse(W / 2 + 12, gy + 7, 14 + 96 * size * smooth(.1, .8, p), 4 + 9 * size, 0, 0, TAU); g.fill();

      // place every limb for this moment, then paint trunk to twig
      const place = (l: Limb, x: number, y: number, a: number) => {
        const k = smooth(l.born, l.born + l.dur, p + .02); (l as Limb & { k: number }).k = k; l.x = x; l.y = y;
        const aa = a + l.ang + (gust * .012 + Math.sin(t * 1.3 + l.sway) * .006) * (l.depth + 1); (l as Limb & { aa: number }).aa = aa;
        const ex = x + Math.sin(aa) * l.len * size * k, ey = y - Math.cos(aa) * l.len * size * k; (l as Limb & { ex: number }).ex = ex; (l as Limb & { ey: number }).ey = ey;
        for (const c of l.kids) place(c, ex, ey, aa * .86);
      };
      place(root, W / 2, gy + 5, 0);
      const limbsOn = (g: CanvasRenderingContext2D) => { g.lineCap = 'round';
      for (const l0 of limbs) { const l = l0 as Limb & { k: number; ex: number; ey: number }; if (l.k <= 0) continue; const w = Math.max(.7, l.w * size * (.35 + .65 * p) * (.5 + .5 * l.k)); g.strokeStyle = l.depth < 2 ? '#5A3B28' : '#6C4830'; g.lineWidth = w; g.beginPath(); g.moveTo(l.x, l.y); g.lineTo(l.ex, l.ey); g.stroke(); if (w > 3) { g.strokeStyle = 'rgba(214,160,110,.38)'; g.lineWidth = w * .24; g.beginPath(); g.moveTo(l.x + w * .24, l.y); g.lineTo(l.ex + w * .2, l.ey); g.stroke(); } } };
      // a seedling's first two leaves
      const sd = 1 - smooth(.06, .16, p); if (sd > 0) { const l = root as Limb & { ex: number; ey: number }; for (const s of [-1, 1]) { g.save(); g.translate(l.ex, l.ey); g.rotate(-Math.PI / 2 + s * .95 + gust * .05); g.globalAlpha = sd; g.drawImage(leafImg[4], 0, -5, 22, 11); g.restore(); } }
      const leavesOn = (g: CanvasRenderingContext2D, part: number) => leaves.forEach((f, n) => {
        if (part >= 0 && Math.floor((n / leaves.length) * 4) !== part) return;
        const l = f.limb as Limb & { k: number; ex: number; ey: number }; const drop = l.depth < 4 ? 1 - smooth(l.born + .3, l.born + .46, p) : 1, k = smooth(f.born, f.born + .08, p + .02) * drop; if (k <= 0 || l.k < .3) return;
        const x = lerp(l.x, l.ex, f.at) + f.ox * size * k, y = lerp(l.y, l.ey, f.at) + f.oy * size * k, s = f.s * size * k * 1.7;
        g.save(); g.translate(x, y); g.rotate(f.a + Math.sin(t * 2.2 + f.w) * .12 + gust * .08); g.drawImage(leafImg[Math.min(5, Math.floor(f.c * 5 + (y < gy - 150 * size ? .9 : 0)))], 0, -s * .25, s, s * .5); g.restore();
      });
      const fruitOn = (g: CanvasRenderingContext2D) => { for (const f of fruit) {
        const k = smooth(f.born, f.born + .06, p + .01); if (k <= 0) continue; const l = f.limb as Limb & { ex: number; ey: number }; const sw = Math.sin(t * 1.6 + f.w) * .1 + gust * .08, x = l.ex + f.ox * size, y = l.ey + 5, s = f.s * k * size * 1.25;
        g.save(); g.translate(x, y); g.rotate(sw); g.strokeStyle = '#4F6B33'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -4); g.lineTo(0, 5); g.stroke(); const q = g.createRadialGradient(-s * .3, 5 + s * .5, 0, 0, 5 + s, s * 1.8); q.addColorStop(0, '#FFE98A'); q.addColorStop(.55, '#FFB52E'); q.addColorStop(1, '#D9541E'); g.fillStyle = q; g.beginPath(); g.ellipse(0, 5 + s, s * .82, s * 1.12, .25, 0, TAU); g.fill(); g.restore();
      } };
      // While it grows every leaf is drawn; once grown, the crown is a few finished pictures leaning in the wind.
      calm = Math.abs(p - lastP) < 1e-6 ? calm + 1 : 0; lastP = p; const key = p.toFixed(4);
      if (calm < 2) { limbsOn(g); leavesOn(g, -1); fruitOn(g); }
      else {
        const lean = (cv: HTMLCanvasElement, a: number, sx = 0) => { g.save(); g.translate(W / 2, gy + 5); g.rotate(a); g.transform(1, 0, sx, 1, 0, 0); g.drawImage(cv, -W / 2, -(gy + 5), W, H); g.restore(); };
        const base = gust * .008 + Math.sin(t * 1.3) * .003;
        lean(wood(key, limbsOn), base * .6);
        crown.forEach((c, i) => lean(c(key, (q) => leavesOn(q, i)), base + Math.sin(t * (1.1 + i * .23) + i * 1.7) * .0045, -gust * .006 * (i + 1)));
        lean(ripe(key, fruitOn), base + Math.sin(t * 1.5) * .003);
      }
      for (const b of grass) { const a = Math.sin(t * 1.8 + b.w + b.x * .03) * 2 + gust * 1.6; g.strokeStyle = b.c < .5 ? (dark ? '#4B7A44' : '#8FC262') : (dark ? '#2E5A33' : '#5F9A45'); g.lineWidth = 1.1; g.beginPath(); g.moveTo(b.x, b.y); g.quadraticCurveTo(b.x, b.y - b.h * .6, b.x + a, b.y - b.h); g.stroke(); }
      const fly = smooth(.6, .8, p); if (fly) { g.globalAlpha = fly; for (const b of birds) { b.x += b.v * dt; if (b.x > W + 16) b.x = -16; bird(g, b.x, b.y + Math.sin(t + b.f) * 4, b.s, Math.sin(t * 8 + b.f), '#4A3A32'); } g.globalAlpha = 1; }
    },
  };
};

/**
 * A lotus opening on still water. Three rings of petals lift and spread with the group's progress; the pond
 * mirrors it, and rings run out where a finger touches.
 */
export const lotusPainter: MakePainter = (W, H, scale) => {
  const wy = H * .66, cx = W / 2, r = seeded(77), sc = Math.min(scale * 1.4, 4);
  const petal = (c0: string, c1: string, c2: string) => layer(60, 110, sc, (g) => {
    const q = g.createLinearGradient(0, 108, 0, 4); q.addColorStop(0, c0); q.addColorStop(.42, c1); q.addColorStop(1, c2);
    g.beginPath(); g.moveTo(30, 108); g.bezierCurveTo(2, 84, 2, 38, 30, 3); g.bezierCurveTo(58, 38, 58, 84, 30, 108); g.fillStyle = q; g.fill(); g.save(); g.clip();
    g.strokeStyle = 'rgba(178,40,100,.16)'; g.lineWidth = .9; for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(30, 108); g.quadraticCurveTo(30 + i * 8.5, 60, 30 + i * 1.6, 6); g.stroke(); }
    const hl = g.createLinearGradient(0, 0, 60, 0); hl.addColorStop(0, 'rgba(255,255,255,.42)'); hl.addColorStop(.36, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(120,20,70,.2)'); g.fillStyle = hl; g.fillRect(0, 0, 60, 110); g.restore();
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = .8; g.stroke();
  });
  const imgs = [petal('#FFF3DC', '#FFD3DF', '#EE6E9E'), petal('#FFF0DA', '#FFC2D5', '#E4558C'), petal('#FBE7C8', '#F9A9C6', '#CF3E78')];
  // back to front: [ring, spread −1…1, height]
  const set: { ring: number; a: number; back: boolean }[] = [];
  for (const [ring, n] of [[2, 9], [1, 7], [0, 5]] as const) for (let i = 0; i < n; i++) set.push({ ring, a: (i / (n - 1)) * 2 - 1, back: true });
  for (const [ring, n] of [[0, 4], [1, 6], [2, 6]] as const) for (let i = 0; i < n; i++) set.push({ ring, a: ((i + .5) / n) * 2 - 1, back: false });
  const pads = [[60, 34, 40, 11], [306, 30, 46, 12], [118, 70, 34, 9], [252, 76, 42, 11], [20, 84, 38, 10], [338, 88, 30, 8]];
  const rings: { x: number; y: number; k: number }[] = []; let next = 1; const motes = Array.from({ length: 26 }, () => ({ x: r() * W, y: r() * wy, s: .8 + r() * 1.6, v: 3 + r() * 6, w: r() * TAU }));
  const FS = Math.min(scale, 2.5), whole = keep(W, H, FS);
  const flower = (g: CanvasRenderingContext2D, p: number, t: number, front: boolean) => {
    for (const s of set) {
      if (s.back === front) continue;
      const open = Math.pow(clamp((p - (2 - s.ring) * .1) / (.8 + (2 - s.ring) * .1)), 1.15), breath = Math.sin(t * .9 + s.ring) * .012;
      const spread = [30, 58, 84][s.ring] * Math.PI / 180, rest = [5, 9, 13][s.ring] * Math.PI / 180;
      const ang = s.a * (lerp(rest, spread, open) + breath), len = ([92, 88, 80][s.ring] * lerp(.82, 1, open)) * (s.back ? 1 : lerp(.96, .62, open)), w = lerp(30, [40, 42, 44][s.ring], open);
      g.save(); g.translate(cx + s.a * open * [4, 9, 14][s.ring], s.back ? -4 : 2); g.rotate(ang * (s.back ? 1 : 1.05)); g.drawImage(imgs[s.ring], -w / 2, -len, w, len * 1.02); g.restore();
    }
  };
  const heart = (g: CanvasRenderingContext2D, p: number) => { const h = smooth(.5, .95, p); if (h > 0) { const y = -34; const q = g.createRadialGradient(cx, y, 0, cx, y, 58); q.addColorStop(0, `rgba(255,226,130,${.75 * h})`); q.addColorStop(1, 'rgba(255,226,130,0)'); g.fillStyle = q; g.fillRect(cx - 58, y - 58, 116, 116); for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, l = 15 + (i % 3) * 2; g.strokeStyle = '#F3B63A'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(cx + Math.cos(a) * 7, y + Math.sin(a) * 3); g.lineTo(cx + Math.cos(a) * l * h, y + Math.sin(a) * l * .5 * h - 5 * h); g.stroke(); } g.fillStyle = '#C9A23A'; g.beginPath(); g.ellipse(cx, y, 11 * h, 5.4 * h, 0, 0, TAU); g.fill(); g.fillStyle = '#EAD27A'; for (let i = 0; i < 7; i++) { const a = (i / 6) * TAU; g.beginPath(); g.arc(cx + (i < 6 ? Math.cos(a) * 6 * h : 0), y + (i < 6 ? Math.sin(a) * 2.8 * h : 0), 1.2 * h, 0, TAU); g.fill(); } } };
  return {
    touch(kind, x, y) { if (kind !== 'up' && y > wy - 8) rings.push({ x, y, k: 0 }); if (rings.length > 14) rings.shift(); },
    paint(g, { t, dt, p, dark }) {
      g.fillStyle = dark ? vertical(g, 0, wy, '#3A2347', '#8A4A68', '#D98E78') : vertical(g, 0, wy, '#F7C9B0', '#FBDDC2', '#FFF0D6'); g.fillRect(0, 0, W, wy + 1);
      const s0 = g.createRadialGradient(cx, wy - 66, 0, cx, wy - 66, 180); s0.addColorStop(0, `rgba(255,248,226,${.55 + .4 * p})`); s0.addColorStop(1, 'rgba(255,240,214,0)'); g.fillStyle = s0; g.fillRect(0, 0, W, wy);
      // far bank and reeds in the haze
      g.fillStyle = dark ? 'rgba(70,40,70,.6)' : 'rgba(214,160,140,.5)'; g.beginPath(); g.moveTo(0, wy); for (let x = 0; x <= W; x += 6) g.lineTo(x, wy - 10 - 7 * Math.sin(x * .021) - 4 * Math.sin(x * .07)); g.lineTo(W, wy); g.fill();
      g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const x = i < 13 ? i * 6 - 4 : W - (i - 13) * 6 + 4, h = 34 + ((i * 37) % 40), a = Math.sin(t * .8 + i) * 3; g.strokeStyle = dark ? 'rgba(46,30,56,.85)' : 'rgba(140,110,86,.55)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, wy + 2); g.quadraticCurveTo(x, wy - h * .6, x + a, wy - h); g.stroke(); if (i % 3 === 0) { g.lineWidth = 4; g.beginPath(); g.moveTo(x + a * .8, wy - h + 2); g.lineTo(x + a, wy - h - 9); g.stroke(); } }
      // pond
      g.fillStyle = dark ? vertical(g, wy, H, '#8A5468', '#2A2A48') : vertical(g, wy, H, '#F6D9C0', '#7FB6AE', '#3E8580'); g.fillRect(0, wy, W, H - wy);
      // the whole flower is one picture, painted again only while it opens; it then breathes by stretching a little
      const bloom = whole(p.toFixed(4), (q) => { q.translate(0, wy + 2); flower(q, p, 0, false); heart(q, p); flower(q, p, 0, true); }), br = 1 + Math.sin(t * .9) * .009;
      const show = (q: CanvasRenderingContext2D) => { q.translate(cx, wy + 4); q.scale(br, 2 - br); q.drawImage(bloom, -cx, -(wy + 4), W, H); };
      // mirror image, broken by the ripple of the water
      g.save(); g.globalAlpha = .55; for (let i = 0; i < 18; i++) { const y = wy + i * 6, top = 2 * wy + 10 - (y + 6.2); if (top < 0) break; g.save(); g.beginPath(); g.rect(0, y, W, 6.2); g.clip(); g.translate(Math.sin(t * 1.5 + i * .8) * (1 + i * .28), wy * 2 + 10); g.scale(1, -1); g.drawImage(bloom, 0, 0, W, H); g.restore(); } g.restore();
      next -= dt; if (next < 0) { rings.push({ x: 40 + r() * (W - 80), y: wy + 26 + r() * (H - wy - 34), k: 0 }); next = 2.2 + r() * 2.4; }
      for (let i = rings.length - 1; i >= 0; i--) { const q = rings[i]; q.k += dt * .42; if (q.k > 1) { rings.splice(i, 1); continue; } for (const o of [0, .22]) { const k = q.k - o; if (k <= 0) continue; g.strokeStyle = `rgba(255,255,255,${.55 * (1 - k)})`; g.lineWidth = 1.3; g.beginPath(); g.ellipse(q.x, q.y, 6 + k * 56, (6 + k * 56) * .26, 0, 0, TAU); g.stroke(); } }
      // lily pads
      for (const [x, dy, a, b] of pads) { const y = wy + dy + Math.sin(t * .9 + x) * .8; g.fillStyle = 'rgba(16,60,56,.28)'; g.beginPath(); g.ellipse(x + 2, y + 3, a, b, 0, 0, TAU); g.fill(); g.fillStyle = vertical(g, y - b, y + b, dark ? '#4E8A5A' : '#86BE72', dark ? '#24563A' : '#3E8A4E'); g.beginPath(); g.ellipse(x, y, a, b, 0, .22, TAU - .12); g.lineTo(x, y); g.fill(); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = .8; for (let i = 0; i < 9; i++) { const q = .4 + i * .66; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * a * .9, y + Math.sin(q) * b * .9); g.stroke(); } }
      // under-leaf, flower, heart
      g.fillStyle = 'rgba(16,60,56,.3)'; g.beginPath(); g.ellipse(cx, wy + 5, 40 + 44 * p, 8, 0, 0, TAU); g.fill();
      g.save(); g.translate(0, Math.sin(t * .9) * 1.2); show(g); g.restore();
      for (const m of motes) { m.y -= m.v * dt; m.x += Math.sin(t * .7 + m.w) * .12; if (m.y < -4) { m.y = wy; m.x = r() * W; } g.fillStyle = `rgba(255,236,176,${(.25 + .5 * p) * (.5 + .5 * Math.sin(t * 2 + m.w))})`; g.beginPath(); g.arc(m.x, m.y, m.s, 0, TAU); g.fill(); }
      void mix;
    },
  };
};
