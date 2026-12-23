import { clamp, keep, lerp, seeded, smooth, TAU, type MakePainter } from './engine';
import { landShapes, riverLines } from './geo';

/**
 * The group's journey on a real globe. It starts at Sri Bhaini Sahib and goes city to city in straight
 * (great-circle) lines, all the way round the world and home again. Distances are worked out from the map.
 */
type Stop = { name: string; lat: number; lon: number; km: number };
const D = Math.PI / 180, EARTH = 6371;
const CITIES: [string, number, number][] = [
  ['Sri Bhaini Sahib', 30.87, 76.03], ['Ludhiana', 30.90, 75.86], ['Amritsar', 31.63, 74.87], ['Chandigarh', 30.73, 76.78], ['Delhi', 28.61, 77.21], ['Jaipur', 26.91, 75.79],
  ['Ahmedabad', 23.02, 72.57], ['Mumbai', 19.08, 72.88], ['Bengaluru', 12.97, 77.59], ['Kanyakumari', 8.09, 77.54], ['Chennai', 13.08, 80.27], ['Kolkata', 22.57, 88.36],
  ['Bangkok', 13.76, 100.50], ['Singapore', 1.35, 103.82], ['Perth', -31.95, 115.86], ['Sydney', -33.87, 151.21], ['Tokyo', 35.68, 139.69], ['Vancouver', 49.28, -123.12],
  ['Toronto', 43.65, -79.38], ['London', 51.51, -.13], ['Nairobi', -1.29, 36.82], ['Dubai', 25.20, 55.27], ['Sri Bhaini Sahib', 30.87, 76.03],
];
type V3 = [number, number, number];
const vec = (lat: number, lon: number): V3 => [Math.cos(lat * D) * Math.cos(lon * D), Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D)];
const angle = (a: V3, b: V3) => Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
const slerp = (a: V3, b: V3, t: number): V3 => {
  const o = angle(a, b); if (o < 1e-6) return a;
  const s = Math.sin(o), p = Math.sin((1 - t) * o) / s, q = Math.sin(t * o) / s;
  return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
};
const PTS = CITIES.map(([, la, lo]) => vec(la, lo));
export const STOPS: Stop[] = []; {
  let km = 0;
  CITIES.forEach(([name, lat, lon], i) => { if (i) km += angle(PTS[i - 1], PTS[i]) * EARTH; STOPS.push({ name, lat, lon, km }); });
}
export const ROUND = STOPS[STOPS.length - 1].km;

/** Where the group is after `km`: rounds done, last city passed and the next one. */
export function whereAt(km: number) {
  const laps = Math.floor(km / ROUND), x = km - laps * ROUND;
  let i = STOPS.length - 2; while (i > 0 && STOPS[i].km > x) i--;
  return { laps, last: STOPS[i], next: STOPS[i + 1], toGo: STOPS[i + 1].km - x, i };
}
function pointAt(km: number): V3 {
  const { i } = whereAt(km), x = km - Math.floor(km / ROUND) * ROUND;
  return slerp(PTS[i], PTS[i + 1], (x - STOPS[i].km) / (STOPS[i + 1].km - STOPS[i].km));
}

/** River names, set along the water: longitude, latitude, slope. */
const RIVER_NAMES: [number, number, number, string][] = [[73.6, 31.14, -.49, 'Ravi'], [74.35, 30.9, -.1, 'Satluj'], [77.11, 29.7, -1.15, 'Yamuna'], [77.18, 22.57, -.44, 'Narmada'], [73.29, 32.11, -.97, 'Chenab'], [73.23, 32.6, -.33, 'Jhelum'], [79.6, 27.45, 1.01, 'Ganga'], [77.14, 31.99, -1.31, 'Beas']];
/** Little drawn marks, as on an old atlas: wheat on the plains, peaks along the Himalaya. */
const MARKS: { lon: number; lat: number; peak: boolean; s: number }[] = []; {
  const r = seeded(61);
  for (let la = 24; la < 33; la += .42) for (let lo = 72.6; lo < 84; lo += .5) { const foot = 33.6 - (lo - 74) * .78; const lat = la + r() * .3, lon = lo + r() * .36; if (lat < foot - .5 && r() < .62) MARKS.push({ lon, lat, peak: false, s: .8 + r() * .5 }); }
  for (let lo = 74.4; lo < 92; lo += .34) for (let k = 0; k < 5; k++) MARKS.push({ lon: lo + r() * .3, lat: Math.max(27.6, 34.1 - (lo - 74) * .78) + k * .36 + r() * .2, peak: true, s: .8 + k * .12 + r() * .5 });
  MARKS.sort((a, b) => b.lat - a.lat);
}

