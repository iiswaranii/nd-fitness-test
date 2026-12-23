import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { dayMet, habitByKey } from '../lib/habits';
import { addDays, diffDays, parse, today } from '../lib/dates';
import { totalDays, type Progress } from '../lib/progress';
import { amountOf } from '../lib/units';
import type { Challenge } from '../lib/types';
import { targetOf } from './quick';
import { useInView } from './viz';

/** A winding road from start to finish. The walked part is solid, a marker shows where you are, flags mark 25/50/75%. */
export function JourneyPath({ pct, label, height = 150, compact = false }: { pct: number; label?: string; height?: number; compact?: boolean }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const path = useRef<SVGPathElement>(null);
  const [pts, setPts] = useState<{ me: [number, number]; flags: [number, number][] } | null>(null);
  const W = 320, H = height;
  const d = compact
    ? `M14 ${H - 18} C 90 ${H - 18}, 90 ${H * .35}, 165 ${H * .45} S 250 ${H * .2}, ${W - 18} 18`
    : `M16 ${H - 16} C 80 ${H - 10}, 70 ${H * .55}, 140 ${H * .58} S 230 ${H * .7}, 250 ${H * .38} S 290 18, ${W - 18} 20`;
  const p = Math.max(0, Math.min(100, pct));
  useLayoutEffect(() => {
    const el = path.current;
    if (!el || typeof el.getTotalLength !== 'function') return;
    const L = el.getTotalLength();
    const at = (f: number) => { const q = el.getPointAtLength(L * f); return [q.x, q.y] as [number, number]; };
    setPts({ me: at(p / 100), flags: [at(.25), at(.5), at(.75)] });
  }, [p, d]);
  return (
    <div ref={ref} className="v-journey">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label ?? `${Math.round(p)}% of the way`}>
        <path d={d} fill="none" stroke="var(--road)" strokeWidth={compact ? 10 : 14} strokeLinecap="round" />
        <path d={d} fill="none" stroke="var(--road-dash)" strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round" />
        <path ref={path} d={d} fill="none" stroke="var(--tc)" strokeWidth={compact ? 10 : 14} strokeLinecap="round" pathLength={100}
          strokeDasharray="100" strokeDashoffset={seen ? 100 - p : 100} style={{ transition: 'stroke-dashoffset 1.4s cubic-bezier(.2,.8,.2,1)' }} />
        {pts?.flags.map(([x, y], i) => {
          const got = p >= (i + 1) * 25;
          return (
            <g key={i} transform={`translate(${x} ${y})`} style={{ opacity: seen ? 1 : 0, transition: `opacity .4s ${.4 + i * .2}s` }}>
              <circle r={compact ? 7 : 9} fill={got ? 'var(--tc)' : 'var(--surface)'} stroke="var(--tc)" strokeWidth="2.5" />
              {!compact ? <text y="4" textAnchor="middle" fontSize="9" fontWeight="800" fill={got ? '#fff' : 'var(--tc)'}>{(i + 1) * 25}</text> : null}
            </g>
          );
        })}
        <g transform={`translate(${W - 18} ${compact ? 18 : 20})`}>
          <line x1="0" y1="2" x2="0" y2="-20" stroke="var(--ti)" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M0 -20 L16 -15 L0 -9 Z" fill={p >= 100 ? 'var(--gold)' : 'var(--ti)'} />
        </g>
        {pts ? (
          <g style={{ transform: `translate(${seen ? pts.me[0] : 16}px, ${seen ? pts.me[1] : H - 16}px)`, transition: 'transform 1.4s cubic-bezier(.2,.8,.2,1)' }}>
            <circle r={compact ? 11 : 15} fill="var(--tc)" className="v-me-halo" />
            <circle r={compact ? 7 : 10} fill="#fff" />
            <circle r={compact ? 4 : 5.5} fill="var(--tc)" />
          </g>
        ) : null}
      </svg>
    </div>
  );
}

