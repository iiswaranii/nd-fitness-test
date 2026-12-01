import { useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { dayMet, fmtAmount, fmtClock, habitByKey } from '../lib/habits';
import { today } from '../lib/dates';
import { totalDays } from '../lib/progress';
import type { Activity, Challenge, HabitLog } from '../lib/types';
import { toneOf } from './palette';
import { targetOf } from './quick';
import { Num, useInView } from './viz';

/** How much of today's goal is done for one challenge, 0–100. */
export function todayPct(c: Challenge, logs: HabitLog[], acts: Activity[]): number {
  const t = today();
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
