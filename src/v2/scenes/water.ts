import { clamp, lerp, seeded, TAU, vertical, type MakePainter } from './engine';

/**
 * A big glass jar of water. The surface is a row of springs, so it slops and settles like real water:
 * it surges as it fills, drops fall in now and then, and a finger stirs it.
 */
export const waterPainter: MakePainter = (W, H) => {
  const N = 90, y0 = new Float32Array(N), v = new Float32Array(N);
  const cx = W / 2, top = 34, bot = H - 26, half = 84;
  const wallL = cx - half, wallR = cx + half;
  const r = seeded(7);
  const bubbles = Array.from({ length: 22 }, () => ({ x: lerp(wallL + 12, wallR - 12, r()), k: r(), s: .8 + r() * 2.2, sp: .05 + r() * .09, w: r() * TAU }));
  const drops: { x: number; y: number; v: number }[] = [];
  const splash: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  let lastP = 0, nextDrop = 1.4, hand: { x: number; y: number } | null = null, acc = 0;
  const push = (x: number, f: number, width = 4) => {
    const c = ((x - wallL) / (wallR - wallL)) * (N - 1);
    for (let i = 0; i < N; i++) { const d = (i - c) / width; v[i] += f * Math.exp(-d * d); }
  };
  const body = (g: CanvasRenderingContext2D, inset = 0) => {      // the jar's inside outline
    const l = wallL + inset, rr = wallR - inset, b = bot - inset, c = 30 - inset * .6, sh = 24;
    g.beginPath(); g.moveTo(l + 20, top); g.bezierCurveTo(l + 20, top + sh * .7, l, top + sh * .6, l, top + sh * 1.8);
    g.lineTo(l, b - c); g.quadraticCurveTo(l, b, l + c, b); g.lineTo(rr - c, b); g.quadraticCurveTo(rr, b, rr, b - c);
    g.lineTo(rr, top + sh * 1.8); g.bezierCurveTo(rr, top + sh * .6, rr - 20, top + sh * .7, rr - 20, top); g.closePath();
  };
  return {
    touch(kind, x, y) {
      if (kind === 'up') { hand = null; return; }
      if (hand) push(x, clamp((y - hand.y) * 6 + (x - hand.x) * 3, -60, 60), 6); else push(x, 70, 6);
      hand = { x, y };
    },
    paint(g, { t, dt, p, dark }) {
      const full = bot - 6, brim = top + 44, level = lerp(full, brim, p);
      // surge while filling
      if (dt) { const dp = p - lastP; if (dp > 0) push(cx + Math.sin(t * 5) * 50, dp * 1500, 9); lastP = p; }
      acc += dt;
      while (acc > 1 / 120) {
        acc -= 1 / 120;
        for (let i = 0; i < N; i++) v[i] += (-y0[i] * 60 - v[i] * 1.5 + ((y0[i - 1] ?? y0[i]) + (y0[i + 1] ?? y0[i]) - 2 * y0[i]) * 5200) / 120;
        for (let i = 0; i < N; i++) y0[i] = clamp(y0[i] + v[i] / 120, -26, 26);
      }
      const surf = (x: number) => { const c = clamp((x - wallL) / (wallR - wallL)) * (N - 1), i = Math.floor(c), f = c - i; return level + lerp(y0[i], y0[Math.min(N - 1, i + 1)], f) + Math.sin(x * .05 + t * 1.6) * 1.5 * Math.min(1, p * 8); };

      // room: a soft wall and a table, tinted by the light through the water
      g.fillStyle = dark ? vertical(g, 0, H, '#15302F', '#0F2423') : vertical(g, 0, H, '#DDF1EC', '#BFE3DC'); g.fillRect(0, 0, W, H);
      const beam = g.createLinearGradient(0, 0, W, H); beam.addColorStop(0, `rgba(255,255,255,${dark ? .05 : .55})`); beam.addColorStop(.5, 'rgba(255,255,255,0)');
      g.fillStyle = beam; g.beginPath(); g.moveTo(-20, 0); g.lineTo(130, 0); g.lineTo(330, H); g.lineTo(90, H); g.fill();
      g.fillStyle = dark ? '#0B1C1B' : '#A6D3CA'; g.fillRect(0, bot - 4, W, H);
      // caustic light on the table
      g.save(); g.translate(cx + 26, bot + 9); g.scale(1, .16);
      const ca = g.createRadialGradient(0, 0, 8, 0, 0, 120); ca.addColorStop(0, `rgba(190,255,246,${(dark ? .3 : .75) * p})`); ca.addColorStop(1, 'rgba(190,255,246,0)');
      g.fillStyle = ca; g.beginPath(); g.arc(0, 0, 120, 0, TAU); g.fill();
      g.fillStyle = 'rgba(4,46,44,.28)'; g.beginPath(); g.ellipse(-26, 2, 92, 58, 0, 0, TAU); g.fill(); g.restore();

      // glass behind
      body(g); g.fillStyle = dark ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.38)'; g.fill();
      g.save(); body(g, 3.5); g.clip();
      if (p > .002) {
        // back of the surface, a little higher: gives the water its depth
        g.beginPath(); g.moveTo(wallL, H); for (let x = wallL; x <= wallR; x += 3) g.lineTo(x, surf(wallL + wallR - x) - 5 - Math.sin(((x - wallL) / (wallR - wallL)) * Math.PI) * 5);
        g.lineTo(wallR, H); g.fillStyle = '#8FE0DA'; g.fill();
        // body of water
        g.beginPath(); g.moveTo(wallL, H); for (let x = wallL; x <= wallR; x += 2) g.lineTo(x, surf(x)); g.lineTo(wallR, H);
        g.fillStyle = vertical(g, level, bot, '#3FBFB9', '#18918F', '#0B5F63'); g.fill();
        // light shafts inside
        g.save(); g.clip(); g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) {
          const x = wallL + 26 + i * 54 + Math.sin(t * .35 + i * 1.7) * 14, wd = 20 + 7 * Math.sin(t * .5 + i * 2), a = .11 + .05 * Math.sin(t * .8 + i * 2.4);
          // nested slices, so the edges of the light are soft
          for (let k = 0; k < 6; k++) { const o = (k / 6) * wd * .5; const q = g.createLinearGradient(0, level, 0, lerp(level, bot, .85)); q.addColorStop(0, `rgba(170,250,236,${a * .32})`); q.addColorStop(1, 'rgba(170,250,236,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(x + o, level - 10); g.lineTo(x + wd - o, level - 10); g.lineTo(x + wd * 1.7 + 34 - o * 1.7, bot); g.lineTo(x + 34 + o * 1.7, bot); g.fill(); }
        }
        const side = g.createLinearGradient(wallL, 0, wallR, 0); side.addColorStop(0, 'rgba(210,255,248,.22)'); side.addColorStop(.14, 'rgba(210,255,248,0)'); side.addColorStop(.9, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(180,250,240,.18)'); g.fillStyle = side; g.fillRect(wallL, level - 12, wallR - wallL, bot - level + 12);
        g.globalCompositeOperation = 'source-over';
        for (const b of bubbles) {
          b.k += b.sp * dt; if (b.k > 1) { b.k = 0; b.x = lerp(wallL + 12, wallR - 12, r()); }
          const y = lerp(bot - 6, level + 3, b.k), x = b.x + Math.sin(t * 2 + b.w) * 3; if (y < level + 4) continue;
          g.strokeStyle = 'rgba(230,255,250,.65)'; g.lineWidth = .8; g.beginPath(); g.arc(x, y, b.s, 0, TAU); g.stroke();
          g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(x - b.s * .5, y - b.s * .6, b.s * .45, b.s * .45);
        }
        g.restore();
        // bright edge of the surface
        g.beginPath(); for (let x = wallL; x <= wallR; x += 2) g.lineTo(x, surf(x)); g.strokeStyle = 'rgba(236,255,251,.9)'; g.lineWidth = 1.6; g.stroke();
      }
      // drops falling in
      nextDrop -= dt; if (nextDrop < 0) { drops.push({ x: cx + (r() - .5) * 60, y: -8, v: 40 }); nextDrop = 1.6 + r() * 1.8; }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i]; d.v += 620 * dt; d.y += d.v * dt;
        if (d.y > surf(d.x)) { push(d.x, 95, 2.4); for (let j = 0; j < 7; j++) splash.push({ x: d.x, y: surf(d.x) - 2, vx: (r() - .5) * 70, vy: -50 - r() * 70, life: 1 }); drops.splice(i, 1); }
      }
      for (let i = splash.length - 1; i >= 0; i--) { const s = splash[i]; s.vy += 420 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * 1.7; if (s.life < 0 || s.y > surf(s.x) + 2) { splash.splice(i, 1); continue; } g.fillStyle = `rgba(150,232,224,${s.life})`; g.beginPath(); g.arc(s.x, s.y, 1.5, 0, TAU); g.fill(); }
      g.restore();
      for (const d of drops) { g.fillStyle = '#4FC7C0'; g.beginPath(); g.moveTo(d.x, d.y - 8); g.bezierCurveTo(d.x + 5, d.y, d.x + 4, d.y + 5, d.x, d.y + 5); g.bezierCurveTo(d.x - 4, d.y + 5, d.x - 5, d.y, d.x, d.y - 8); g.fill(); }

      // glass in front: rim, edges, two long highlights and quarter marks
      body(g); g.strokeStyle = dark ? 'rgba(220,255,250,.5)' : 'rgba(255,255,255,.95)'; g.lineWidth = 3; g.stroke();
      body(g, 2); g.strokeStyle = 'rgba(8,80,78,.22)'; g.lineWidth = 1; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(wallL + 13, top + 66); g.lineTo(wallL + 13, bot - 62); g.stroke();
      g.lineWidth = 2.5; g.beginPath(); g.moveTo(wallL + 22, top + 78); g.lineTo(wallL + 22, bot - 110); g.moveTo(wallR - 11, top + 90); g.lineTo(wallR - 11, bot - 44); g.stroke();
      g.fillStyle = dark ? '#2A5552' : '#F4FFFC'; g.beginPath(); g.roundRect(cx - half + 12, top - 9, half * 2 - 24, 10, 5); g.fill(); g.strokeStyle = 'rgba(8,80,78,.2)'; g.lineWidth = 1; g.stroke();
      g.textAlign = 'left'; g.font = '700 10px -apple-system, Roboto, sans-serif';
      for (const m of [.25, .5, .75, 1]) { const y = lerp(full, brim, m), on = p >= m - .001; g.fillStyle = dark ? `rgba(214,247,240,${on ? .95 : .4})` : `rgba(6,60,58,${on ? .95 : .42})`; g.fillRect(wallR + 8, y - .75, m === 1 ? 12 : 7, 1.5); g.fillText(m === 1 ? 'Full' : m === .5 ? 'Half' : m === .25 ? '¼' : '¾', wallR + (m === 1 ? 24 : 19), y + 3.5); }
    },
  };
};