/** Day-by-day amounts of a challenge, from its first day to today. */
export function useDaily(c: Challenge): { days: string[]; per: number[]; met: (boolean | null)[] } {
  const { logs, allActivities } = useStore();
  return useMemo(() => {
    const end = c.end_date < today() ? c.end_date : today();
    const days: string[] = [];
    for (let d = c.start_date; d <= end; d = addDays(d, 1)) days.push(d);
    if (c.category === 'activity') {
      const acts = allActivities.filter((a) => a.sport === c.sport && a.date >= c.start_date && a.date <= end && !a.removed_at);
      const per = days.map((d) => acts.filter((a) => a.date === d).reduce((s, a) => s + amountOf(c, a), 0));
      return { days, per, met: per.map((v) => (v > 0 ? true : null)) };
    }
    const h = habitByKey(c.habit_key);
    const t = h ? targetOf(c, h) : 0;
    const mine = logs.filter((l) => l.challenge_id === c.id);
    const met = days.map((d) => { const l = mine.find((x) => x.date === d); return l ? (h ? dayMet(h, t, l.value) : l.value > 0) : null; });
    return { days, per: met.map((m) => (m ? 1 : 0)), met };
  }, [c, logs, allActivities]);
}

/** "Your climb": what you've done so far against a steady pace to the goal. Goes up and up. */
export function PaceChart({ c, p }: { c: Challenge; p: Progress }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const { days, per } = useDaily(c);
  const N = totalDays(c);
  const W = 320, H = 150, padB = 18, padT = 12;
  const cum: number[] = [];
  per.reduce((s, v, i) => (cum[i] = s + v), 0);
  const top = Math.max(c.target, cum[cum.length - 1] ?? 0) * 1.05 || 1;
  const x = (i: number) => (N <= 1 ? 0 : (i / (N - 1)) * W);
  const y = (v: number) => H - padB - (v / top) * (H - padB - padT);
  const line = cum.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const expected = (c.target * days.length) / N;
  const perDay = c.target / N;
  const diff = p.value - expected;
  const daysAhead = perDay ? Math.round(diff / perDay) : 0;
  const msg = p.done ? 'Goal reached. Everything from here is a bonus!'
    : daysAhead >= 1 ? `You’re ${daysAhead} ${daysAhead === 1 ? 'day' : 'days'} ahead of pace`
    : daysAhead <= -1 ? `${-daysAhead} ${daysAhead === -1 ? 'day' : 'days'} behind pace. A good day today closes the gap.`
    : 'Right on pace. Keep it steady!';
  const last = cum.length - 1;
  return (
    <div ref={ref} className="v-panel">
      <h3>Your climb</h3>
      <p className="sub" style={{ color: daysAhead >= 0 || p.done ? 'var(--ok)' : 'var(--warn)' }}>{msg}</p>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block', overflow: 'visible' }} role="img" aria-label={`${msg}. Dashed line: steady pace to the goal.`}>
        <line x1="0" x2={W} y1={y(c.target)} y2={y(c.target)} stroke="var(--line-strong)" strokeDasharray="3 5" />
        <text x={W} y={y(c.target) - 5} textAnchor="end" fontSize="10" fontWeight="700" fill="var(--muted)">Goal</text>
        <line x1={x(0)} y1={y(0)} x2={x(N - 1)} y2={y(c.target)} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="5 5" opacity=".6" />
        {last >= 0 ? (
          <>
            <path d={`${line} L${x(last)},${H - padB} L0,${H - padB} Z`} fill="var(--tc)" opacity={seen ? .16 : 0} style={{ transition: 'opacity .8s .4s' }} />
            <path d={line} fill="none" stroke="var(--tc)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" pathLength={1}
              strokeDasharray="1" strokeDashoffset={seen ? 0 : 1} style={{ transition: 'stroke-dashoffset 1.3s cubic-bezier(.2,.8,.2,1)' }} />
            <circle cx={x(last)} cy={y(cum[last])} r="6" fill="var(--tc)" stroke="var(--surface)" strokeWidth="3" style={{ opacity: seen ? 1 : 0, transition: 'opacity .3s 1.2s' }} />
          </>
        ) : null}
        <text x="0" y={H - 2} fontSize="10" fontWeight="700" fill="var(--muted)">Day 1</text>
        <text x={W} y={H - 2} textAnchor="end" fontSize="10" fontWeight="700" fill="var(--muted)">Day {N}</text>
      </svg>
    </div>
  );
}

