import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Form';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icon';
import { PullToRefresh, RefreshButton } from '../components/PullToRefresh';
import { AddLinkSheet } from '../components/AddLinkSheet';
import { ManualActivitySheet } from '../components/ManualActivitySheet';
import { HabitLogger } from '../components/HabitLogger';
import { useToast } from '../components/Toast';
import { useSession } from '../lib/session';
import { data } from '../lib/data';
import { useStore } from '../lib/store';
import { canJoin, fmtValue, progress, status, unitOf } from '../lib/progress';
import { fmtAmount, fmtClock, habitByKey, habitGoalText } from '../lib/habits';
import { addDays, today } from '../lib/dates';
import { fmtNum } from '../lib/units';
import { friendlyError } from '../lib/errors';
import type { Challenge, HabitLog } from '../lib/types';
import { toneOf } from './palette';
import { lookOf } from '../lib/look';
import { EDIT_DAYS, quickable, stateOf, tapValue, targetOf } from './quick';
import { RingCards, todayPct } from './Rings';
import { CardMaker } from './CardMaker';


export default function Home() {
  const nav = useNavigate();
  const toast = useToast();
  const { user, profile } = useSession();
  const { challenges, logs, activities, loading, error, reload, isAdmin, saveLogs } = useStore();
  const name = profile?.full_name || user?.name || 'there';
  const day = today();
  const [addFor, setAddFor] = useState<Challenge | null>(null);
  const [manual, setManual] = useState(false);
  const [logFor, setLogFor] = useState<Challenge | null>(null);
  const [noDob, setNoDob] = useState(false);
  useEffect(() => { data.getHealth().then((h) => setNoDob(!h?.dob)).catch(() => {}); }, []);

  const active = challenges.filter((c) => c.joined && status(c) === 'active');
  const habits = active.filter((c) => c.category === 'habit' && habitByKey(c.habit_key));
  const exercise = active.filter((c) => c.category === 'activity');
  const openN = challenges.filter((c) => !c.joined && canJoin(c)).length;
  const refresh = useCallback(async () => { await reload(); }, [reload]);

  const logOf = (c: Challenge, d: string) => logs.find((l) => l.challenge_id === c.id && l.date === d);
  const inChallenge = (c: Challenge, d: string) => d >= c.start_date && d <= c.end_date;
  const editable = day >= addDays(today(), -(EDIT_DAYS - 1));
  const dayHabits = habits.filter((c) => inChallenge(c, day));
  const doneToday = dayHabits.filter((c) => stateOf(c, logOf(c, day)) === 'yes').length;
  const exDone = exercise.filter((c) => todayPct(c, logs, activities) >= 100).length;
  // Done something today? Offer a card for it.
  const doneNow = [...dayHabits.filter((c) => stateOf(c, logOf(c, day)) === 'yes'), ...exercise.filter((c) => activities.some((a) => a.sport === c.sport && a.date === today()))];
  const [cardOpen, setCardOpen] = useState(false);

  const dayScore = (d: string) => {
    const hs = habits.filter((c) => inChallenge(c, d));
    if (!hs.length) return null;
    return hs.filter((c) => stateOf(c, logs.find((l) => l.challenge_id === c.id && l.date === d)) === 'yes').length / hs.length;
  };

  // Streak: days in a row (ending today or yesterday) with every habit done.
  const streak = useMemo(() => {
    let n = 0, d = today();
    if ((dayScore(d) ?? 0) < 1) d = addDays(d, -1);
    for (let i = 0; i < 400; i++) { const s = dayScore(d); if (s === null || s < 1) break; n++; d = addDays(d, -1); }
    return n;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logs, habits.length]);

  async function answer(c: Challenge, yes: boolean) {
    if (!editable) return;
    const cur = stateOf(c, logOf(c, day));
    const v = cur === (yes ? 'yes' : 'no') ? null : tapValue(c, yes);
    try {
      if (navigator.vibrate) navigator.vibrate(12);
      await saveLogs([{ challenge_id: c.id, date: day, value: v, entries: v === null ? [] : [v], ...(v === null ? {} : { met: yes }) }]);
    } catch (e) { toast(friendlyError(e)); }
  }

  const first = name.split(' ')[0];
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <Page>
      <PullToRefresh onRefresh={refresh}>
        <div className="stack loose">
          <div className="v-hello v-rise">
            <button className="icon-btn" style={{ padding: 0, overflow: 'hidden', width: 52, height: 52, borderRadius: '50%' }} onClick={() => nav('/profile')} aria-label="Your profile">
              <Avatar name={name} size={52} />
            </button>
            <div className="grow">
              <p className="sub">{hello}</p>
              <p className="hi">{first} <span aria-hidden="true">👋</span></p>
            </div>
            <RefreshButton onRefresh={refresh} />
          </div>

          {error ? <p className="notice">{error}</p> : null}

          {active.length ? <RingCards items={[...exercise, ...habits]} /> : null}

          {noDob && (active.length || openN || isAdmin) ? (
            <button className="card row" style={{ gap: 12, textAlign: 'left', width: '100%' }} onClick={() => nav('/profile')}>
              <span className="sp" style={{ ['--c' as string]: 'var(--run)' }}><Icon name="cal" /></span>
              <span className="grow" style={{ minWidth: 0 }}><span className="strong" style={{ display: 'block' }}>Add your birthday</span><span className="small muted">Some challenges are for certain age groups. It stays private.</span></span>
              <Icon name="chev" />
            </button>
          ) : null}

          {dayHabits.length || exercise.length ? (
            <section className="v-rise" style={{ animationDelay: '.1s' }}>
              <div className="v-sec-h">
                <h2>Today’s check-in</h2>
                <span>{doneToday + exDone} of {dayHabits.length + exercise.length} done</span>
              </div>
              {streak ? <div className="v-chips" style={{ marginBottom: 10 }}><span className="v-chip"><Icon name="sparkle" />{streak}-day streak · keep it going!</span></div> : null}
              {doneNow.length ? (
                <button className="v-card-cta v-rise" style={{ marginBottom: 10 }} onClick={() => setCardOpen(true)}>
                  <span className="v-bub"><Icon name="sparkle" /></span>
                  <span className="grow" style={{ minWidth: 0 }}><b>Nice work! Make today’s card</b><span>{doneNow.length === 1 ? doneNow[0].title : `${doneNow.length} challenges done today`} · share or save it</span></span>
                  <Icon name="chev" />
                </button>
              ) : null}
              <div className="v-checks">
                {dayHabits.map((c) => <CheckCard key={c.id} c={c} log={logOf(c, day)} disabled={!editable}
                  onYes={() => answer(c, true)} onNo={() => answer(c, false)} onOpen={() => nav(`/c/${c.id}`)} onExact={() => setLogFor(c)} />)}
                {exercise.map((c) => <ExerciseCard key={c.id} c={c} onStrava={() => setAddFor(c)} onManual={() => setManual(true)} />)}
              </div>
            </section>
          ) : null}

          {!active.length && !loading ? (
            isAdmin && !challenges.length ? (
              <EmptyState icon="plus" title="Create the first challenge" text="Nothing here yet. Members will see it as soon as you publish it." quote={false}>
                <Button style={{ width: 'auto' }} onClick={() => nav('/admin/new')}>Create a challenge</Button>
              </EmptyState>
            ) : (
              openN ? (
                <EmptyState icon="trophy" title="Ready when you are" text="Join a challenge and your daily check-in shows up right here.">
                  <Button style={{ width: 'auto' }} onClick={() => nav('/challenges?tab=open')}>Find a challenge</Button>
                </EmptyState>
              ) : <ComingSoon onBirthday={noDob ? () => nav('/profile') : undefined} />
            )
          ) : null}

          {openN && active.length ? (
            <button className="v-tile tone t-lavender wide" style={{ minHeight: 0, flexDirection: 'row', alignItems: 'center', gap: 12 }} onClick={() => nav('/challenges?tab=open')}>
              <span className="v-bub"><Icon name="trophy" /></span>
              <span className="grow" style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 800 }}>{openN} {openN === 1 ? 'challenge is' : 'challenges are'} open to join</span>
                <span style={{ fontSize: 12.5, fontWeight: 600, opacity: .75 }}>Walking, cycling and healthy habits</span>
              </span>
              <Icon name="chev" />
            </button>
          ) : null}

        </div>
      </PullToRefresh>

      <CardMaker open={cardOpen} onClose={() => setCardOpen(false)} items={doneNow} />
      <HabitLogger c={logFor} open={!!logFor} onClose={() => setLogFor(null)} />
      <AddLinkSheet open={!!addFor} forChallenge={addFor} onClose={() => setAddFor(null)} />
      <ManualActivitySheet open={manual} onClose={() => setManual(false)} />
    </Page>
  );
}

