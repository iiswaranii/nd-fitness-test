import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { dayMet, fmtAmount, fmtClock, habitByKey } from '../lib/habits';
import { today } from '../lib/dates';
import { dayOf, progress, totalDays, unitOf } from '../lib/progress';
import { fmtNum } from '../lib/units';
import type { Activity, Challenge, HabitLog } from '../lib/types';
import { toneOf } from './palette';
import { targetOf } from './quick';
import { Num, useInView } from './viz';

/** How much of today's goal is done for one challenge, 0–100. */
export function todayPct(c: Challenge, logs: HabitLog[], acts: Activity[], on?: string): number {
  const t = on ?? today();
  if (c.category === 'activity') {
    const km = acts.filter((a) => a.sport === c.sport && a.date === t).reduce((s, a) => s + a.km, 0);
    const goal = c.my_daily_target ?? (c.metric === 'distance' ? c.target / totalDays(c) : c.daily_min || c.min_km || 1);
    return goal ? Math.min(100, (km / goal) * 100) : km > 0 ? 100 : 0;
  }
  const h = habitByKey(c.habit_key);
  const l = logs.find((x) => x.challenge_id === c.id && x.date === t);
  if (!h || !l) return 0;
  const tg = targetOf(c, h);
  if (h.kind === 'amount' && h.dir !== 'atMost' && h.key !== 'weigh-in' && tg) return Math.min(100, (l.value / tg) * 100);
  return dayMet(h, tg, l.value) ? 100 : 0;
}

function todayText(c: Challenge, logs: HabitLog[], acts: Activity[]): string {
  const t = today();
  if (c.category === 'activity') {
    const km = acts.filter((a) => a.sport === c.sport && a.date === t).reduce((s, a) => s + a.km, 0);
    const goal = c.my_daily_target ?? (c.metric === 'distance' ? c.target / totalDays(c) : 0);
    return `${km.toFixed(1)}${goal ? ` / ${goal.toFixed(1)}` : ''} km`;
  }
  const h = habitByKey(c.habit_key)!;
  const l = logs.find((x) => x.challenge_id === c.id && x.date === t);
  if (!l) return 'Not yet';
  if (h.kind === 'amount') return `${fmtAmount(l.value)} / ${fmtAmount(targetOf(c, h), h.unit)}`;
  if (h.kind === 'time') return fmtClock(l.value);
  return dayMet(h, targetOf(c, h), l.value) ? 'Done' : 'Missed';
}

