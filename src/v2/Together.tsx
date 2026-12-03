import { habitByKey } from '../lib/habits';
import { dayOf, totalDays } from '../lib/progress';
import type { Challenge } from '../lib/types';
import { targetOf } from './quick';
import { Num, useInView } from './viz';
import { Icon } from '../components/Icon';

/**
 * The group goal: one big shared target for everyone in a challenge, drawn as a picture that fills up.
 * The target is a friendly estimate (as if 6 in 10 members reach their own goal), so it feels reachable,
 * and the "so far" is everyone's real total.
 */
const SHARE = .6;
const ROUTES: [string, number][] = [
  ['a marathon', 42.2], ['Ludhiana to Amritsar', 140], ['Ludhiana to Delhi', 310], ['Delhi to Mumbai', 1400],
  ['Kashmir to Kanyakumari', 3600], ['Delhi to London', 6700], ['London to Toronto', 5700 + 6700], ['around the Earth', 40075],
  ['twice around the Earth', 80150], ['to the Moon', 384400],
];
const fmt = (v: number) => (v >= 100 ? Math.round(v).toLocaleString('en-IN') : v.toFixed(1));

export function Together({ c, members, total, amount }: { c: Challenge; members: number; total: number; amount: number }) {
  const h = habitByKey(c.habit_key);
  const N = totalDays(c);
  const eff = Math.max(1, Math.round(members * SHARE));
  const water = !!h && (h.key === 'water' || h.unit === 'ml');
  const steps = !!h && h.key === 'steps';
  const road = (c.category === 'activity' && c.metric === 'distance') || steps;

  let goal: number, done: number, unit: string, title: string, line: string;
  if (water) {
    goal = (eff * targetOf(c, h!) * N) / 1000; done = amount / 1000; unit = 'litres';
    title = 'Together, let’s fill the big jar';
    const tubs = Math.round(done / 150);
    line = done >= 10000 ? `That’s ${(done / 10000).toFixed(1)} water tankers of water!` : tubs >= 1 ? `That’s about ${tubs.toLocaleString('en-IN')} bathtubs of water!` : 'Every glass adds up.';
  } else if (road) {
    goal = steps ? (eff * targetOf(c, h!) * N) / 1300 : eff * c.target; done = steps ? amount / 1300 : total; unit = 'km';
    title = c.sport === 'ride' ? 'Together, let’s ride the big route' : 'Together, let’s go the distance';
    const passed = [...ROUTES].reverse().find(([, km]) => km <= done);
    const next = ROUTES.find(([, km]) => km > done);
    line = passed ? `We’ve gone as far as ${passed[0]}!${next ? ` Next: ${next[0]}.` : ''}` : next ? `First stop: ${next[0]} (${next[1]} km).` : '';
  } else {
    goal = eff * c.target; done = total; unit = 'good days';
    const sc = sceneOf(c);
    title = SCENE_TITLE[sc];
    line = sceneLine(sc, done, goal);
  }
  const pct = goal ? Math.min(100, (done / goal) * 100) : 0;

  return (
    <section className="v-together v-rise">
      <span className="k">Group goal · day {dayOf(c)} of {N}</span>
      <h3>{title}</h3>
      {water ? <Jar pct={pct} /> : road ? <Globe pct={pct} ride={c.sport === 'ride'} /> : <Scene kind={sceneOf(c)} pct={pct} />}
      <div className="nums">
        <div><b><Num value={done} decimals={done % 1 && done < 100 ? 1 : 0} /></b><span>of {fmt(goal)} {unit}</span></div>
        <div className="pc"><b><Num value={Math.floor(pct)} />%</b><span>filled</span></div>
      </div>
      {line ? <p className="line">{line}</p> : null}
      <p className="how"><Icon name="info" />Our target is what {eff.toLocaleString('en-IN')} members reaching their goal would add up to. Every bit you log fills it.</p>
    </section>
  );
}

