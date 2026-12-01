import { FinishedSummary } from '../components/FinishedSummary';
import { fmtMoment, joinByText, regOpensText, fmtWindow } from '../lib/dates';
import { ReminderPicker, fmtReminder } from '../components/TimeWheel';
import { useCallback, useEffect, useState } from 'react';
import { Community } from '../components/Community';
import { useNavigate, useParams } from 'react-router-dom';
import { Screen } from '../components/Screen';
import { PullToRefresh, RefreshButton } from '../components/PullToRefresh';
import { Button, ErrorText } from '../components/Form';
import { Icon } from '../components/Icon';
import { StatusPill } from '../components/ChallengeCard';
import { JoinSheet } from '../components/JoinSheet';
import { AddLinkSheet } from '../components/AddLinkSheet';
import { ManualActivitySheet } from '../components/ManualActivitySheet';
import { toneOf } from '../v2/palette';
import { Milestones } from '../v2/Journey';
import { StatChart } from '../v2/StatChart';
import { FunFacts, Overview, QuoteBanner, Segmented } from '../v2/Parts';
import { DayLog, StatsRow, Summary } from '../v2/Coach';
import { ActivityDays } from '../v2/ActivityDays';
import { enablePush, pushState } from '../lib/push';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { useStore } from '../lib/store';
import { data } from '../lib/data';
import { lookOf } from '../lib/look';
import { audienceText, hasAudience } from '../lib/audience';
import { STEPS_PER_KM, UNITS, unitKey } from '../lib/units';
import { canJoin, goalText, progress, regOpen, status } from '../lib/progress';
import { fmtDay, fmtKm, fmtHms, relDay } from '../lib/dates';
import { habitByKey, habitGoalText } from '../lib/habits';
import { friendlyError } from '../lib/errors';

const KM_TARGETS = [0, 2, 3, 5, 8];

