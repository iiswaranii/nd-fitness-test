import { useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { fmtAmount, habitByKey } from '../lib/habits';
import { parse, today } from '../lib/dates';
import { totalDays, unitOf, type Progress } from '../lib/progress';
import type { Challenge } from '../lib/types';
import { targetOf } from './quick';
import { useDaily } from './Journey';
import { useInView } from './viz';

const shortDay = (d: string) => parse(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
type Mode = 'total' | 'daily';
const nice = (m: number) => { const p = 10 ** Math.floor(Math.log10(m || 1)); const f = m / p; return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => f <= x + 1e-9)!) * p; };
const short = (v: number) => (v >= 10000 ? `${(v / 1000).toFixed(0)}K` : v >= 1000 ? `${(v / 1000).toFixed(1).replace(/\.0$/, '')}K` : v % 1 ? v.toFixed(1) : String(v));

/** A smooth line that never dips or overshoots between days (monotone curve). */
function curve(q: [number, number][]) {
  if (!q.length) return ''; const n = q.length, m: number[] = [], t: number[] = [];
  for (let i = 0; i < n - 1; i++) m.push((q[i + 1][1] - q[i][1]) / (q[i + 1][0] - q[i][0]));
  for (let i = 0; i < n; i++) t.push(i === 0 ? m[0] ?? 0 : i === n - 1 ? m[n - 2] : m[i - 1] * m[i] <= 0 ? 0 : (2 * m[i - 1] * m[i]) / (m[i - 1] + m[i]));
  let d = `M${q[0][0].toFixed(1)},${q[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) { const h = (q[i + 1][0] - q[i][0]) / 3; d += `C${(q[i][0] + h).toFixed(1)},${(q[i][1] + t[i] * h).toFixed(1)} ${(q[i + 1][0] - h).toFixed(1)},${(q[i + 1][1] - t[i + 1] * h).toFixed(1)} ${q[i + 1][0].toFixed(1)},${q[i + 1][1].toFixed(1)}`; }
  return d;
}

/**
 * The challenge's stats chart: touch or drag along it to see any day. "Total" climbs toward the goal
 * (dashed = steady pace); "Each day" shows what you did that day (dashed = your daily goal).
 */
export function StatChart({ c, p }: { c: Challenge; p: Progress }) {
  const { logs } = useStore();
  const { days, per, met } = useDaily(c);
  const h = habitByKey(c.habit_key);
  const amountHabit = !!h && h.kind === 'amount' && h.key !== 'weigh-in';
  const canDaily = c.category === 'activity' || amountHabit;
  const [mode, setMode] = useState<Mode>('total');
  const [sel, setSel] = useState<number | null>(null);
  const [ref, seen] = useInView<HTMLDivElement>();
  const box = useRef<SVGSVGElement>(null);
  const N = totalDays(c);

  const daily = useMemo(() => {
    if (c.category === 'activity') return per;
    if (amountHabit) return days.map((d) => logs.find((l) => l.challenge_id === c.id && l.date === d)?.value ?? 0);
    return met.map((m) => (m ? 1 : 0));
  }, [c, per, days, logs, met, amountHabit]);
  const totals = useMemo(() => { let s = 0; return (c.category === 'activity' ? per : met.map((m) => (m ? 1 : 0))).map((v) => (s += v)); }, [c.category, per, met]);
  const vals = mode === 'daily' ? daily : totals;
  const goalLine = mode === 'daily' ? (c.category === 'activity' ? c.my_daily_target ?? c.target / N : h ? targetOf(c, h) : 0) : null;

  const W = 340, H = 200, L = 34, R = 8, T = 16, B = 24;
  const xN = N;
  const step = nice((Math.max(...vals, goalLine ?? 0, mode === 'total' ? c.target : 0, 1) * 1.02) / 4);
  const top = step * 4, slot = (W - L - R) / xN;
  const x = (i: number) => (mode === 'daily' ? L + slot * (i + .5) : L + (xN <= 1 ? 0 : (i / (xN - 1)) * (W - L - R)));
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const pts = vals.map((v, i) => [x(i), y(v)] as [number, number]);
  const last = vals.length - 1;
  const i = sel ?? last;
  const day = (d: string) => (d === today() ? 'Today' : parse(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));

  const pick = (clientX: number) => {
    const r = box.current!.getBoundingClientRect(), px = ((clientX - r.left) / r.width) * W;
    setSel(Math.max(0, Math.min(last, mode === 'daily' ? Math.floor((px - L) / slot) : Math.round(((px - L) / (W - L - R)) * (xN - 1)))));
  };
  const valText = (v: number) => (c.category === 'activity' ? `${v.toFixed(1)} ${unitOf(c)}` : amountHabit && mode === 'daily' ? fmtAmount(v, h!.unit) : `${v} ${v === 1 ? 'good day' : 'good days'}`);
  const dayText = (k: number) => (days[k] === today() ? 'Today' : parse(days[k]).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }));

  if (last < 0) return null;
  // How far ahead of (or behind) a steady pace, in days.
  const gap = p.value - (c.target * days.length) / N, by = Math.round(gap / (c.target / N));
  const title = p.done ? 'Goal reached' : by >= 1 ? `${by} ${by === 1 ? 'day' : 'days'} ahead of a steady pace` : by <= -1 ? `${-by} ${by === -1 ? 'day' : 'days'} behind a steady pace` : 'Right on a steady pace';
  const met2 = mode === 'daily' && goalLine ? vals.filter((v) => (h?.dir === 'atMost' ? v <= goalLine : v >= goalLine)).length : 0;
  return (
    <section ref={ref} className={`v-panel v-schart v-rise${seen ? ' in' : ''}`}>
      <div className="hd">
        <div className="grow"><h3 className="v-h">{mode === 'total' ? title : `Goal met on ${met2} of ${vals.length} days`}</h3><p className="v-p">{mode === 'total' ? 'Dashed line: the same amount every day' : 'Dashed line: your goal for a day'}</p></div>
      </div>
      <div className="plot">
        <svg ref={box} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${mode === 'total' ? 'Running total' : 'Each day'}: ${dayText(i)} ${valText(vals[i])}`}
          onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture?.(e.pointerId); pick(e.clientX); }}
          onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.pressure > 0) pick(e.clientX); }}>
          {[0, 1, 2, 3, 4].map((k) => <g key={k}><line x1={L} x2={W - R} y1={y(step * k)} y2={y(step * k)} className={k ? 'grid' : 'base'} /><text x={L - 7} y={y(step * k) + 3.5} textAnchor="end" className="ax">{short(step * k)}</text></g>)}
          {mode === 'total' ? (
            <g key="t">
              <line x1={x(0)} y1={y(c.target / N)} x2={x(N - 1)} y2={y(c.target)} className="pace" /><circle cx={x(N - 1)} cy={y(c.target)} r="3.5" className="goal" />
              <text x={W - R} y={y(c.target) - 8} textAnchor="end" className="ax gl">Goal {short(c.target)}</text>
              <path d={`${curve(pts)}L${pts[last][0]},${H - B}L${pts[0][0]},${H - B}Z`} className="area" />
              <path d={curve(pts)} className="ln" pathLength={1} />
            </g>
          ) : (
            <g key="d">
              {vals.map((v, k) => v > 0 ? <rect key={k} x={x(k) - Math.min(6, slot * .36)} width={Math.min(12, slot * .72)} y={y(v)} height={Math.max(2, y(0) - y(v))} rx={Math.min(3, slot * .3)}
                className={`vb${(h?.dir === 'atMost' ? v <= (goalLine ?? 0) : v >= (goalLine ?? 0)) ? ' met' : ''}${k === i ? ' on' : ''}`} style={{ animationDelay: `${k * (380 / vals.length)}ms` }} /> : <circle key={k} cx={x(k)} cy={y(0) - 3} r="1.6" className="nil" />)}
              {goalLine ? <line x1={L} x2={W - R} y1={y(goalLine)} y2={y(goalLine)} className="pace" /> : null}
            </g>
          )}
          <text x={x(0)} y={H - 6} textAnchor={mode === 'daily' ? 'middle' : 'start'} className="ax">{shortDay(days[0])}</text>
          {last > N * .22 && last < N * .82 ? <text x={x(last)} y={H - 6} textAnchor="middle" className="ax now">{day(days[last])}</text> : null}
          <text x={W - R} y={H - 6} textAnchor="end" className="ax">{shortDay(c.end_date)}</text>
          {mode === 'total' ? <g className="mk" style={{ transform: `translate(${x(i)}px, ${y(vals[i])}px)` }}><line y1="0" y2={H - B - y(vals[i])} className="cursor" /><circle r="6.5" className="dot" /></g> : null}
        </svg>
        <div className="tip" style={{ left: `clamp(48px, ${(x(i) / W) * 100}%, calc(100% - 48px))`, top: `${(Math.min(y(vals[i]), H - B - 14) / H) * 100}%` }}>
          <b>{valText(vals[i])}</b><span>{dayText(i)}</span>
        </div>
      </div>
      {canDaily ? (
        <div className="seg" role="tablist" data-on={mode}>
          {(['total', 'daily'] as const).map((m) => <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setSel(null); }}>{m === 'total' ? 'Running total' : 'Each day'}</button>)}
        </div>
      ) : null}
    </section>
  );
}