/** A glass jar that fills with gently moving water, with bubbles rising. */
function Jar({ pct }: { pct: number }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const top = 46, bottom = 236, level = bottom - ((bottom - top) * (seen ? pct : 0)) / 100;
  const wave = (y: number, a: number) => `M-120 ${y} q30 ${-a} 60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 V260 H-120Z`;
  return (
    <div ref={ref} className="jar">
      <svg viewBox="0 0 200 250" role="img" aria-label={`The jar is ${Math.round(pct)}% full`}>
        <defs>
          <clipPath id="jar-in"><path d="M52 44 h96 v10 c14 8 22 22 22 40 v120 c0 14 -10 24 -24 24 h-92 c-14 0 -24 -10 -24 -24 v-120 c0 -18 8 -32 22 -40 z" /></clipPath>
          <linearGradient id="jar-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7FD8F5" /><stop offset="1" stopColor="#2A8FD9" /></linearGradient>
        </defs>
        <g clipPath="url(#jar-in)">
          <rect x="0" y="0" width="200" height="250" fill="rgba(255,255,255,.35)" />
          <g style={{ transform: `translateY(${level}px)`, transition: 'transform 1.6s cubic-bezier(.2,.8,.2,1)' }}>
            <path d={wave(0, 6)} fill="#9BE3FA" opacity=".7" className="w1" />
            <path d={wave(4, 5)} fill="url(#jar-w)" className="w2" transform="translate(0 0)" />
          </g>
          {[30, 80, 120, 150].map((x, i) => <circle key={x} cx={x + 20} cy="230" r={2 + (i % 2)} fill="#fff" opacity=".7" className="bub" style={{ animationDelay: `${i * .7}s` }} />)}
        </g>
        <path d="M52 44 h96 v10 c14 8 22 22 22 40 v120 c0 14 -10 24 -24 24 h-92 c-14 0 -24 -10 -24 -24 v-120 c0 -18 8 -32 22 -40 z" fill="none" stroke="rgba(255,255,255,.9)" strokeWidth="5" />
        <rect x="46" y="26" width="108" height="20" rx="6" fill="#C9A26B" stroke="#9C7A48" strokeWidth="2" />
        <path d="M44 100 c-2 30 -2 70 0 110" stroke="rgba(255,255,255,.7)" strokeWidth="6" fill="none" strokeLinecap="round" />
        {[25, 50, 75].map((m) => { const y = bottom - ((bottom - top) * m) / 100; return <g key={m}><line x1="176" x2="186" y1={y} y2={y} stroke="rgba(255,255,255,.8)" strokeWidth="2" /><text x="190" y={y + 4} fontSize="10" fontWeight="800" fill="currentColor" opacity=".6">{m}%</text></g>; })}
      </svg>
    </div>
  );
}

type SceneKind = 'sunrise' | 'night' | 'tree' | 'lotus' | 'climb' | 'battery';
/** Which picture suits a habit. */
function sceneOf(c: Challenge): SceneKind {
  const h = habitByKey(c.habit_key);
  if (!h) return 'tree';
  if (h.key === 'amrit-vela' || h.key === 'wake-early' || h.key === 'warm-water-morning') return 'sunrise';
  if (h.group === 'Sleep') return 'night';
  if (h.group === 'Movement') return 'climb';
  if (h.group === 'Mind' || h.group === 'Self-care') return 'lotus';
  if (h.group === 'Digital') return 'battery';
  return 'tree';
}
const SCENE_TITLE: Record<SceneKind, string> = {
  sunrise: 'Together, let’s bring up the sun', night: 'Together, let’s fill the night sky', tree: 'Together, let’s grow the tree',
  lotus: 'Together, let’s help the lotus bloom', climb: 'Together, let’s reach the summit', battery: 'Together, let’s recharge',
};
function sceneLine(k: SceneKind, done: number, goal: number) {
  const p = goal ? done / goal : 0;
  const steps: Record<SceneKind, string[]> = {
    sunrise: ['Still dark… every early start brings first light.', 'The sky is turning pink!', 'The sun is peeking over the hills!', 'Sunrise! What a sangat.'],
    night: ['The first stars are out.', 'The sky is filling with stars.', 'Almost a full moon!', 'Full moon and a sky full of stars!'],
    tree: ['A little sapling is growing.', 'Branches and leaves are coming in!', 'Look, the first fruits!', 'A tree full of fruit!'],
    lotus: ['The bud is closed, but growing.', 'The petals are starting to open.', 'Nearly in full bloom!', 'In full bloom. Beautiful work, everyone.'],
    climb: ['Base camp: the climb has begun.', 'Halfway up the mountain!', 'The summit is in sight!', 'Flag on the summit!'],
    battery: ['Charging up, one good day at a time.', 'Half charged!', 'Almost full!', 'Fully charged!'],
  };
  return steps[k][p >= 1 ? 3 : p >= .66 ? 2 : p >= .33 ? 1 : 0];
}