export default function ChallengeDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { challenges, allActivities: activities, logs, reload, loading, markSeen, isAdmin } = useStore();
  const c = challenges.find((x) => x.id === id);
  useEffect(() => { if (c) markSeen(c.id); }, [c, markSeen]);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(async () => { await reload(); setTick((t) => t + 1); }, [reload]);
  const [join, setJoin] = useState(false);
  const [addLink, setAddLink] = useState(false);
  const [leave, setLeave] = useState(false);
  const [manual, setManual] = useState(false);
  const [tab, setTab] = useState<'me' | 'all'>('me');
  useEffect(() => { setTab('me'); }, [id]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!c) {
    return (
      <Screen back>
        <div className="card empty"><Icon name="trophy" /><p className="strong">{loading ? 'Loading…' : 'Challenge not found'}</p></div>
      </Screen>
    );
  }

  const look = lookOf(c);
  const st = status(c);
  const h = habitByKey(c.habit_key);
  const p = c.joined && st !== 'upcoming' ? progress(c, activities, logs) : null;
  const started = st === 'active' || st === 'finished';

  return (
    <Screen back right={<RefreshButton onRefresh={refresh} />}>
      <PullToRefresh onRefresh={refresh}>
      <div className={`stack loose t-${toneOf(c)}`} style={{ ['--c' as string]: look.color }}>
        <div className="stack tight">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="sp lg"><Icon name={look.icon} /></span>
            <StatusPill c={c} done={p?.done} />
          </div>
          <p className="eyebrow">{look.kind}</p>
          <h1 className="h1">{c.title}</h1>
          {hasAudience(c) ? <span className="aud-tag" style={{ alignSelf: 'flex-start' }}><Icon name="users" />Specially for {audienceText(c)}</span> : null}
          {c.description ? <p className="lead">{c.description}</p> : null}
        </div>

        {st === 'finished' ? <FinishedSummary c={c} p={p} /> : null}

        {p && c.joined ? <Summary c={c} p={p} /> : <QuoteBanner c={c} />}

        {st === 'finished' ? null : started ? (
          <Segmented value={tab} onChange={setTab} options={[{ id: 'me', label: c.joined ? 'Me' : 'About' }, { id: 'all', label: 'Everyone' }]} />
        ) : null}

        {tab === 'all' && started && st !== 'finished' ? (
          <>
            <Overview c={c} refreshKey={tick} />
            {isAdmin ? <Community c={c} refreshKey={tick} /> : null}
          </>
        ) : null}

        {tab === 'me' || !started || st === 'finished' ? <>
        {st !== 'finished' && p ? <StatsRow c={c} p={p} /> : null}
        {st !== 'finished' && p ? <StatChart c={c} p={p} /> : null}

        {c.joined && c.category === 'activity' && st === 'active' ? (
          <div className="add-row">
            <Button variant="strava" onClick={() => setAddLink(true)}><Icon name="link" />Add from Strava</Button>
            <Button variant="secondary" onClick={() => setManual(true)}><Icon name="camera" />Upload / Manual</Button>
          </div>
        ) : null}

        {c.joined && c.category === 'habit' && h && st === 'active' ? <DayLog c={c} /> : null}
        {c.joined && c.category === 'activity' && st === 'active' ? <ActivityDays c={c} /> : null}

        {st !== 'finished' && p ? <FunFacts c={c} p={p} /> : null}

        {st !== 'finished' && p ? <Milestones c={c} p={p} /> : null}

        {c.joined && c.category === 'activity' && st === 'active' ? (
          <section className="card stack tight">
            <p><span className="strong">Your daily target</span> <span className="small muted">· optional</span></p>
            <p className="small muted">{c.my_daily_target ? `A green ring on Today tracks ${c.my_daily_target} km a day.` : 'Add one to get a daily green ring on Today.'}</p>
            <div className="chip-row wrap">
              {KM_TARGETS.map((k) => (
                <button key={k} className="chip" aria-pressed={(c.my_daily_target ?? 0) === k}
                  onClick={async () => { try { await data.setMyDailyTarget(c.id, k || null); await reload(); toast(k ? `Daily target set to ${k} km` : 'Daily target removed'); } catch (e) { toast(friendlyError(e)); } }}>
                  {k ? `${k} km` : 'No target'}
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {c.joined && (st === 'active' || st === 'upcoming') ? (
          <section className="card row" style={{ gap: 12 }}>
            <span className="sp" style={{ ['--c' as string]: 'var(--ride)' }}><Icon name="bell" /></span>
            <span className="grow" style={{ minWidth: 0 }}><span className="strong" style={{ display: 'block' }}>Daily reminder</span><span className="small muted">Only on days you haven’t logged</span></span>
            <div style={{ width: 132, flex: 'none' }}>
              <ReminderPicker compact title="Remind me at" value={c.my_reminder ?? ''}
                onChange={async (v) => {
                  try {
                    if (v && (await pushState()) === 'off') await enablePush();
                    await data.setReminder(c.id, v || null); await reload();
                    toast(v ? `Reminder set for ${fmtReminder(v)}` : 'Reminder off');
                  } catch (e) { toast(friendlyError(e)); }
                }} />
            </div>
          </section>
        ) : null}

        {st !== 'finished' ? <div className="kv">
          <div className="wide"><div className="k">Goal</div><div className="v">{goalText(c)}</div></div>
          {h ? <div className="wide"><div className="k">A day counts when</div><div className="v">{habitGoalText(h, c.daily_target ?? h.goal ?? 0)}</div></div> : null}
          <div><div className="k">Dates · your time</div><div className="v">{fmtWindow(c)}</div></div>
          <div><div className="k">Members</div><div className="v">{c.member_count}</div></div>
          <div><div className="k">Registration opens</div><div className="v">{regOpen(c) ? 'Open now' : regOpensText(c)}</div></div>
          <div><div className="k">Join by</div><div className="v">{joinByText(c)}</div></div>
          {c.joined && c.my_joined_at ? <div className="wide"><div className="k">You joined</div><div className="v">{fmtMoment(c.my_joined_at)}</div></div> : null}
          <div className="wide"><div className="k">Time zone</div><div className="v" style={{ fontWeight: 600, fontSize: 14 }}>Days and times follow your phone’s time zone. Everyone gets the same full days, wherever they live.</div></div>
          <div className="wide">
            <div className="k">How progress is counted</div>
            <div className="v" style={{ fontWeight: 600, fontSize: 14 }}>
              {c.category === 'activity'
                ? `${c.sport === 'walk' ? 'Walks and hikes' : c.sport === 'run' ? 'Runs' : 'Rides'} added from Strava links, dated between ${fmtDay(c.start_date)} and ${fmtDay(c.end_date)}${c.metric === 'count' ? `, each at least ${c.min_km} ${UNITS[unitKey(c)].long}` : ''}. Other sports don’t count.${unitKey(c) === 'steps' ? ` Strava doesn’t share step counts, so steps are worked out from distance (about ${STEPS_PER_KM[c.sport ?? 'walk'].toLocaleString('en-IN')} per km).` : unitKey(c) === 'min' ? ' Active minutes are the moving time Strava records.' : ''}`
                : 'You log it yourself in the app each day. Days before you joined or after the end date don’t count.'}
            </div>
          </div>
        </div> : null}

        {st !== 'finished' && p && c.category === 'activity' && p.counted.length ? (
          <section className="sec">
            <div className="sec-h"><h2 className="h2">Counted activities</h2><span className="small muted">{p.counted.length} · {fmtKm(p.km)} km</span></div>
            <div className="list">
              {p.counted.slice(0, 8).map((a) => (
                <div key={a.id} className="list-row">
                  <span className="sp"><Icon name={a.sport} /></span>
                  <span className="grow"><span className="strong" style={{ display: 'block' }}>{a.name}</span><span className="small muted">{relDay(a.date)} · {fmtHms(a.moving_s)}</span></span>
                  <span className="rv">{fmtKm(a.km)}<small>km</small></span>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {st === 'active' || st === 'upcoming' ? (
          c.joined ? (
            <Button variant="ghost" onClick={() => setLeave(true)}>Leave challenge</Button>
          ) : !c.eligible ? (
            <div className="card row" style={{ gap: 12, ['--c' as string]: 'var(--ink-2)' }}>
              <span className="sp"><Icon name="eye" /></span>
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="strong" style={{ display: 'block' }}>View only · for {audienceText(c)}</span>
                <span className="small muted">You can follow this challenge and its leaderboard, but only members in this group can join. If your details are wrong, update your birthday, country or state in Profile.</span>
              </span>
            </div>
          ) : canJoin(c) ? (
            <Button className="tint" onClick={() => setJoin(true)}><Icon name="plus" />Join challenge</Button>
          ) : !regOpen(c) ? (
            <div className="card row" style={{ gap: 12, ['--c' as string]: 'var(--warn)' }}>
              <span className="sp"><Icon name="cal" /></span>
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="strong" style={{ display: 'block' }}>Registration opens {regOpensText(c)}</span>
                <span className="small muted">You can join until {joinByText(c)}. The challenge starts {fmtDay(c.start_date)}.</span>
              </span>
            </div>
          ) : <p className="legal">Enrolment for this challenge is closed.</p>
        ) : null}
        </> : null}
      </div>
      </PullToRefresh>

      <JoinSheet c={join ? c : null} onClose={() => setJoin(false)} />
      <ManualActivitySheet open={manual} onClose={() => setManual(false)} />
      <AddLinkSheet open={addLink} forChallenge={c} onClose={() => setAddLink(false)} />
      <Sheet open={leave} onClose={() => setLeave(false)} label="Leave challenge">
        <h2 className="h1" style={{ fontSize: 24 }}>Leave this challenge?</h2>
        <p className="lead">{c.category === 'habit' ? 'Your logged days for this challenge will be removed.' : 'Your activities stay in the app, but they’ll stop counting here.'}</p>
        <ErrorText>{err}</ErrorText>
        <div className="stack tight">
          <Button variant="danger" loading={busy} onClick={async () => {
            setBusy(true); setErr(null);
            try { await data.leave(c.id); await reload(); setLeave(false); toast(`You left ${c.title}`); nav('/challenges', { replace: true }); }
            catch (e) { setErr(friendlyError(e)); } finally { setBusy(false); }
          }}>Leave</Button>
          <Button variant="ghost" onClick={() => setLeave(false)}>Stay</Button>
        </div>
      </Sheet>
    </Screen>
  );
}

