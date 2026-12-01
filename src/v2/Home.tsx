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
import { canJoin, dayOf, fmtValue, progress, status, totalDays, unitOf } from '../lib/progress';
import { fmtAmount, fmtClock, habitByKey, habitGoalText } from '../lib/habits';
import { addDays, parse, today } from '../lib/dates';
import { fmtNum } from '../lib/units';
import { friendlyError } from '../lib/errors';
import type { Challenge, HabitLog } from '../lib/types';
import { toneOf } from './palette';
import { lookOf } from '../lib/look';
import { EDIT_DAYS, quickable, stateOf, tapValue, targetOf } from './quick';
import { Num } from './viz';
import { JourneyPath } from './Journey';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Home() {
  const nav = useNavigate();
  const toast = useToast();
  const { user, profile } = useSession();
  const { challenges, logs, loading, error, reload, isAdmin, saveLogs } = useStore();
  const name = profile?.full_name || user?.name || 'there';
  const [day, setDay] = useState(today());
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

  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6)), []);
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

          {active.length ? (
            <div className={`v-jcards v-rise${active.length === 1 ? ' one' : ''}`} style={{ animationDelay: '.05s' }}>
              {[...exercise, ...habits].map((c) => <JourneyCard key={c.id} c={c} />)}
            </div>
          ) : null}

          {habits.length ? (
            <div className="v-week v-rise" style={{ animationDelay: '.05s' }} role="tablist" aria-label="Pick a day">
              {week.map((d) => {
                const s = dayScore(d);
                const r = 9, L = 2 * Math.PI * r;
                return (
                  <button key={d} role="tab" aria-selected={d === day} className={`v-wd${d === day ? ' on' : ''}`} onClick={() => setDay(d)}
                    aria-label={`${parse(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}${s !== null ? `, ${Math.round(s * 100)}% done` : ''}`}>
                    {WD[parse(d).getDay()]}
                    <b>{parse(d).getDate()}</b>
                    <span className="pip" aria-hidden="true">
                      <svg viewBox="0 0 22 22">
                        <circle cx="11" cy="11" r={r} fill="none" stroke="currentColor" strokeOpacity=".18" strokeWidth="3" />
                        {s ? <circle cx="11" cy="11" r={r} fill="none" stroke={s >= 1 ? 'var(--ok)' : 'var(--warn)'} strokeWidth="3" strokeLinecap="round"
                          strokeDasharray={L} strokeDashoffset={L * (1 - s)} transform="rotate(-90 11 11)" style={{ transition: 'stroke-dashoffset .6s var(--ease)' }} /> : null}
                      </svg>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {noDob ? (
            <button className="card row" style={{ gap: 12, textAlign: 'left', width: '100%' }} onClick={() => nav('/profile')}>
              <span className="sp" style={{ ['--c' as string]: 'var(--run)' }}><Icon name="cal" /></span>
              <span className="grow" style={{ minWidth: 0 }}><span className="strong" style={{ display: 'block' }}>Add your birthday</span><span className="small muted">Some challenges are for certain age groups. It stays private.</span></span>
              <Icon name="chev" />
            </button>
          ) : null}

          {dayHabits.length ? (
            <section className="v-rise" style={{ animationDelay: '.15s' }}>
              <div className="v-sec-h">
                <h2>{day === today() ? 'Today’s check-in' : parse(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}</h2>
                <span>{editable ? `${doneToday} of ${dayHabits.length} done` : 'Too old to change'}</span>
              </div>
              {streak ? <div className="v-chips" style={{ marginBottom: 10 }}><span className="v-chip"><Icon name="sparkle" />{streak}-day streak · keep it going!</span></div> : null}
              <div className="v-checks">
                {dayHabits.map((c) => <CheckCard key={c.id} c={c} log={logOf(c, day)} disabled={!editable}
                  onYes={() => answer(c, true)} onNo={() => answer(c, false)} onOpen={() => nav(`/c/${c.id}`)} onExact={() => setLogFor(c)} />)}
              </div>
            </section>
          ) : null}

          {exercise.length ? (
            <section className="v-rise" style={{ animationDelay: '.2s' }}>
              <div className="v-sec-h"><h2>Add today’s activity</h2><span>Walk · run · ride</span></div>
              <div className="stack tight">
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
              <EmptyState icon="trophy" title={openN ? 'Ready when you are' : 'New challenges are coming soon'}
                text={openN ? 'Join a challenge and your daily check-in shows up right here.' : 'Your admins are planning the next one. We’ll let you know the moment it opens.'}>
                {openN ? <Button style={{ width: 'auto' }} onClick={() => nav('/challenges?tab=open')}>Find a challenge</Button> : null}
              </EmptyState>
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

function JourneyCard({ c }: { c: Challenge }) {
  const nav = useNavigate();
  const { allActivities, logs } = useStore();
  const p = progress(c, allActivities, logs);
  const look = lookOf(c);
  const others = Math.max(0, c.member_count - 1);
  return (
    <button className={`v-jcard t-${toneOf(c)}`} onClick={() => nav(`/c/${c.id}`)} aria-label={`${c.title}: ${Math.round(p.pct)}% done. Open`}>
      <span className="top">
        <span className="v-bub"><Icon name={look.icon} /></span>
        <span className="grow"><span className="t">{c.title}</span><span className="s">Day {dayOf(c)} of {totalDays(c)}</span></span>
        <Icon name="chev" />
      </span>
      <JourneyPath pct={p.pct} compact height={110} />
      <span className="nums">
        <span className="big"><Num value={p.value} decimals={c.category === 'activity' && p.value % 1 ? 1 : 0} /><small>/ {fmtNum(c.target)} {unitOf(c)}</small></span>
        <span className="left">{p.done ? 'Finished! 🎉' : `${fmtValue(c, p.remaining)} ${unitOf(c)} to the finish`}</span>
      </span>
      {others ? <span className="v-crowd"><Icon name="users" />{others.toLocaleString('en-IN')} others on this journey with you</span> : null}
    </button>
  );
}

function ExerciseCard({ c, onStrava, onManual }: { c: Challenge; onStrava: () => void; onManual: () => void }) {
  const nav = useNavigate();
  const { activities, allActivities, logs } = useStore();
  const p = progress(c, allActivities, logs);
  const km = activities.filter((a) => a.sport === c.sport && a.date === today()).reduce((s, a) => s + a.km, 0);
  const verb = c.sport === 'run' ? 'run' : c.sport === 'ride' ? 'ride' : 'walk';
  const [w, setW] = useState(0);
  useEffect(() => { const t = setTimeout(() => setW(Math.min(100, p.pct)), 120); return () => clearTimeout(t); }, [p.pct]);
  return (
    <div className={`v-ex t-${toneOf(c)}`}>
      <button className="top" onClick={() => nav(`/c/${c.id}`)} aria-label={`Open ${c.title}`}>
        <span className="bub" style={{ width: 46, height: 46, borderRadius: 15, background: 'var(--tw)', display: 'grid', placeItems: 'center', color: 'var(--tc)', flex: 'none' }}><Icon name={c.sport ?? 'walk'} /></span>
        <span className="grow">
          <span style={{ display: 'block', fontWeight: 800 }}>{c.title}</span>
          <span style={{ fontSize: 12.5, fontWeight: 600, opacity: .75 }}>Day {dayOf(c)} of {totalDays(c)} · {km ? `${km.toFixed(1)} km today` : `No ${verb} today yet`}</span>
        </span>
        <span className="km"><Num value={p.value} decimals={p.value % 1 ? 1 : 0} /><small>/ {fmtNum(c.target)} {unitOf(c)}</small></span>
        <Icon name="chev" />
      </button>
      <div className="v-meter" role="progressbar" aria-valuenow={Math.round(p.pct)} aria-valuemin={0} aria-valuemax={100} aria-label={`${fmtValue(c, p.value)} of ${c.target} ${unitOf(c)}`}><i style={{ width: `${w}%` }} /></div>
      <div className="acts">
        <button className="strava" onClick={onStrava}><Icon name="link" />Add from Strava</button>
        <button onClick={onManual}><Icon name="camera" />Upload / Manual</button>
      </div>
    </div>
  );
}
