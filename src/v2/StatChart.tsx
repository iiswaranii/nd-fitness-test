import { useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { useStore } from '../lib/store';
import { fmtAmount, habitByKey } from '../lib/habits';
import { parse, today } from '../lib/dates';
import { totalDays, unitOf, type Progress } from '../lib/progress';
import type { Challenge } from '../lib/types';
import { targetOf } from './quick';
import { useDaily } from './Journey';
import { Num, useInView } from './viz';

type Mode = 'total' | 'daily';
const nice = (m: number) => { const p = 10 ** Math.floor(Math.log10(m || 1)); const f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
const short = (v: number) => (v >= 10000 ? `${(v / 1000).toFixed(0)}K` : v >= 1000 ? `${(v / 1000).toFixed(1).replace(/\.0$/, '')}K` : v % 1 ? v.toFixed(1) : String(v));

/** Smooth line through points (Catmull-Rom → Bézier), so the chart reads as a curve, not a zig-zag. */
function curve(pts: [number, number][]) {
  if (!pts.length) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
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

  const W = 340, H = 210, L = 38, R = 10, T = 14, B = 26;
  const xN = mode === 'total' ? N : Math.max(vals.length, 2);
  const step = nice((Math.max(...vals, goalLine ?? 0, mode === 'total' ? c.target : 0, 1) * 1.05) / 4);
  const top = step * 4;
  const x = (i: number) => L + (xN <= 1 ? 0 : (i / (xN - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const pts = vals.map((v, i) => [x(i), y(v)] as [number, number]);
  const ticks = [0, .25, .5, .75, 1].map((f) => top * f);
  const last = vals.length - 1;
  const i = sel ?? last;
  const labelIdx = [...new Set(last < 4 ? [0, last] : last < 9 ? [0, Math.round(last / 2), last] : [0, Math.round(last / 3), Math.round((2 * last) / 3), last])];

  const pick = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    setSel(Math.max(0, Math.min(last, Math.round(((px - L) / (W - L - R)) * (xN - 1)))));
  };
  const valText = (v: number) => (c.category === 'activity' ? `${v.toFixed(1)} ${unitOf(c)}` : amountHabit && mode === 'daily' ? fmtAmount(v, h!.unit) : `${v} ${v === 1 ? 'good day' : 'good days'}`);
  const dayText = (k: number) => (days[k] === today() ? 'Today' : parse(days[k]).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }));
  const total = c.category === 'activity' ? p.km : amountHabit && mode === 'daily' ? daily.reduce((s, v) => s + v, 0) : p.metDays.length;

  if (last < 0) return null;
  return (
    <div ref={ref} className="v-schart v-rise">
      <div className="hd">
        <span className="ic"><Icon name={c.category === 'activity' ? c.sport ?? 'walk' : h?.kind === 'amount' ? 'drop' : 'check'} /></span>
        <div className="grow">
          <b><Num value={total} decimals={c.category === 'activity' && total % 1 ? 1 : 0} /></b>
          <span>{c.category === 'activity' ? `total ${unitOf(c)}` : amountHabit && mode === 'daily' ? `total ${h!.unit}` : 'good days so far'}</span>
        </div>
        {canDaily ? (
          <div className="seg" role="tablist">
            {(['total', 'daily'] as const).map((m) => <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setSel(null); }}>{m === 'total' ? 'Total' : 'Each day'}</button>)}
          </div>
        ) : null}
      </div>
      <div className="plot">
        <svg ref={box} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${mode === 'total' ? 'Running total' : 'Each day'}: ${dayText(i)} ${valText(vals[i])}`}
          onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture?.(e.pointerId); pick(e.clientX); }}
          onPointerMove={(e) => pick(e.clientX)}>
          {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 8} y={y(t) + 4} textAnchor="end" className="ax">{short(t)}</text></g>)}
          {mode === 'total' ? <line x1={x(0)} y1={y(0)} x2={x(N - 1)} y2={y(c.target)} className="pace" /> : null}
          {goalLine ? <line x1={L} x2={W - R} y1={y(goalLine)} y2={y(goalLine)} className="pace" /> : null}
          {mode === 'total' ? <text x={W - R} y={y(c.target) - 6} textAnchor="end" className="ax goal">Goal {short(c.target)}</text> : null}
          <path d={`${curve(pts)} L${pts[last][0]},${H - B} L${pts[0][0]},${H - B} Z`} className="area" style={{ opacity: seen ? 1 : 0 }} />
          <path d={curve(pts)} className="ln" pathLength={1} strokeDasharray={1} strokeDashoffset={seen ? 0 : 1} />
          {labelIdx.map((k) => <text key={k} x={x(k)} y={H - 6} textAnchor={k === 0 ? 'start' : k === last ? 'end' : 'middle'} className={`ax${k === i ? ' on' : ''}`}>{days[k] === today() ? 'Today' : parse(days[k]).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</text>)}
          <line x1={x(i)} x2={x(i)} y1={T} y2={H - B} className="cursor" />
          <circle cx={x(i)} cy={y(vals[i])} r="6" className="dot" />
        </svg>
        <div className="tip" style={{ left: `${(x(i) / W) * 100}%`, top: `${(y(vals[i]) / H) * 100}%` }}>
          <b>{valText(vals[i])}</b><span>{dayText(i)}</span>
        </div>
      </div>
      <p className="note">Touch the chart and slide to see any day.</p>
    </div>
  );
}
