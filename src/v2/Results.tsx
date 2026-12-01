import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { Icon } from '../components/Icon';
import { EmptyState } from '../components/EmptyState';
import { TrophyRack } from '../components/TrophyRack';
import { usePlacings } from '../components/Badges';
import { useStore } from '../lib/store';
import { addDays, fmtRange, today } from '../lib/dates';
import { fmtValue, progress, status, unitOf } from '../lib/progress';
import { fmtNum } from '../lib/units';
import { lookOf } from '../lib/look';
import type { Challenge } from '../lib/types';
import { toneOf } from './palette';
import { Num } from './viz';

const ORD = ['', '1st', '2nd', '3rd'];

/** Finished challenges of the last year: how you did, your place and your trophies. */
export default function Results() {
  const nav = useNavigate();
  const { challenges, allActivities, logs, loading } = useStore();
  const placings = usePlacings();
  const from = addDays(today(), -365);
  const done = challenges
    .filter((c) => c.joined && status(c) === 'finished' && c.end_date >= from)
    .sort((a, b) => b.end_date.localeCompare(a.end_date));
  const ps = new Map(done.map((c) => [c.id, progress(c, allActivities, logs)]));
  const goals = done.filter((c) => ps.get(c.id)!.done).length;
  const podium = Object.entries(placings).filter(([id, p]) => p.rank <= 3 && done.some((c) => c.id === id)).length;

  return (
    <Page>
      <div className="stack loose">
        <div className="v-hello v-rise">
          <div className="grow"><p className="sub">Last 12 months</p><p className="hi">Your results</p></div>
        </div>

        {done.length ? (
          <div className="v-bento v-rise" style={{ animationDelay: '.05s' }}>
            <div className="v-tile tone t-coral"><span className="ic"><Icon name="trophy" /></span><span className="k">Finished</span><span className="big"><Num value={done.length} /></span><span className="s">{done.length === 1 ? 'challenge' : 'challenges'} taken part in</span></div>
            <div className="v-tile tone t-mint"><span className="ic"><Icon name="check" /></span><span className="k">Goals reached</span><span className="big"><Num value={goals} /></span><span className="s">{podium ? `${podium} on the podium` : 'every one counts'}</span></div>
          </div>
        ) : null}

        <TrophyRack />

        {done.length ? (
          <section className="v-rise" style={{ animationDelay: '.1s' }}>
            <div className="v-sec-h"><h2>Finished challenges</h2><span>Newest first</span></div>
            <div className="v-past">
              {done.map((c) => <ResultRow key={c.id} c={c} p={ps.get(c.id)!} place={placings[c.id]} onOpen={() => nav(`/c/${c.id}`)} />)}
            </div>
          </section>
        ) : !loading ? (
          <EmptyState icon="trophy" title="Your results will live here" text="When a challenge you joined finishes, you’ll see how you did, your place and any trophy you won." />
        ) : null}
      </div>
    </Page>
  );
}

function ResultRow({ c, p, place, onOpen }: { c: Challenge; p: ReturnType<typeof progress>; place?: { rank: number; of: number }; onOpen: () => void }) {
  return (
    <button className={`t-${toneOf(c)}`} onClick={onOpen}>
      <span className="v-bub"><Icon name={lookOf(c).icon} /></span>
      <span className="grow">
        <span className="t">{c.title}</span>
        <span className="s">{fmtRange(c.start_date, c.end_date)} · {fmtValue(c, p.value)} / {fmtNum(c.target)} {unitOf(c)}{place ? ` · ${place.rank <= 3 ? ORD[place.rank] : `#${place.rank}`} of ${place.of}` : ''}</span>
        <span className="v-meter" style={{ display: 'block' }}><i style={{ width: `${p.pct}%` }} /></span>
      </span>
      <span className={`v-pill${p.done ? ' ok' : ''}`}>{p.done ? 'Goal ✓' : `${Math.round(p.pct)}%`}</span>
    </button>
  );
}