function valueText(c: Challenge, log: HabitLog | undefined): string {
  const h = habitByKey(c.habit_key)!;
  const t = targetOf(c, h);
  if (!log) return h.kind === 'check' ? (c.title !== h.name ? c.title : 'Tap ✓ once it’s done') : habitGoalText(h, t);
  if (h.kind === 'amount') return `${fmtAmount(log.value)} of ${fmtAmount(t, h.unit)}`;
  if (h.kind === 'time') return `${fmtClock(log.value)} · goal ${fmtClock(t)}`;
  return log.value ? 'Done' : 'Not today';
}

function CheckCard({ c, log, disabled, onYes, onNo, onOpen, onExact }: {
  c: Challenge; log?: HabitLog; disabled: boolean; onYes: () => void; onNo: () => void; onOpen: () => void; onExact: () => void;
}) {
  const { allActivities, logs } = useStore();
  const h = habitByKey(c.habit_key)!;
  const st = stateOf(c, log);
  const look = lookOf(c);
  const p = progress(c, allActivities, logs);
  return (
    <div className={`v-check t-${toneOf(c)}${st === 'yes' ? ' done' : ''}`}>
      <div className="row1">
        <button className="main" onClick={onOpen} aria-label={`Open ${c.title}`}>
          <span className="bub"><Icon name={look.icon} /></span>
          <span style={{ minWidth: 0 }}>
            <span className="t">{h.name}</span>
            <span className="g">{valueText(c, log)}</span>
          </span>
        </button>
        {quickable(c) ? (
          <div className={`v-yn${st ? ' dim' : ''}`}>
            <button className="no" aria-pressed={st === 'no'} disabled={disabled} onClick={onNo} aria-label={`${h.name}: not done`}><Icon name="x" /></button>
            <button className="yes" aria-pressed={st === 'yes'} disabled={disabled} onClick={onYes} aria-label={`${h.name}: done`}><Icon name="check" /></button>
          </div>
        ) : (
          <div className="v-yn"><button className="yes" aria-pressed={st === 'yes'} disabled={disabled} onClick={onExact} aria-label={`Log ${h.name}`}><Icon name={st === 'yes' ? 'check' : 'plus'} /></button></div>
        )}
      </div>
      <button className="row2" onClick={onOpen} aria-label={`${c.title}: ${p.value} of ${c.target} good days. Open to see progress and edit days`}>
        <span>{p.value}/{c.target}</span>
        <span className="v-meter"><i style={{ width: `${p.pct}%` }} /></span>
        <span className="open">Progress & edit<Icon name="chev" /></span>
      </button>
    </div>
  );
}