/** Only the challenge's own days, from day 1 to the last day, as one chain. */
export function DayChain({ c }: { c: Challenge }) {
  const { met } = useDaily(c);
  const N = totalDays(c);
  const t = today();
  const todayIdx = diffDays(c.start_date, t);
  const cols = N <= 14 ? N : N <= 31 ? Math.ceil(N / 2) : 15;
  const good = met.filter((m) => m).length;
  return (
    <div className="v-panel">
      <h3>Your chain</h3>
      <p className="sub">{good} of {N} days · don’t break the chain</p>
      <div className="v-chain" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {Array.from({ length: N }, (_, i) => {
          const m = met[i];
          const cls = i > todayIdx ? 'fut' : m ? 'ok' : m === false ? 'no' : i === todayIdx ? 'todo' : 'gap';
          return <span key={i} className={`${cls}${i === todayIdx ? ' now' : ''}`} style={{ animationDelay: `${i * 25}ms` }}
            title={`Day ${i + 1} · ${parse(addDays(c.start_date, i)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`}>{i + 1}</span>;
        })}
      </div>
      <div className="v-chain-key"><span><i className="ok" />Done</span><span><i className="no" />Missed</span><span><i className="gap" />Not logged</span><span><i className="fut" />Coming up</span></div>
    </div>
  );
}

/** One kilometre stone, like those beside Indian roads: a coloured cap on a white stone, with the number painted on. */
function Stone({ big, small, got }: { big: string; small: string; got: boolean }) {
  return (
    <svg viewBox="0 0 64 80" aria-hidden="true">
      <path d="M8 78V30C8 13 18 4 32 4S56 13 56 30V78Z" className={got ? 'st' : 'st off'} />
      {got ? <><path d="M8 34V30C8 13 18 4 32 4S56 13 56 30V34Z" className="cap" /><path d="M48 8C53 13 56 20 56 30V78H50V30C50 20 50 13 48 8Z" className="side" /></> : null}
      <text x="32" y="59" textAnchor="middle" className="n">{big}</text><text x="32" y="71" textAnchor="middle" className="u">{small}</text>
    </svg>
  );
}

/** Small wins inside one challenge, as stones along the road. */
export function Milestones({ c, p }: { c: Challenge; p: Progress }) {
  const { met } = useDaily(c);
  const [ref, seen] = useInView<HTMLElement>();
  let best = 0, run = 0;
  met.forEach((m) => { run = m ? run + 1 : 0; best = Math.max(best, run); });
  const list = [
    { big: '1', small: 'day', name: 'First day', got: met.some((m) => m) },
    { big: '3', small: 'days', name: '3 in a row', got: best >= 3 },
    { big: '7', small: 'days', name: '7 in a row', got: best >= 7 },
    { big: '½', small: 'way', name: 'Halfway', got: p.pct >= 50 },
    { big: 'All', small: 'done', name: 'Finished', got: p.done },
  ];
  const n = list.filter((x) => x.got).length, next = list.find((x) => !x.got);
  return (
    <section ref={ref} className={`v-panel v-stones v-rise${seen ? ' in' : ''}`}>
      <h3 className="v-h">{n === list.length ? 'You passed every milestone' : n ? `${n} of ${list.length} milestones passed` : 'Your first milestone is one good day away'}</h3>
      {next && n ? <p className="v-p">Next: {next.name === 'Finished' ? 'the finish line' : next.name.toLowerCase()}</p> : null}
      <div className="row">{list.map((m, i) => <div key={m.name} className={m.got ? 'got' : ''} style={{ ['--i' as string]: i }}><Stone big={m.big} small={m.small} got={m.got} /><span>{m.name}</span></div>)}</div>
    </section>
  );
}
