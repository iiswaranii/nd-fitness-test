import { clamp, fillRidge, layer, lerp, mix, ramp, ridge, seeded, smooth, TAU, vertical, type MakePainter } from './engine';

/** Heights along the climb, in metres: a made-up Himalayan peak with four camps. */
export const SUMMIT = 6100, BASE = 1800;
export const heightAt = (p: number) => Math.round((BASE + (SUMMIT - BASE) * clamp(p)) / 10) * 10;

/**
 * The climb. One tall mountain is painted once, from deodar forest to the snow summit; the camera rises
 * with the group, clouds drift past at their own depth, and the rope line shows the way they came.
 */
export const climbPainter: MakePainter = (W, H, scale) => {
  const TH = 1120;                                   // the whole mountain, in scene units
  const sumX = 196, sumY = 118;
  const r = seeded(42);
  // Mountain face: the outline from the summit down each side
  const edge = (seed: number, dir: 1 | -1) => {
    const q = seeded(seed), pts: [number, number][] = [[sumX, sumY]]; let x = sumX, y = sumY;
    while (y < TH + 40) { const s = 16 + q() * 26; y += s; x += dir * s * (.42 + q() * .62) * (q() < .14 ? -.12 : 1); pts.push([x, y]); }
    return pts;
  };
  const L = edge(5, -1), R = edge(9, 1);
  // The spine: where the sunlit side meets the shaded one
  const S: [number, number][] = [[sumX, sumY]]; { const q = seeded(21); let x = sumX, y = sumY; while (y < TH + 40) { const s = 14 + q() * 24; y += s; x += (q() - .47) * s * 1.1; S.push([x, y]); } }
  const at = (e: [number, number][], y: number) => { for (let i = 1; i < e.length; i++) if (e[i][1] >= y) { const [a, b] = [e[i - 1], e[i]]; return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1] || 1)); } return e[e.length - 1][0]; };
  // Way up: switchbacks that tighten near the top
  const way: [number, number][] = []; { const n = 15; for (let i = 0; i <= n; i++) { const k = i / n, y = lerp(TH - 120, sumY - 1, 1 - Math.pow(1 - k, 1.05)); const l = clamp(at(L, y) + 22, 54, W), rr = clamp(at(R, y) - 22, 0, W - 96); way.push(i === n ? [sumX, sumY - 1] : [lerp(l, rr, i % 2 ? .8 : .2), y]); } }
  const seg = way.slice(1).map((q, i) => Math.hypot(q[0] - way[i][0], q[1] - way[i][1])), tot = seg.reduce((a, b) => a + b, 0);
  const on = (k: number): [number, number] => { let d = clamp(k) * tot; for (let i = 0; i < seg.length; i++) { if (d <= seg[i]) { const f = d / seg[i]; return [lerp(way[i][0], way[i + 1][0], f), lerp(way[i][1], way[i + 1][1], f)]; } d -= seg[i]; } return way[way.length - 1]; };

  const mount = layer(W, TH, Math.min(scale, 2.4), (g) => {
    const face = (a: [number, number][], b: [number, number][], fill: CanvasGradient) => { g.beginPath(); a.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); [...b].reverse().forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fillStyle = fill; g.fill(); };
    face(L, S, vertical(g, sumY, TH, '#FFFDF8', '#F4E3D2', '#C79A7E', '#8C6A5A', '#5B5548'));
    face(S, R, vertical(g, sumY, TH, '#C9CEDF', '#8F8CA8', '#6A5A6E', '#4A424C', '#33382F'));
    // spurs: smaller ridges standing in front of the face, each with a sunlit and a shaded side
    const HI: [number, string][] = [[0, '#FFF4E6'], [.35, '#EBC3A2'], [.65, '#B98468'], [1, '#6E6B52']], LO: [number, string][] = [[0, '#AEB2CE'], [.35, '#8A7C9C'], [.65, '#5F4A5C'], [1, '#374037']];
    const spur = (x0: number, y0: number, hgt: number, seed: number) => {
      const q = seeded(seed), k = (y0 - sumY) / (TH - sumY); const l: [number, number][] = [[x0, y0]], m: [number, number][] = [[x0, y0]], e: [number, number][] = [[x0, y0]];
      let a = x0, c = x0, d = x0; for (let y = y0; y < y0 + hgt;) { const st = 10 + q() * 18; y += st; a -= st * (.35 + q() * .75); c += (q() - .42) * st * .9; d += st * (.4 + q() * .8); l.push([a, y]); m.push([c, y]); e.push([d, y]); }
      const fade = (stops: [number, string][]) => { const f = g.createLinearGradient(0, y0, 0, y0 + hgt); f.addColorStop(0, ramp(stops, k)); f.addColorStop(.55, ramp(stops, k + .1, .85)); f.addColorStop(1, ramp(stops, k + .2, 0)); return f; };
      face(l, m, fade(HI)); face(m, e, fade(LO));
      if (y0 < sumY + 430) { // snow lying on the lit side
        g.beginPath(); g.moveTo(x0, y0); const dep = Math.min(l.length - 1, 5); for (let i = 1; i <= dep; i++) g.lineTo(l[i][0], l[i][1]); for (let i = dep; i >= 1; i--) g.lineTo(lerp(l[i][0], m[i][0], .55 + (i % 2) * .4), l[i][1] + (i % 2 ? 16 : -6)); g.closePath(); g.fillStyle = `rgba(255,255,255,${.92 - k * 1.2})`; g.fill(); }
      // gullies
      g.lineWidth = 1; for (let i = 2; i < m.length - 1; i += 2) { g.strokeStyle = 'rgba(60,34,44,.16)'; g.beginPath(); g.moveTo(m[i][0], m[i][1]); g.lineTo(lerp(m[i][0], l[i + 1][0], .7), l[i + 1][1] + 10); g.stroke(); g.strokeStyle = 'rgba(255,240,230,.12)'; g.beginPath(); g.moveTo(m[i][0], m[i][1]); g.lineTo(lerp(m[i][0], e[i + 1][0], .7), e[i + 1][1] + 10); g.stroke(); }
    };
    const snow = (a: [number, number][], b: [number, number][], col: string, depth: number, seed: number) => {
      const q = seeded(seed); g.beginPath(); g.moveTo(sumX, sumY); for (let y = sumY; y < sumY + depth; y += 6) g.lineTo(at(a, y), y);
      const yb = sumY + depth, x0 = at(a, yb), x1 = at(b, yb), n = Math.max(6, Math.round(Math.abs(x1 - x0) / 17));
      for (let i = 0; i <= n; i++) g.lineTo(lerp(x0, x1, i / n), yb + (i % 2 ? 1 : -1) * (6 + q() * 26));
      for (let y = yb; y > sumY; y -= 6) g.lineTo(at(b, y), y);
      g.closePath(); g.fillStyle = col; g.fill();
    };
    snow(L, S, 'rgba(255,255,255,.96)', 150, 3); snow(R, S, 'rgba(208,214,236,.95)', 120, 8);
    ([[112, 236, 190, 4], [286, 262, 210, 6], [196, 330, 200, 13], [66, 372, 230, 17], [324, 420, 230, 19], [150, 470, 240, 23], [252, 540, 250, 29], [44, 590, 250, 31], [178, 660, 250, 37], [330, 690, 240, 41], [96, 760, 230, 43], [262, 800, 220, 47]] as [number, number, number, number][]).forEach((q) => spur(...q));
    // foothills and deodar forest
    const f1 = ridge(3, 26, .02), f2 = ridge(8, 18, .03);
    fillRidge(g, f1, TH - 190, W, TH, vertical(g, TH - 220, TH, '#5C7A5B', '#31503C'));
    const tree = (x: number, y: number, s: number, c: string) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 4; i++) { const w = s * (.16 + i * .11), yy = y - s + i * s * .25; g.moveTo(x, yy - s * .06); g.lineTo(x + w, yy + s * .27); g.lineTo(x - w, yy + s * .27); g.closePath(); } g.fill(); };
    for (let i = 0; i < 70; i++) { const x = r() * W; tree(x, TH - 190 - f1(x) + 12 + r() * 40, 16 + r() * 12, r() < .5 ? '#2F5640' : '#3C6749'); }
    fillRidge(g, f2, TH - 96, W, TH, vertical(g, TH - 110, TH, '#2B4B39', '#1C3328'));
    for (let i = 0; i < 46; i++) { const x = r() * W; tree(x, TH - 96 - f2(x) + 10 + r() * 50, 30 + r() * 22, r() < .5 ? '#1F3D2E' : '#284B38'); }
  });
  const far = [ridge(12, 60, .012, .7), ridge(15, 44, .017, .7)];
  const cloud = (s: number) => layer(260, 90, 1.5, (g) => { const q = seeded(s); for (let i = 0; i < 26; i++) { const x = 40 + q() * 180, y = 46 + (q() - .5) * 30, rad = 16 + q() * 26; const c = g.createRadialGradient(x, y, 0, x, y, rad); c.addColorStop(0, 'rgba(255,255,255,.34)'); c.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = c; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); } });
  const puffs = [cloud(4), cloud(77), cloud(301)];
  const clouds = Array.from({ length: 11 }, (_, i) => ({ y: 250 + i * 66 + r() * 30, x: r() * W, k: 1.05 + r() * .5, v: 3 + r() * 6, img: puffs[i % 3], s: .8 + r() * .8, front: i % 2 === 0 }));
  const flakes = Array.from({ length: 46 }, () => ({ x: r() * W, y: r() * H, s: .7 + r() * 1.5, v: 14 + r() * 22 }));

  let prev = 0;
  return {
    paint(g, { t, dt, p, dark }) {
      const [mx, my] = on(p);
      const camY = clamp(my - H * .56, 0, TH - H), high = 1 - camY / (TH - H);
      const dusk = dark ? .28 : 0;
      g.fillStyle = vertical(g, 0, H, ramp([[0, '#F7D3A6'], [.5, '#F2B79A'], [1, '#7FA9C9']], high), ramp([[0, '#FBE7C6'], [.5, '#FBD9BE'], [1, '#F6D9C6']], high)); g.fillRect(0, 0, W, H);
      const sx = 74, sy = lerp(70, 96, high); const s = g.createRadialGradient(sx, sy, 4, sx, sy, 120); s.addColorStop(0, 'rgba(255,248,220,.95)'); s.addColorStop(.14, 'rgba(255,236,190,.55)'); s.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = s; g.fillRect(0, 0, W, H);
      // far ranges sink as we climb above them
      fillRidge(g, far[0], 190 + high * 90, W, H, mix('#C9A9A6', '#A9B7CC', high)); fillRidge(g, far[1], 228 + high * 110, W, H, mix('#A98A8C', '#8E9DB8', high));
      for (const c of clouds) { if (c.front) continue; const y = (c.y - camY) * .92; if (y < -80 || y > H + 60) continue; g.globalAlpha = .8; g.drawImage(c.img, ((c.x + t * c.v * .5) % (W + 260)) - 230, y, 260 * c.s, 90 * c.s); g.globalAlpha = 1; }
      g.drawImage(mount, 0, camY * (mount.height / TH), mount.width, H * (mount.height / TH), 0, 0, W, H);

      // rope line: behind us solid, ahead dotted
      const path = (a: number, b: number) => { g.beginPath(); const n = 80; for (let i = 0; i <= n; i++) { const [x, y] = on(lerp(a, b, i / n)); if (i) g.lineTo(x, y - camY); else g.moveTo(x, y - camY); } };
      g.lineJoin = 'round'; g.lineCap = 'round';
      path(p, 1); g.setLineDash([1, 7]); g.lineWidth = 2.4; g.strokeStyle = 'rgba(70,30,30,.55)'; g.stroke(); g.setLineDash([]);
      path(0, p); g.lineWidth = 5; g.strokeStyle = 'rgba(255,250,240,.85)'; g.stroke(); g.lineWidth = 2.6; g.strokeStyle = '#D9481F'; g.stroke();
      // camps at each quarter, lit once reached
      [.25, .5, .75].forEach((k) => {
        const [x, y0] = on(k), y = y0 - camY; if (y < -20 || y > H + 20) return; const got = p >= k;
        if (got) { const q = g.createRadialGradient(x, y - 5, 0, x, y - 5, 26); q.addColorStop(0, `rgba(255,190,90,${.5 + .12 * Math.sin(t * 5 + k * 9)})`); q.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = q; g.fillRect(x - 26, y - 31, 52, 52); }
        g.beginPath(); g.moveTo(x - 11, y + 2); g.lineTo(x, y - 13); g.lineTo(x + 11, y + 2); g.closePath(); g.fillStyle = got ? '#F2A33A' : 'rgba(255,255,255,.78)'; g.fill(); g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x + 11, y + 2); g.lineTo(x + 3, y + 2); g.closePath(); g.fillStyle = got ? '#C46A1B' : 'rgba(120,110,130,.6)'; g.fill();
      });
      // summit flag
      { const x = sumX, y = sumY - camY, up = p >= .999; if (y > -40) { g.strokeStyle = '#5A2A1C'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + 2); g.lineTo(x, y - 30); g.stroke(); g.beginPath(); g.moveTo(x, y - 30); for (let i = 0; i <= 8; i++) g.lineTo(x + i * 3, y - 30 + Math.sin(t * 5 - i * .8) * i * .28); for (let i = 8; i >= 0; i--) g.lineTo(x + i * 3, y - 16 + Math.sin(t * 5 - i * .8) * i * .28); g.closePath(); g.fillStyle = up ? '#F2A33A' : 'rgba(255,255,255,.85)'; g.fill(); } }
      // the group: three roped climbers, stepping while the picture opens
      const moving = smooth(0, .02, Math.abs(p - prev) * 10); prev = p;
      for (let i = 2; i >= 0; i--) {
        const [x, y0] = on(p - i * .013), y = y0 - camY, bob = Math.sin(t * (moving > .1 ? 9 : 2) + i) * (moving > .1 ? 1.1 : .35);
        const col = ['#D9481F', '#1C7F78', '#E8A21C'][i];
        g.fillStyle = 'rgba(40,20,30,.25)'; g.beginPath(); g.ellipse(x, y + 1, 5, 1.6, 0, 0, TAU); g.fill();
        g.strokeStyle = '#3A2320'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x - 1.4, y - 5); g.lineTo(x - 2.4, y); g.moveTo(x + 1.4, y - 5); g.lineTo(x + 2.2, y); g.stroke();
        g.fillStyle = col; g.beginPath(); g.roundRect(x - 3.4, y - 13 + bob, 6.8, 9, 2.6); g.fill(); g.fillStyle = '#FFF6EA'; g.beginPath(); g.arc(x, y - 15.6 + bob, 2.9, 0, TAU); g.fill();
        g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.roundRect(x - 5.2, y - 12 + bob, 3, 6.4, 1.4); g.fill();
        g.strokeStyle = '#4A2C22'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 5, y - 11 + bob); g.lineTo(x + 6, y); g.stroke();
      }
      for (const c of clouds) { if (!c.front) continue; const y = (c.y - camY) * c.k; if (y < -90 || y > H + 80) continue; g.globalAlpha = .75; g.drawImage(c.img, ((c.x + t * c.v * 1.6) % (W + 340)) - 300, y, 330 * c.s, 116 * c.s); g.globalAlpha = 1; }
      const sn = smooth(.55, .9, high); if (sn > 0) { g.fillStyle = `rgba(255,255,255,${.85 * sn})`; for (const f of flakes) { f.y += f.v * dt; f.x += (8 + Math.sin(t + f.s * 9) * 10) * dt; if (f.y > H) { f.y = -4; } if (f.x > W) f.x = 0; g.beginPath(); g.arc(f.x, f.y, f.s, 0, TAU); g.fill(); } }
      if (dusk) { g.fillStyle = `rgba(40,16,44,${dusk})`; g.fillRect(0, 0, W, H); }
      // height, at the marker
      const txt = `${heightAt(p).toLocaleString('en-IN')} m`; g.font = '800 12.5px -apple-system, Roboto, sans-serif'; const tw = g.measureText(txt).width + 14, lx = mx + 16 + tw > W - 6 ? mx - 16 - tw : mx + 14, ly = my - camY - 20;
      g.fillStyle = 'rgba(255,251,244,.95)'; g.beginPath(); g.roundRect(lx, ly, tw, 20, 7); g.fill(); g.fillStyle = '#4A1D0E'; g.textAlign = 'left'; g.fillText(txt, lx + 7, ly + 14.4);
    },
  };
};
