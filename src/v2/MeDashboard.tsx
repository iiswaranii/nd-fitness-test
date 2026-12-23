import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { useStore } from '../lib/store';
import { useSession } from '../lib/session';
import { addDays, parse, today } from '../lib/dates';
import { progress, status } from '../lib/progress';
import { Num, useInView } from './viz';
import { isOwner, samplesOn, setSamples } from './samples';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The last 12 months, one row a month and one mark a day; the more you did, the deeper the colour. Touch a day to read it. */
function YearWall({ months, active }: { months: { y: number; m: number }[]; active: Map<string, number> }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const [sel, setSel] = useState<string | null>(null);
  const S = 10, L = 30, W = L + 31 * S, H = months.length * 13, t = today(), iso = (yy: number, m: number, d: number) => `${yy}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const lv = ['', '', '', '', '']; let pick: [number, number] | null = null;
  months.forEach(({ y, m }, r) => { const n = new Date(y, m + 1, 0).getDate(); for (let d = 1; d <= n; d++) { const k = iso(y, m, d); if (k > t) continue; const v = Math.min(4, active.get(k) ?? 0), x = L + (d - .5) * S, yy = r * 13 + 6.5, q = v ? 4.3 : 1.5; lv[v] += `M${x - q} ${yy}a${q} ${q} 0 1 0 ${q * 2} 0a${q} ${q} 0 1 0 ${-q * 2} 0`; if (k === sel) pick = [x, yy]; } });
  const at = (e: React.PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(), d = Math.floor((((e.clientX - b.left) / b.width) * W - L) / S) + 1, r = Math.floor((((e.clientY - b.top) / b.height) * H) / 13), mo = months[r]; if (!mo || d < 1 || d > new Date(mo.y, mo.m + 1, 0).getDate()) return; const k = iso(mo.y, mo.m, d); setSel(k > t ? null : k); };
  const n = sel ? active.get(sel) ?? 0 : 0;
  return (
    <div ref={ref} className={`v-wall${seen ? ' in' : ''}`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${active.size} active days in the last 12 months`} onPointerDown={at} onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.pressure > 0) at(e); }}>
        {months.map(({ m }, r) => <text key={r} x="0" y={r * 13 + 10}>{MON[m]}</text>)}
        <g className="ds">{lv.map((d, i) => (d ? <path key={i} d={d} className={`l${i}`} /> : null))}</g>
        {pick ? <circle cx={pick[0]} cy={pick[1]} r="6.4" className="sel" /> : null}
      </svg>
      <p>{sel ? `${parse(sel).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: ${n ? `${n} ${n === 1 ? 'thing' : 'things'} done` : 'a rest day'}` : 'Deeper colour means you did more that day'}</p>
    </div>
  );
}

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
    // How many things went well on each day (an activity, or a habit day that counted).
    const active = new Map<string, number>(); [...acts.map((a) => a.date), ...mine.flatMap((c) => ps.get(c.id)!.metDays)].forEach((d) => active.set(d, (active.get(d) ?? 0) + 1));
    const now = new Date();
    // From the first active month (at least the last three), so a new member doesn't see a wall of empty rows.
    const first = [...active.keys()].sort()[0] ?? today(), f = parse(first), show = Math.max(3, Math.min(12, (now.getFullYear() - f.getFullYear()) * 12 + now.getMonth() - f.getMonth() + 1));
    const months = Array.from({ length: show }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - show + 1 + i, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
    return { mine, ps, finished, goodDays, km, activeDays: active.size, active, months };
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
        {isAdmin ? <button className="v-chip" style={{ marginLeft: 'auto', border: 0 }} onClick={() => nav('/admin')}><Icon name="grid" />Admin</button> : null}
      </div>

      {y.activeDays === 0 ? (
        <div className="v-soon small v-rise">
          <span className="k">Your story starts here</span>
          <h2>Every day you show up will light up this page</h2>
          <p>Join a challenge, tick off your first day, and watch your year fill with colour.</p>
          <p className="q">“The best time to start was yesterday. The next best time is today.”</p>
        </div>
      ) : (
        <section className="v-panel v-yr v-rise" style={{ animationDelay: '.05s' }}>
          <p className="top"><b><Num value={y.activeDays} /></b><span>{y.activeDays === 1 ? 'day' : 'days'} you showed up<br />in the last 12 months</span></p>
          <YearWall months={y.months} active={y.active} />
          <dl>
            <div><dt>{y.mine.length === 1 ? 'Challenge' : 'Challenges'}</dt><dd><Num value={y.mine.length} /></dd><dd className="s">{y.finished ? `${y.finished} finished` : 'in progress'}</dd></div>
            <div><dt>Distance</dt><dd><Num value={Math.round(y.km)} /> km</dd><dd className="s">walk, run, ride</dd></div>
            <div><dt>Good habit days</dt><dd><Num value={y.goodDays} /></dd><dd className="s">goal met</dd></div>
          </dl>
        </section>
      )}

      <button className="v-switch" onClick={() => nav('/results')}>
        <span className="v-bub" style={{ ['--tc' as string]: 'var(--gold)' }}><Icon name="podium" /></span>
        <span style={{ minWidth: 0 }}><span className="strong" style={{ display: 'block' }}>Results and trophies</span><span className="small muted">{list.length} {list.length === 1 ? 'challenge' : 'challenges'} this year</span></span>
        <Icon name="chev" />
      </button>

      {false && isOwner() ? (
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