/** Today's rings: one ring per challenge, closing as you finish each one. */
export function TodayRings({ items }: { items: Challenge[] }) {
  const nav = useNavigate();
  const { logs, activities } = useStore();
  const [ref, seen] = useInView<HTMLDivElement>();
  const shown = items.slice(0, 4);
  const pcts = shown.map((c) => todayPct(c, logs, activities));
  const done = items.filter((c) => todayPct(c, logs, activities) >= 100).length;
  const size = 168, stroke = shown.length > 3 ? 12 : 15, gap = 4;
  const all = done === items.length && items.length > 0;
  return (
    <div ref={ref} className={`v-rings v-rise${all ? ' all' : ''}`}>
      <div className="v-rings-art" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${done} of ${items.length} done today`}>
          {shown.map((c, i) => {
            const r = size / 2 - stroke / 2 - i * (stroke + gap);
            const L = 2 * Math.PI * r;
            return (
              <g key={c.id} className={`t-${toneOf(c)}`}>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--tb)" strokeWidth={stroke} />
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--tc)" strokeWidth={stroke} strokeLinecap="round"
                  strokeDasharray={L} strokeDashoffset={seen ? L * (1 - Math.max(pcts[i], .5) / 100) : L} transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  style={{ transition: `stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1) ${i * .12}s`, opacity: pcts[i] ? 1 : 0 }} />
              </g>
            );
          })}
        </svg>
        <div className="v-rings-c">{all ? <b>🎉</b> : <b><Num value={done} /><small>/{items.length}</small></b>}<span>{all ? 'all done!' : 'done today'}</span></div>
      </div>
      <div className="v-rings-key">
        {items.map((c) => {
          const pct = todayPct(c, logs, activities);
          return (
            <button key={c.id} className={`t-${toneOf(c)}`} onClick={() => nav(`/c/${c.id}`)}>
              <i />
              <span className="n">{c.category === 'habit' ? habitByKey(c.habit_key)?.name ?? c.title : c.title}</span>
              <span className="v">{pct >= 100 ? '✓ ' : ''}{todayText(c, logs, activities)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One card per challenge, swipe to see the next: outer ring = whole challenge, inner ring = today. */
export function RingCards({ items }: { items: Challenge[] }) {
  const nav = useNavigate();
  const { logs, activities, allActivities } = useStore();
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const onScroll = () => {
    const el = ref.current; if (!el || !el.firstElementChild) return;
    const w = (el.firstElementChild as HTMLElement).offsetWidth + 12;
    setI(Math.max(0, Math.min(items.length - 1, Math.round(el.scrollLeft / w))));
  };
  return (
    <section className="v-rise">
      <div className={`v-rcards${items.length === 1 ? ' one' : ''}`} ref={ref} onScroll={onScroll}>
        {items.map((c) => {
          const p = progress(c, allActivities, logs);
          const td = todayPct(c, logs, activities);
          return (
            <button key={c.id} className={`v-rcard t-${toneOf(c)}`} onClick={() => nav(`/c/${c.id}`)} aria-label={`${c.title}: ${Math.floor(p.pct)}% done, today ${Math.round(td)}%. Open`}>
              <DualRing total={p.pct} today={td} />
              <span className="info">
                <span className="t">{c.title}</span>
                <span className="row"><i className="o" /><span><b><Num value={p.value} decimals={p.value % 1 ? 1 : 0} /></b> / {fmtNum(c.target)} {unitOf(c)}<small>{p.done ? 'Goal complete!' : `Day ${dayOf(c)} of ${totalDays(c)}`}</small></span></span>
                <span className="row"><i className="t2" /><span><b>{td >= 100 ? 'Done ✓' : `${Math.round(td)}%`}</b> today<small>{todayText(c, logs, activities)}</small></span></span>
              </span>
            </button>
          );
        })}
      </div>
      {items.length > 1 ? <div className="v-dots" aria-hidden="true">{items.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div> : null}
    </section>
  );
}

function DualRing({ total, today: td }: { total: number; today: number }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const S = 132, w1 = 15, w2 = 12, r1 = S / 2 - w1 / 2, r2 = r1 - w1 / 2 - 5 - w2 / 2;
  const L1 = 2 * Math.PI * r1, L2 = 2 * Math.PI * r2;
  return (
    <div ref={ref} className="v-dual" style={{ width: S, height: S }}>
      <svg viewBox={`0 0 ${S} ${S}`} aria-hidden="true">
        <circle cx={S / 2} cy={S / 2} r={r1} fill="none" stroke="var(--tw)" strokeWidth={w1} />
        <circle cx={S / 2} cy={S / 2} r={r1} fill="none" stroke="var(--tc)" strokeWidth={w1} strokeLinecap="round" strokeDasharray={L1}
          strokeDashoffset={seen ? L1 * (1 - Math.max(.5, total) / 100) : L1} transform={`rotate(-90 ${S / 2} ${S / 2})`} style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1)', opacity: total ? 1 : 0 }} />
        <circle cx={S / 2} cy={S / 2} r={r2} fill="none" stroke="var(--tw)" strokeWidth={w2} />
        <circle cx={S / 2} cy={S / 2} r={r2} fill="none" stroke="var(--ok)" strokeWidth={w2} strokeLinecap="round" strokeDasharray={L2}
          strokeDashoffset={seen ? L2 * (1 - Math.max(.5, td) / 100) : L2} transform={`rotate(-90 ${S / 2} ${S / 2})`} style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1) .15s', opacity: td ? 1 : 0 }} />
      </svg>
      <div className="c"><b><Num value={Math.floor(total)} />%</b></div>
    </div>
  );
}
