import { clamp, fillRidge, layer, lerp, ridge, seeded, smooth, TAU, vertical, type MakePainter } from './engine';

/**
 * Basant: phones down, kites up. Every bit of progress puts another kite in the sky; each one flies on its own
 * string from the rooftops, dipping and tugging in the wind.
 */
export const kitesPainter: MakePainter = (W, H, scale) => {
  const N = 24, r = seeded(99), base = H - 44;
  const COL = [['#E9502B', '#FFD24A'], ['#F5A524', '#B3261E'], ['#D93A72', '#FFE3B0'], ['#1B8F86', '#FFD24A'], ['#7A3FB0', '#FFB45C'], ['#FFF4DC', '#D9481F'], ['#B5CC3A', '#8A2E5C']];
  const face = COL.map(([a, b], i) => layer(60, 78, Math.min(scale * 1.3, 3.6), (g) => {
    g.translate(30, 32); const p = () => { g.beginPath(); g.moveTo(0, -29); g.lineTo(27, 0); g.lineTo(0, 29); g.lineTo(-27, 0); g.closePath(); };
    p(); g.fillStyle = a; g.fill(); g.save(); p(); g.clip(); g.fillStyle = b;
    if (i % 4 === 0) { g.beginPath(); g.arc(0, -2, 11, 0, TAU); g.fill(); } else if (i % 4 === 1) { g.fillRect(-30, -5, 60, 10); } else if (i % 4 === 2) { g.beginPath(); g.moveTo(0, -30); g.lineTo(28, 0); g.lineTo(0, 0); g.moveTo(0, 30); g.lineTo(-28, 0); g.lineTo(0, 0); g.fill(); } else { g.beginPath(); g.moveTo(-14, 0); g.lineTo(0, -15); g.lineTo(14, 0); g.lineTo(0, 15); g.fill(); }
    const s = g.createLinearGradient(-27, 0, 27, 0); s.addColorStop(0, 'rgba(255,255,255,.3)'); s.addColorStop(.5, 'rgba(255,255,255,0)'); s.addColorStop(1, 'rgba(60,0,20,.22)'); g.fillStyle = s; g.fillRect(-30, -30, 60, 60); g.restore();
    g.strokeStyle = 'rgba(80,30,20,.55)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -29); g.lineTo(0, 29); g.moveTo(-27, 0); g.quadraticCurveTo(0, -17, 27, 0); g.stroke();
    g.fillStyle = b; g.beginPath(); g.moveTo(0, 27); g.lineTo(7, 41); g.lineTo(-7, 41); g.closePath(); g.fill();
  }));
  const kites = Array.from({ length: N }, (_, i) => { const d = r(), x = 26 + ((i * 190.7) % (W - 52)); return { hx: clamp(x * .8 + 36 + (r() - .5) * 90, 14, W - 14), x, y: 24 + ((i * 78.3) % 150) + r() * 10, s: lerp(.34, .86, d), d, w: r() * TAU, v: .5 + r() * .6, c: i % COL.length, born: i === 0 ? 0 : i / N }; }).sort((a, b) => a.d - b.d);
  const roofs = layer(W, H, Math.min(scale, 2.4), (g) => {
    const q = seeded(3); const block = (y: number, hMin: number, hMax: number, cols: string[]) => { let x = -8; while (x < W) { const w = 34 + q() * 44, h = hMin + q() * (hMax - hMin), c = cols[Math.floor(q() * cols.length)]; g.fillStyle = c; g.fillRect(x, y - h, w, h + 80); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y - h, w, 2.4); g.fillStyle = 'rgba(80,30,20,.22)'; for (let k = 0; k < 3; k++) if (q() < .7) g.fillRect(x + 6 + k * 13, y - h + 9, 6, 8); g.fillStyle = 'rgba(80,30,20,.12)'; g.fillRect(x + w - 5, y - h, 5, h + 80); x += w; } };
    block(base + 4, 22, 46, ['#E8B896', '#DFA688', '#EFC9A4', '#D9A79A']); block(base + 30, 18, 40, ['#C96F4C', '#D98A5C', '#B85C48', '#E0A06A']);
  });
  const folk = [40, 96, 170, 236, 312].map((x, i) => ({ x, y: H - 27 - (i % 2) * 7, c: ['#1B8F86', '#D93A72', '#F5A524', '#7A3FB0', '#E9502B'][i] }));
  const h = ridge(5, 9, .02), clouds = Array.from({ length: 5 }, () => ({ x: r() * W, y: 24 + r() * 90, s: .6 + r() }));
  return {
    paint(g, { t, p, dark }) {
      g.fillStyle = dark ? vertical(g, 0, H, '#40304E', '#A65D5E', '#F0A868') : vertical(g, 0, H, '#8CCFD0', '#D7E9CF', '#FFE9B8'); g.fillRect(0, 0, W, H);
      const s = g.createRadialGradient(62, 52, 6, 62, 52, 110); s.addColorStop(0, 'rgba(255,252,226,1)'); s.addColorStop(.18, 'rgba(255,241,186,.7)'); s.addColorStop(1, 'rgba(255,241,186,0)'); g.fillStyle = s; g.fillRect(0, 0, 200, 200);
      for (const c of clouds) { const x = ((c.x + t * 3 * c.s) % (W + 140)) - 70; g.fillStyle = `rgba(255,255,255,${dark ? .13 : .6})`; for (const [ox, oy, rr] of [[0, 0, 15], [17, 4, 11], [-16, 4, 10]] as const) { g.beginPath(); g.ellipse(x + ox * c.s, c.y + oy * c.s, rr * c.s * 1.5, rr * c.s * .62, 0, 0, TAU); g.fill(); } }
      fillRidge(g, h, base - 24, W, H, dark ? '#7A4C5C' : '#C5D3A8');
      const gust = Math.sin(t * .6) + .5 * Math.sin(t * 1.7);
      const drawKite = (k: typeof kites[number]) => {
        const up = smooth(k.born - .001, k.born + .1, p + .012); if (up <= 0) return;
        const hand = { x: k.hx, y: base + 2 - k.d * -6 };
        const x = lerp(hand.x, k.x, up) + (Math.sin(t * k.v + k.w) * 9 + gust * 5) * up * (.5 + k.s), y = lerp(hand.y, k.y, up) + Math.sin(t * k.v * 1.6 + k.w * 2) * 6 * up;
        const rot = Math.sin(t * k.v * 1.3 + k.w) * .22 + gust * .05 + (x - hand.x) * .0012;
        // string: a slack curve down to the roof
        g.strokeStyle = dark ? 'rgba(255,240,220,.4)' : 'rgba(110,60,40,.38)'; g.lineWidth = .6 + k.s * .5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(lerp(x, hand.x, .45) + 8, lerp(y, hand.y, .62) + 14, hand.x, hand.y); g.stroke();
        const sz = 46 * k.s * clamp(up * 1.4); g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = clamp(.55 + k.s * .7); g.drawImage(face[k.c], -sz / 2, -sz * .53, sz, sz * 1.3); g.restore();
      };
      for (const k of kites) if (k.d < .45) drawKite(k);
      g.drawImage(roofs, 0, 0, W, H);
      for (const f of folk) { const a = Math.sin(t * 2.2 + f.x) * .16; g.fillStyle = f.c; g.beginPath(); g.roundRect(f.x - 4, f.y - 12, 8, 15, 3); g.fill(); g.fillStyle = '#8A5A3E'; g.beginPath(); g.arc(f.x, f.y - 16, 3.6, 0, TAU); g.fill(); g.strokeStyle = '#8A5A3E'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(f.x + 2, f.y - 9); g.lineTo(f.x + 8 + a * 10, f.y - 17 + a * 14); g.moveTo(f.x - 2, f.y - 9); g.lineTo(f.x + 5 + a * 8, f.y - 14 - a * 8); g.stroke(); }
      for (const k of kites) if (k.d >= .45) drawKite(k);
    },
  };
};
export const KITES = 24;
