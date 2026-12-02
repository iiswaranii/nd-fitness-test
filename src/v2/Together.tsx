import { habitByKey } from '../lib/habits';
import { dayOf, totalDays } from '../lib/progress';
import type { Challenge } from '../lib/types';
import { targetOf } from './quick';
import { JourneyPath } from './Journey';
import { Num, useInView } from './viz';
import { Icon } from '../components/Icon';
import { lookOf } from '../lib/look';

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
    title = 'Together, let’s light up the board';
    line = `Every square is ${fmt(goal / 100)} good days from the sangat.`;
  }
  const pct = goal ? Math.min(100, (done / goal) * 100) : 0;

  return (
    <section className="v-together v-rise">
      <span className="k">Group goal · day {dayOf(c)} of {N}</span>
      <h3>{title}</h3>
      {water ? <Jar pct={pct} /> : road ? <div className="road"><JourneyPath pct={pct} height={150} label={`${Math.round(pct)}% of the group goal`} /></div> : <Mosaic pct={pct} icon={lookOf(c).icon} />}
      <div className="nums">
        <div><b><Num value={done} decimals={done < 100 ? 1 : 0} /></b><span>of {fmt(goal)} {unit}</span></div>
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

/** 100 squares; each lights up as the sangat's good days add up. */
function Mosaic({ pct, icon }: { pct: number; icon: string }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const on = Math.floor(pct);
  return (
    <div ref={ref} className="mosaic" role="img" aria-label={`${on} of 100 squares lit`}>
      {Array.from({ length: 100 }, (_, i) => (
        <span key={i} className={seen && i < on ? 'on' : ''} style={{ transitionDelay: `${Math.min(i, on) * 18}ms` }}>
          {i === on - 1 && seen ? <Icon name={icon} /> : null}
        </span>
      ))}
    </div>
  );
}