function Scene({ kind, pct }: { kind: SceneKind; pct: number }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const p = seen ? pct / 100 : 0;
  const T = 'all 1.6s cubic-bezier(.2,.8,.2,1)';
  const lerp = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
  let art: React.ReactNode = null;
  if (kind === 'sunrise') {
    const top = p < .5 ? lerp([20, 24, 60], [120, 70, 140], p * 2) : lerp([120, 70, 140], [110, 190, 245], (p - .5) * 2);
    const low = p < .5 ? lerp([40, 40, 90], [250, 150, 110], p * 2) : lerp([250, 150, 110], [255, 220, 170], (p - .5) * 2);
    const sy = 205 - p * 135;
    art = (<>
      <defs><linearGradient id="sr-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} style={{ transition: T }} /><stop offset="1" stopColor={low} style={{ transition: T }} /></linearGradient>
        <radialGradient id="sr-sun"><stop offset="0" stopColor="#FFF6C8" /><stop offset=".6" stopColor="#FFD166" /><stop offset="1" stopColor="#FF9F43" stopOpacity="0" /></radialGradient></defs>
      <rect width="300" height="220" fill="url(#sr-sky)" />
      {Array.from({ length: 24 }, (_, i) => <circle key={i} cx={(i * 47) % 300} cy={10 + ((i * 29) % 110)} r={i % 3 ? 1 : 1.6} fill="#fff" style={{ opacity: Math.max(0, .9 - p * 1.6), transition: T }} />)}
      <g style={{ transform: `translateY(${sy}px)`, transition: T }}>
        <circle cx="150" cy="0" r="70" fill="url(#sr-sun)" opacity=".7" className="sc-pulse" />
        <circle cx="150" cy="0" r="30" fill="#FFE08A" />
      </g>
      <path d="M0 170 C60 150 110 160 160 172 S260 150 300 165 V220 H0Z" fill="#3E2C5A" opacity=".85" />
      <path d="M0 190 C70 176 140 196 200 188 S270 176 300 185 V220 H0Z" fill="#2A1D40" />
    </>);
  } else if (kind === 'night') {
    const n = Math.round(p * 46);
    art = (<>
      <defs><linearGradient id="nt-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0E1330" /><stop offset="1" stopColor="#2B2560" /></linearGradient>
        <radialGradient id="nt-glow"><stop offset="0" stopColor="#FFF3C4" stopOpacity=".55" /><stop offset="1" stopColor="#FFF3C4" stopOpacity="0" /></radialGradient></defs>
      <rect width="300" height="220" fill="url(#nt-sky)" />
      {Array.from({ length: 46 }, (_, i) => <path key={i} className="sc-tw" d={`M${(i * 61) % 290 + 5} ${8 + ((i * 37) % 150)} l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2z`} fill="#fff"
        style={{ opacity: i < n ? .95 : 0, transform: i < n ? 'scale(1)' : 'scale(.2)', transformOrigin: 'center', transformBox: 'fill-box', transition: `all .6s ${i * 25}ms`, animationDelay: `${(i % 7) * .4}s` }} />)}
      <circle cx="220" cy="70" r="60" fill="url(#nt-glow)" style={{ opacity: .3 + p * .7, transition: T }} />
      <mask id="nt-moon"><rect width="300" height="220" fill="#fff" /><circle cx={220 + 8 + p * 50} cy="64" r="30" fill="#000" style={{ transition: T }} /></mask>
      <circle cx="220" cy="70" r="30" fill="#FFF3C4" mask="url(#nt-moon)" />
      <path d="M0 196 C80 186 160 200 220 192 S280 188 300 194 V220 H0Z" fill="#0A0D22" />
    </>);
  } else if (kind === 'tree') {
    const g = Math.max(.3, p);
    art = (<>
      <rect width="300" height="220" fill="#BFE8FF" opacity=".35" />
      <circle cx="250" cy="40" r="18" fill="#FFE08A" opacity=".9" />
      <ellipse cx="150" cy="205" rx="130" ry="16" fill="#6DBE6A" />
      <g style={{ transform: `scale(${g})`, transformOrigin: '150px 200px', transition: T }}>
        <path d="M144 200 C146 160 140 140 146 110 L154 110 C160 140 154 160 156 200Z" fill="#8A5A34" />
        <path d="M148 140 C130 128 120 120 112 104 M152 132 C170 120 180 112 188 98" stroke="#8A5A34" strokeWidth="6" fill="none" strokeLinecap="round" />
        {[[150, 80, 52], [108, 96, 34], [192, 92, 36], [128, 62, 30], [174, 60, 32], [150, 46, 28]].map(([x, y, r], i) =>
          <circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? '#3FA34D' : '#55B85F'} style={{ opacity: p > i * .1 ? 1 : 0, transition: `opacity .6s ${i * .1}s` }} />)}
        {[[120, 90], [170, 76], [150, 60], [190, 104], [132, 110], [160, 98], [106, 76]].map(([x, y], i) =>
          <circle key={`f${i}`} cx={x} cy={y} r="6" fill="#F05A5A" stroke="#fff" strokeWidth="1.5" style={{ opacity: p > .5 + i * .07 ? 1 : 0, transform: p > .5 + i * .07 ? 'scale(1)' : 'scale(0)', transformOrigin: `${x}px ${y}px`, transition: `all .5s cubic-bezier(.3,1.6,.5,1) ${.8 + i * .1}s` }} />)}
      </g>
      {p >= .9 ? <path className="sc-bird" d="M40 50 q8 -8 16 0 q8 -8 16 0" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" /> : null}
    </>);
  } else if (kind === 'lotus') {
    const open = p * 60;
    art = (<>
      <rect width="300" height="220" fill="#2E1E4A" opacity=".25" />
      <circle cx="150" cy="120" r={40 + p * 50} fill="#FFD6F0" opacity={.12 + p * .25} style={{ transition: T }} className="sc-pulse" />
      <ellipse cx="150" cy="178" rx="120" ry="14" fill="#7FD3E8" opacity=".5" />
      <ellipse cx="96" cy="182" rx="34" ry="8" fill="#3FA34D" /><ellipse cx="212" cy="184" rx="30" ry="7" fill="#3FA34D" />
      {[3, 2, 1, 3, 2, 1].map((k, i) => {
        const sd = i < 3 ? -1 : 1, ang = sd * (k * 16 + open * (k / 3));
        return <path key={i} d="M150 170 C130 140 136 104 150 86 C164 104 170 140 150 170Z" fill={k === 3 ? '#F7A8D3' : k === 2 ? '#F48CC3' : '#EE6FAF'}
          style={{ transform: `rotate(${ang}deg)`, transformOrigin: '150px 170px', transition: T }} />;
      })}
      <path d="M150 170 C138 140 142 112 150 98 C158 112 162 140 150 170Z" fill="#FFC1E3" />
      <circle cx="150" cy="150" r={4 + p * 6} fill="#FFD166" style={{ transition: T }} />
    </>);
  } else if (kind === 'climb') {
    const pts: [number, number][] = [[40, 196], [96, 170], [80, 146], [138, 124], [118, 98], [166, 76], [150, 52], [170, 34]];
    const idx = p * (pts.length - 1), i0 = Math.floor(idx), f = idx - i0;
    const a = pts[Math.min(i0, pts.length - 1)], b = pts[Math.min(i0 + 1, pts.length - 1)];
    const me = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    art = (<>
      <rect width="300" height="220" fill="#CFE9FF" opacity=".25" />
      <path d="M0 210 L70 120 L110 150 L170 30 L250 150 L300 110 V220 H0Z" fill="#5B6C8F" opacity=".55" />
      <path d="M20 210 L170 30 L280 210Z" fill="#3E4C6E" />
      <path d="M170 30 L152 54 L162 50 L170 60 L178 50 L188 54Z" fill="#fff" />
      <polyline points={pts.map((q) => q.join(',')).join(' ')} fill="none" stroke="rgba(255,255,255,.5)" strokeWidth="2.5" strokeDasharray="4 5" />
      <line x1="170" y1="30" x2="170" y2="8" stroke="#fff" strokeWidth="2.5" /><path d="M170 8 L188 13 L170 18Z" fill={p >= 1 ? '#FFD166' : '#fff'} />
      <g style={{ transform: `translate(${me[0]}px, ${me[1]}px)`, transition: T }}>
        <circle r="14" fill="#FFD166" opacity=".35" className="sc-pulse" /><circle r="7" fill="#FFD166" stroke="#fff" strokeWidth="2.5" />
      </g>
    </>);
  } else {
    const segs = 5, on = Math.round(p * segs * 10) / 10;
    art = (<>
      <rect x="70" y="60" width="150" height="100" rx="18" fill="rgba(255,255,255,.12)" stroke="#fff" strokeWidth="5" />
      <rect x="222" y="92" width="12" height="36" rx="4" fill="#fff" />
      {Array.from({ length: segs }, (_, i) => <rect key={i} x={82 + i * 27} y="72" width="22" height="76" rx="6" fill="#7CF29A"
        style={{ opacity: on > i ? 1 : .12, transition: `opacity .5s ${i * .2}s` }} />)}
      <path d="M150 74 L132 114 H148 L140 146 L168 102 H152 L160 74Z" fill="#FFE08A" stroke="#fff" strokeWidth="2" className="sc-pulse" />
    </>);
  }
  return (
    <div ref={ref} className="scene">
      <svg viewBox="0 0 300 220" role="img" aria-label={`${Math.round(pct)}% of the group goal`}>{art}</svg>
    </div>
  );
}