function ExerciseCard({ c, onStrava, onManual }: { c: Challenge; onStrava: () => void; onManual: () => void }) {
  const nav = useNavigate();
  const { activities, allActivities, logs } = useStore();
  const p = progress(c, allActivities, logs);
  const km = activities.filter((a) => a.sport === c.sport && a.date === today()).reduce((s, a) => s + a.km, 0);
  const verb = c.sport === 'run' ? 'run' : c.sport === 'ride' ? 'ride' : 'walk';
  return (
    <div className={`v-check t-${toneOf(c)}${km ? ' done' : ''}`}>
      <div className="row1">
        <button className="main" onClick={() => nav(`/c/${c.id}`)} aria-label={`Open ${c.title}`}>
          <span className="bub"><Icon name={c.sport ?? 'walk'} /></span>
          <span style={{ minWidth: 0 }}>
            <span className="t">{c.title}</span>
            <span className="g">{km ? `${km.toFixed(1)} km today. Add another?` : `Add today’s ${verb}`}</span>
          </span>
        </button>
      </div>
      <div className="v-ex-acts">
        <button className="strava" onClick={onStrava}><Icon name="link" />Add from Strava</button>
        <button onClick={onManual}><Icon name="camera" />Upload / Manual</button>
      </div>
      <button className="row2" onClick={() => nav(`/c/${c.id}`)} aria-label={`${c.title}: ${fmtValue(c, p.value)} of ${c.target} ${unitOf(c)}. Open to see progress`}>
        <span>{fmtValue(c, p.value)}/{fmtNum(c.target)} {unitOf(c)}</span>
        <span className="v-meter"><i style={{ width: `${p.pct}%` }} /></span>
        <span className="open">Progress<Icon name="chev" /></span>
      </button>
    </div>
  );
}

const WAIT_TIPS = [
  { e: '💧', t: 'Drink a glass of water now. Your first win of the day!' },
  { e: '🚶', t: 'A 10-minute walk after a meal is a great warm-up for the next challenge.' },
  { e: '🌅', t: 'Try waking 15 minutes earlier tomorrow and enjoy a calm start.' },
  { e: '🧘', t: 'Three slow, deep breaths. That’s a habit already started.' },
  { e: '🍎', t: 'Swap one snack for a fruit today. Small swaps add up.' },
];

/** When there's no challenge to join yet: a warm "coming soon" with something small to do meanwhile. */
function ComingSoon({ onBirthday }: { onBirthday?: () => void }) {
  const n = Math.floor(Date.now() / 864e5);
  const tips = [WAIT_TIPS[n % WAIT_TIPS.length], WAIT_TIPS[(n + 2) % WAIT_TIPS.length]];
  return (
    <section className="v-soon v-rise">
      <div className="art" aria-hidden="true"><span>👟</span><span>💧</span><span>🌅</span><span>🧘</span></div>
      <span className="k">Coming soon</span>
      <h2>Something good is on its way</h2>
      <p>Your admins are preparing the next challenge for the sangat. Lace up, fill your bottle, and we’ll tell you the moment it opens.</p>
      <div className="tips">
        <b>While you wait</b>
        {tips.map((x) => <div key={x.t} className="tip"><span aria-hidden="true">{x.e}</span>{x.t}</div>)}
        {onBirthday ? <button className="tip btn-tip" onClick={onBirthday}><span aria-hidden="true">🎂</span>Add your birthday so the right challenges reach you<Icon name="chev" /></button> : null}
      </div>
      <p className="q">“Small steps every day add up to big changes.”</p>
    </section>
  );
}