const LIGHT = { sky: ['#F9DFBE', '#F2B98B'], sea: ['#CFE6DB', '#9CC9BF', '#6FA9A3'], land: '#FBF0D3', edge: '#C9AE7C', river: '#7FB9B4', grid: 'rgba(40,96,92,.13)', route: '#D9481F', ahead: 'rgba(122,52,22,.5)', ink: '#3A1D10', chip: 'rgba(255,251,242,.94)', rim: 'rgba(255,255,255,.55)', wheat: '#D9B45A', peak: '#C9AE8A', shade: '#A98C70' };
const DARK = { sky: ['#3A2430', '#1D1519'], sea: ['#2F5A58', '#1F4243', '#122B2E'], land: '#D9C59A', edge: '#8F7A4E', river: '#4E8F8C', grid: 'rgba(255,255,255,.07)', route: '#FF7A45', ahead: 'rgba(255,190,150,.5)', ink: '#FFF1E2', chip: 'rgba(30,20,20,.88)', rim: 'rgba(255,255,255,.16)', wheat: '#A8873C', peak: '#B59C74', shade: '#8A7350' };

export const journeyPainter = (total: number): MakePainter => (W, H, scale) => {
  const settled = keep(W, H, Math.min(scale, 2.5)); let lastAt = '', calm = 0;
  const land = landShapes(), rivers = riverLines();
  const cx = W / 2, cy = H / 2 + 4;
  const now = whereAt(total), lap = now.laps * ROUND, here = total - lap;
  // The camera frames the stretch from the last city or two to the next stop.
  const back = pointAt(Math.max(0, STOPS[Math.max(0, now.i - (now.i > 9 ? 1 : 2))].km)), fwd = PTS[now.i + 1], me = pointAt(total);
  const span = Math.max(angle(back, fwd), angle(me, fwd), angle(me, back), .03);
  const mid = slerp(slerp(back, fwd, .5), me, .35);
  const lat1 = Math.asin(clamp(mid[2], -1, 1)), lon1 = Math.atan2(mid[1], mid[0]);
  const wide = 118, near = clamp(128 / Math.sin(Math.min(1.35, span * .62 + .02)), wide, 3300);
  let spin = 0, vel = 0, hand: { x: number; t: number } | null = null;

  return {
    touch(kind, x) {
      if (kind === 'down') { hand = { x, t: performance.now() }; vel = 0; }
      else if (kind === 'move' && hand) { const n = performance.now(), dx = x - hand.x; spin -= dx; vel = -dx / Math.max(8, n - hand.t) * 1000; hand = { x, t: n }; }
      else hand = null;
    },
    paint(g, { t, dt, p, goal: gp, dark }) {
      const C = dark ? DARK : LIGHT;
      const q = gp > 0 ? clamp(p / gp) : 1;                                     // 0 → 1 over the opening
      const zoom = smooth(.12, .95, q);
      const R = Math.exp(lerp(Math.log(wide), Math.log(near), zoom));
      if (!hand) { spin += vel * dt; vel *= Math.exp(-dt * 2.2); spin *= Math.exp(-dt * (Math.abs(vel) < 25 ? 1.4 : 0)); }
      const lon0 = lon1 - (1 - zoom) * 1.9 + spin / R, lat0 = lerp(.35, lat1, smooth(0, .8, q));
      const sinA = Math.sin(lat0), cosA = Math.cos(lat0), sinO = Math.sin(lon0), cosO = Math.cos(lon0);
      // rotate a point on the sphere to the screen; z < 0 is the far side
      let px = 0, py = 0, pz = 0;
      const pr = (a: number, b: number, c: number) => { const x = a * cosO + b * sinO, y = -a * sinO + b * cosO; px = cx + R * y; py = cy - R * (c * cosA - x * sinA); pz = x * cosA + c * sinA; };
      const ll = (lon: number, lat: number) => { const k = Math.cos(lat * D); pr(k * Math.cos(lon * D), k * Math.sin(lon * D), Math.sin(lat * D)); };

      const globe = R < 400;
      const ground = (g: CanvasRenderingContext2D) => {
      const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, C.sky[0]); sky.addColorStop(1, C.sky[1]); g.fillStyle = sky; g.fillRect(0, 0, W, H);
      if (globe) { const s = g.createRadialGradient(cx, cy, R * .96, cx, cy, R * 1.22); s.addColorStop(0, C.rim); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, W, H); }
      g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip();
      const sea = g.createRadialGradient(cx - R * .35, cy - R * .4, 0, cx, cy, Math.min(R, 420)); sea.addColorStop(0, C.sea[0]); sea.addColorStop(.6, C.sea[1]); sea.addColorStop(1, globe ? C.sea[2] : C.sea[1]);
      g.fillStyle = sea; g.fillRect(0, 0, W, H);
      // graticule
      const gs = R > 1500 ? 2 : R > 600 ? 5 : R > 260 ? 10 : 20, latC = lat0 / D, lonC = lon0 / D, reach = Math.min(90, (W / R / D) * .9 + gs);
      g.strokeStyle = C.grid; g.lineWidth = 1; g.beginPath();
      for (let lo = Math.floor((lonC - reach) / gs) * gs; lo <= lonC + reach; lo += gs) { let on = false; for (let la = Math.max(-88, latC - reach); la <= Math.min(88, latC + reach); la += Math.max(1, gs / 4)) { ll(lo, la); if (pz > 0) { if (on) g.lineTo(px, py); else g.moveTo(px, py); on = true; } else on = false; } }
      for (let la = Math.floor((latC - reach) / gs) * gs; la <= latC + reach; la += gs) { if (Math.abs(la) > 88) continue; let on = false; for (let lo = lonC - reach; lo <= lonC + reach; lo += Math.max(1, gs / 4)) { ll(lo, la); if (pz > 0) { if (on) g.lineTo(px, py); else g.moveTo(px, py); on = true; } else on = false; } }
      g.stroke();
      // land: where a coast passes over the horizon, the shape follows the rim (the short way) to where it comes back
      g.beginPath();
      for (const s of land) {
        const n = s.length / 2; let first = -1, all = true;
        for (let i = 0; i < n; i++) { ll(s[i * 2], s[i * 2 + 1]); if (pz <= 0) all = false; else if (first < 0) first = i; }
        if (first < 0) continue;
        // start at a point that has just come over the horizon
        if (!all) for (let i = 0, was = false; i <= n; i++) { ll(s[(i % n) * 2], s[(i % n) * 2 + 1]); const vis = pz > 0; if (i && vis && !was) { first = i % n; break; } was = vis; }
        let out = false, a0 = 0, aStart = 0;
        const rim = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; const m = Math.ceil(Math.abs(d) / .12); for (let i = 0; i <= m; i++) { const z = a + (d * i) / Math.max(1, m); g.lineTo(cx + Math.cos(z) * R * 1.01, cy + Math.sin(z) * R * 1.01); } };
        for (let i = 0; i < n; i++) {
          const j = (first + i) % n; ll(s[j * 2], s[j * 2 + 1]); const ang = Math.atan2(py - cy, px - cx);
          if (!i) { g.moveTo(px, py); aStart = ang; a0 = ang; continue; }
          if (pz > 0) { if (out) { rim(a0, ang); out = false; } g.lineTo(px, py); a0 = ang; } else out = true;
        }
        if (out) rim(a0, aStart);
        g.closePath();
      }
      g.fillStyle = C.land; g.shadowColor = 'rgba(20,60,56,.35)'; g.shadowBlur = globe ? 4 : 10; g.shadowOffsetY = 2; g.fill(); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
      g.strokeStyle = C.edge; g.lineWidth = 1; g.lineJoin = 'round'; g.stroke();
      if (R > 260) {
        g.globalAlpha = smooth(260, 700, R); g.strokeStyle = C.river; g.lineWidth = R > 1200 ? 2 : 1.2; g.lineCap = 'round'; g.beginPath();
        for (const s of rivers) { let on = false; for (let i = 0; i < s.length; i += 2) { ll(s[i], s[i + 1]); const ok = pz > 0; if (ok && on) g.lineTo(px, py); else if (ok) g.moveTo(px, py); on = ok; } }
        g.stroke(); g.globalAlpha = 1;
      }
      if (R > 900) {
        const a = smooth(900, 1700, R), k = clamp(R / 2600, .55, 1.15); g.globalAlpha = a; g.lineCap = 'round'; g.lineJoin = 'round';
        for (const m of MARKS) {
          ll(m.lon, m.lat); if (pz < 0 || px < -12 || px > W + 12 || py < -12 || py > H + 14) continue; const u = m.s * k * 6;
          if (m.peak) { g.fillStyle = C.peak; g.beginPath(); g.moveTo(px - u * 1.3, py + u * .7); g.lineTo(px, py - u); g.lineTo(px + u * 1.3, py + u * .7); g.fill(); g.fillStyle = C.shade; g.beginPath(); g.moveTo(px, py - u); g.lineTo(px + u * 1.3, py + u * .7); g.lineTo(px + u * .15, py + u * .7); g.fill(); g.fillStyle = C.land; g.beginPath(); g.moveTo(px - u * .42, py - u * .45); g.lineTo(px, py - u); g.lineTo(px + u * .42, py - u * .45); g.lineTo(px, py - u * .2); g.fill(); }
          else { g.strokeStyle = C.wheat; g.lineWidth = 1; g.beginPath(); g.moveTo(px, py + u * .6); g.lineTo(px, py - u * .7); for (const j of [-.5, -.1, .3]) { g.moveTo(px - u * .34, py + u * (j - .3)); g.lineTo(px, py + u * j); g.lineTo(px + u * .34, py + u * (j - .3)); } g.stroke(); }
        }
        g.fillStyle = C.river; g.font = 'italic 700 10.5px -apple-system, Roboto, sans-serif'; g.textAlign = 'center';
        for (const [lo, la, an, name] of RIVER_NAMES) { ll(lo, la); if (pz < 0) continue; g.save(); g.translate(px, py); g.rotate(an); g.strokeStyle = C.land; g.lineWidth = 3.5; g.strokeText(name, 0, -5); g.fillText(name, 0, -5); g.restore(); }
        g.globalAlpha = 1;
      }
      if (globe) { const sh = g.createRadialGradient(cx - R * .4, cy - R * .45, R * .3, cx, cy, R * 1.02); sh.addColorStop(0, 'rgba(255,255,255,.12)'); sh.addColorStop(.55, 'rgba(0,0,0,0)'); sh.addColorStop(1, dark ? 'rgba(0,0,0,.6)' : 'rgba(60,20,10,.34)'); g.fillStyle = sh; g.globalAlpha = 1 - smooth(240, 400, R); g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
      g.restore();
      };
      // Once the camera has stopped, the map is one finished picture.
      if (Math.abs(spin) < .05 && Math.abs(vel) < .5 && !hand) spin = vel = 0;
      const view = `${R.toFixed(2)},${lon0.toFixed(5)},${lat0.toFixed(5)},${dark}`; calm = view === lastAt ? calm + 1 : 0; lastAt = view;
      if (calm < 2) ground(g); else g.drawImage(settled(view, ground), 0, 0, W, H);

      // the route: a dashed line ahead to the next stop, and a solid thread for what's done
      const line = (a: number, b: number) => {
        g.beginPath(); let on = false; const n = Math.max(24, Math.min(400, Math.ceil((b - a) / 60)));
        for (let i = 0; i <= n; i++) { const c = pointAt(Math.min(lerp(a, b, i / n), ROUND - .01)); pr(...c); if (pz > 0) { if (on) g.lineTo(px, py); else g.moveTo(px, py); on = true; } else on = false; }
      };
      const cur = here * smooth(.3, 1, q);
      g.lineCap = 'round'; g.lineJoin = 'round';
      line(here, now.next.km); g.strokeStyle = C.ahead; g.lineWidth = 2; g.setLineDash([1, 6]); g.stroke(); g.setLineDash([]);
      if (cur > 0) { line(0, cur); g.strokeStyle = dark ? 'rgba(0,0,0,.45)' : 'rgba(255,255,255,.9)'; g.lineWidth = 6; g.stroke(); g.strokeStyle = C.route; g.lineWidth = 3.2; g.stroke(); }

      // cities: passed ones filled; names only where there's room, the important ones first
      const boxes: [number, number, number, number][] = [];
      const label = (i: number, strong: boolean) => {
        pr(...PTS[i]); if (pz < (globe ? .42 : .05) || px < 6 || px > W - 6 || py < 6 || py > H - 6) return;
        const x = px, y = py, done = STOPS[i].km <= cur + 1;
        if (boxes.some((o) => x > o[0] - 2 && x < o[0] + o[2] + 2 && y > o[1] - 2 && y < o[1] + o[3] + 2) && !strong) return;
        g.beginPath(); g.arc(x, y, strong ? 4.5 : 3, 0, TAU); g.fillStyle = done ? C.route : dark ? '#2A1C1C' : '#fff'; g.fill(); g.strokeStyle = done ? (dark ? '#2A1C1C' : '#fff') : C.route; g.lineWidth = 1.8; g.stroke();
        g.font = `${strong ? 800 : 700} ${strong ? 12.5 : 10.5}px -apple-system, Roboto, sans-serif`; const tw = g.measureText(STOPS[i].name).width;
        for (const [ox, oy] of [[9, -8], [-tw - 17, -8], [-tw / 2 - 4, 10], [-tw / 2 - 4, -27]] as const) {
          const b: [number, number, number, number] = [x + ox, y + oy, tw + 8, 17];
          if (b[0] < 4 || b[0] + b[2] > W - 4 || b[1] < 4 || b[1] + b[3] > H - 4) continue;
          if (boxes.some((o) => b[0] < o[0] + o[2] && o[0] < b[0] + b[2] && b[1] < o[1] + o[3] && o[1] < b[1] + b[3])) continue;
          boxes.push(b, [x - 5, y - 5, 10, 10]); g.fillStyle = C.chip; g.beginPath(); g.roundRect(...b, 5); g.fill(); g.fillStyle = C.ink; g.textAlign = 'left'; g.fillText(STOPS[i].name, b[0] + 4, b[1] + 12.5); return;
        }
      };
      pr(...pointAt(Math.min(cur, ROUND - .01))); const mx = px, my = py, mz = pz;
      boxes.push([mx - 11, my - 11, 22, 22]);
      if (zoom > .55) { g.globalAlpha = smooth(.55, .8, zoom); label(now.i + 1, true); label(0, true); label(now.i, true); for (let i = now.i + 2; i < STOPS.length - 1 && i < now.i + (globe ? 3 : 6); i++) label(i, false); for (let i = now.i - 1; i > (globe ? now.i - 3 : 0); i--) label(i, false); g.globalAlpha = 1; }
      if (mz > 0) {
        const pul = (t * .55) % 1;
        g.beginPath(); g.arc(mx, my, 8 + pul * 20, 0, TAU); g.fillStyle = `rgba(217,72,31,${.32 * (1 - pul)})`; g.fill();
        g.beginPath(); g.arc(mx, my, 8.5, 0, TAU); g.fillStyle = '#fff'; g.shadowColor = 'rgba(60,20,0,.4)'; g.shadowBlur = 6; g.shadowOffsetY = 2; g.fill(); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
        g.beginPath(); g.arc(mx, my, 5.2, 0, TAU); g.fillStyle = C.route; g.fill();
      }
    },
  };
};
