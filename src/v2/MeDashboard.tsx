import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { TrophyRack } from '../components/TrophyRack';
import { useStore } from '../lib/store';
import { useSession } from '../lib/session';
import { addDays, fmtRange, parse, today } from '../lib/dates';
import { progress, status } from '../lib/progress';
import type { Challenge } from '../lib/types';
import { toneOf } from './palette';
import { lookOf } from '../lib/look';
import { Columns, Num } from './viz';
import { samplesOn, setSamples } from './samples';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The member's own year at a glance (the app keeps one year of data). */
export function MeDashboard() {
  const nav = useNavigate();
  const { user, profile } = useSession();
  const { challenges, allActivities, logs, isAdmin, reload } = useStore();
  const name = profile?.full_name || user?.name || 'You';
  const where = [profile?.city, profile?.state, profile?.country].filter(Boolean).join(', ');
  const from = addDays(today(), -365);

  const y = useMemo(() => {
    const mine = challenges.filter((c) => c.joined && c.end_date >= from && status(c) !== 'cancelled' && status(c) !== 'upcoming');
    const ps = new Map(mine.map((c) => [c.id, progress(c, allActivities, logs)]));
    const finished = mine.filter((c) => ps.get(c.id)!.done).length;
    const goodDays = mine.filter((c) => c.category === 'habit').reduce((s, c) => s + ps.get(c.id)!.metDays.length, 0);
    const acts = allActivities.filter((a) => a.date >= from && !a.removed_at);
    const km = acts.reduce((s, a) => s + a.km, 0);
    // Active days per month, last 12 months (an activity, or a habit day that counted).
    const active = new Set<string>([...acts.map((a) => a.date), ...mine.flatMap((c) => ps.get(c.id)!.metDays)]);
    const now = new Date();
    const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
    const perMonth = months.map(({ y: yy, m }) => [...active].filter((d) => { const x = parse(d); return x.getFullYear() === yy && x.getMonth() === m; }).length);
    return { mine, ps, finished, goodDays, km, activeDays: active.size, months, perMonth };
  }, [challenges, allActivities, logs, from]);

  const [sampleOn, setSampleOn] = useState(samplesOn());
  const list = [...y.mine].sort((a, b) => b.start_date.localeCompare(a.start_date));

  return (
    <div className="stack loose">
      <div className="v-me v-rise">
        <span className="ring"><Avatar name={name} size={68} /></span>
        <div style={{ minWidth: 0 }}>
          <h1>{name}</h1>
          <p>{where || 'Add where you live in Settings'}</p>
        </div>
      </div>

      <section className="v-rise" style={{ animationDelay: '.05s' }}>
        <div className="v-sec-h"><h2>Your year</h2><span>Last 12 months</span></div>
        <div className="v-bento">
          <div className="v-tile tone t-coral"><span className="ic"><Icon name="trophy" /></span><span className="k">Challenges</span><span className="big"><Num value={y.mine.length} /></span><span className="s">{y.finished} finished the goal</span></div>
          <div className="v-tile tone t-mint"><span className="ic"><Icon name="check" /></span><span className="k">Active days</span><span className="big"><Num value={y.activeDays} /></span><span className="s">days you showed up</span></div>
          <div className="v-tile tone t-lime"><span className="ic"><Icon name="walk" /></span><span className="k">Distance</span><span className="big"><Num value={y.km} decimals={0} /><small>km</small></span><span className="s">walked, run and ridden</span></div>
          <div className="v-tile tone t-lavender"><span className="ic"><Icon name="sparkle" /></span><span className="k">Good habit days</span><span className="big"><Num value={y.goodDays} /></span><span className="s">goal met</span></div>
        </div>
      </section>

      <div className="v-panel v-rise" style={{ animationDelay: '.1s' }}>
        <h3>Active days each month</h3>
        <p className="sub">Every bar is a month you kept going</p>
        <Columns height={130} color="var(--sun)" highlight={11}
          rows={y.months.map(({ m }, i) => ({ label: MON[m].slice(0, 1), value: y.perMonth[i], title: `${MON[m]}: ${y.perMonth[i]} active days` }))} />
      </div>

      <TrophyRack />

      {list.length ? (
        <section>
          <div className="v-sec-h"><h2>Your challenges</h2><span>{list.length} this year</span></div>
          <div className="v-past">
            {list.map((c) => <PastRow key={c.id} c={c} pct={y.ps.get(c.id)!.pct} done={y.ps.get(c.id)!.done} onOpen={() => nav(`/c/${c.id}`)} />)}
          </div>
        </section>
      ) : null}

      {isAdmin ? (
        <button className="v-switch" role="switch" aria-checked={sampleOn}
          onClick={async () => { const v = !sampleOn; setSamples(v); setSampleOn(v); await reload(); }}>
          <span className="v-bub" style={{ ['--tc' as string]: 'var(--sun)' }}><Icon name="sparkle" /></span>
          <span style={{ minWidth: 0 }}>
            <span className="strong" style={{ display: 'block' }}>Sample challenges</span>
            <span className="small muted">Try the dashboards with made-up members. Only on this phone; nothing is saved to the app.</span>
          </span>
          <span className="knob" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

function PastRow({ c, pct, done, onOpen }: { c: Challenge; pct: number; done: boolean; onOpen: () => void }) {
  const st = status(c);
  return (
    <button className={`t-${toneOf(c)}`} onClick={onOpen}>
      <span className="v-bub"><Icon name={lookOf(c).icon} /></span>
      <span className="grow">
        <span className="t">{c.title}</span>
        <span className="s">{fmtRange(c.start_date, c.end_date)}</span>
        <span className="v-meter" style={{ display: 'block' }}><i style={{ width: `${pct}%` }} /></span>
      </span>
      <span className={`v-pill${done ? ' ok' : st === 'active' ? ' live' : ''}`}>{done ? 'Done ✓' : st === 'active' ? 'Live' : `${Math.round(pct)}%`}</span>
    </button>
  );
}