/** The world, slowly turning, with the group's distance drawn around it. */
function Globe({ pct, ride }: { pct: number; ride: boolean }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const p = seen ? pct / 100 : 0;
  const R = 92, L = 2 * Math.PI * R, ang = -90 + p * 360;
  const mx = 150 + R * Math.cos((ang * Math.PI) / 180), my = 112 + R * Math.sin((ang * Math.PI) / 180);
  const land = 'M10 40 c20 -14 46 -10 58 4 c10 12 -6 24 4 36 c8 10 -10 22 -24 14 c-14 -8 -30 4 -40 -10 c-8 -12 -14 -30 2 -44z M110 20 c18 -6 40 2 44 16 c4 14 -14 18 -6 30 c8 12 2 30 -14 30 c-14 0 -14 -18 -26 -24 c-12 -6 -18 -22 -10 -34 c4 -8 6 -16 12 -18z M190 60 c14 -8 34 -2 38 12 c4 14 -10 26 -24 22 c-14 -4 -26 -24 -14 -34z';
  return (
    <div ref={ref} className="scene globe">
      <svg viewBox="0 0 300 224" role="img" aria-label={`${Math.round(pct)}% of the way around`}>
        <defs>
          <radialGradient id="gl-sea" cx=".35" cy=".3"><stop offset="0" stopColor="#7FD3FF" /><stop offset="1" stopColor="#1C5FB8" /></radialGradient>
          <clipPath id="gl-clip"><circle cx="150" cy="112" r="70" /></clipPath>
          <radialGradient id="gl-shade" cx=".7" cy=".75"><stop offset=".5" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".35" /></radialGradient>
        </defs>
        <circle cx="150" cy="112" r="78" fill="rgba(255,255,255,.1)" />
        <circle cx="150" cy="112" r="70" fill="url(#gl-sea)" />
        <g clipPath="url(#gl-clip)"><g className="gl-spin" transform="translate(80 70)">
          <path d={land} fill="#6ED37A" /><path d={land} fill="#6ED37A" transform="translate(240 0)" />
        </g></g>
        <circle cx="150" cy="112" r="70" fill="url(#gl-shade)" />
        <circle cx="150" cy="112" r={R} fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="3" strokeDasharray="3 6" />
        <circle cx="150" cy="112" r={R} fill="none" stroke="#FFD166" strokeWidth="5" strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - p)}
          transform="rotate(-90 150 112)" style={{ transition: 'stroke-dashoffset 1.8s cubic-bezier(.2,.8,.2,1)' }} />
        <g style={{ transform: `translate(${mx}px, ${my}px)`, transition: 'transform 1.8s cubic-bezier(.2,.8,.2,1)' }}>
          <circle r="14" fill="#FFD166" opacity=".35" className="sc-pulse" />
          <circle r="9" fill="#FFD166" stroke="#fff" strokeWidth="3" />
          <text y="4" textAnchor="middle" fontSize="9" fontWeight="900" fill="#5A3A00">{ride ? '🚲' : '👟'}</text>
        </g>
        <circle cx="150" cy={112 - R} r="5" fill="#fff" />
      </svg>
    </div>
  );
}
