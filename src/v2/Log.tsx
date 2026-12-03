import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { Icon } from '../components/Icon';
import { EmptyState } from '../components/EmptyState';
import { Button } from '../components/Form';
import { AddLinkSheet } from '../components/AddLinkSheet';
import { ManualActivitySheet } from '../components/ManualActivitySheet';
import { HabitLogger } from '../components/HabitLogger';
import { useToast } from '../components/Toast';
import { useStore } from '../lib/store';
import { friendlyError } from '../lib/errors';
import { dayMet, habitByKey } from '../lib/habits';
import { addDays, parse, today } from '../lib/dates';
import { status } from '../lib/progress';
import { lookOf } from '../lib/look';
import type { Challenge } from '../lib/types';
import { toneOf } from './palette';
import { quickable, tapValue, targetOf } from './quick';
import { DaySheet, noEdits, saveActEdits, type ActEdits } from './ActivityDays';
import { useLeaveGuard } from './guard';
import { amountOf, STEPS_PER_KM } from '../lib/units';
import { canJoin } from '../lib/progress';
import { fmtRange } from '../lib/dates';

const LOG_DAYS = 5;

type Cell = 'yes' | 'no' | null;

/** Every challenge, every recent day, on one screen. Tap to fill in, then save everything together. */
export default function Log() {
  const nav = useNavigate();
  const toast = useToast();
  const { challenges, logs, activities, allActivities, saveLogs, loading, reload } = useStore();
  const active = challenges.filter((c) => c.joined && status(c) === 'active');
  const habits = active.filter((c) => c.category === 'habit' && habitByKey(c.habit_key));
  const exercise = active.filter((c) => c.category === 'activity');
  const days = useMemo(() => Array.from({ length: LOG_DAYS }, (_, i) => addDays(today(), i - (LOG_DAYS - 1))), []);
  const [draft, setDraft] = useState<Record<string, Cell>>({});
  const [busy, setBusy] = useState(false);
  const [addFor, setAddFor] = useState<Challenge | null>(null);
  const [manual, setManual] = useState(false);
  const [exact, setExact] = useState<Challenge | null>(null);
  const [act, setAct] = useState<Record<string, ActEdits>>({});
  const [daySheet, setDaySheet] = useState<{ c: Challenge; d: string } | null>(null);
  const actN = Object.values(act).reduce((s, e) => s + e.adds.length + e.removes.length, 0);

  const key = (c: Challenge, d: string) => `${c.id}|${d}`;
  const saved = (c: Challenge, d: string): Cell => {
    const l = logs.find((x) => x.challenge_id === c.id && x.date === d);
    const h = habitByKey(c.habit_key)!;
    return l ? (dayMet(h, targetOf(c, h), l.value) ? 'yes' : 'no') : null;
  };
  const cell = (c: Challenge, d: string): Cell => (key(c, d) in draft ? draft[key(c, d)] : saved(c, d));
  const changed = Object.keys(draft).filter((k) => { const [id, d] = k.split('|'); const c = habits.find((x) => x.id === id); return c && draft[k] !== saved(c, d); });
  const cycle = (c: Challenge, d: string) => {
    const now = cell(c, d);
    setDraft((x) => ({ ...x, [key(c, d)]: now === null ? 'yes' : now === 'yes' ? 'no' : null }));
  };

  const total = changed.length + actN;
  const guard = useLeaveGuard(total > 0, () => { setDraft({}); setAct({}); });
  const kmOn = (c: Challenge, d: string) => {
    const e = act[c.id] ?? noEdits;
    return allActivities.filter((a) => a.sport === c.sport && a.date === d && !a.removed_at && !e.removes.includes(a.id)).reduce((s, a) => s + amountOf(c, a), 0)
      + e.adds.filter((x) => x.date === d).reduce((s, x) => s + (x.km ?? (x.steps ? x.steps / STEPS_PER_KM[c.sport ?? 'walk'] : 0)), 0);
  };

  async function save() {
    setBusy(true);
    try {
      for (const c of exercise) if (act[c.id]) await saveActEdits(c, act[c.id]);
      if (actN) { setAct({}); await reload(); }
      if (changed.length) await saveLogs(changed.map((k) => {
        const [id, d] = k.split('|');
        const c = habits.find((x) => x.id === id)!;
        const v = draft[k] === null ? null : tapValue(c, draft[k] === 'yes');
        return { challenge_id: id, date: d, value: v, entries: v === null ? [] : [v], ...(v === null ? {} : { met: draft[k] === 'yes' }) };
      }));
      setDraft({});
      toast(total === 1 ? 'Saved' : `${total} changes saved`);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  }

  return (
    <Page>
      <div className="stack loose">
        <div className="v-hello v-rise">
          <div className="grow"><p className="sub">Everything you’re doing, in one place</p><p className="hi">Log</p></div>
        </div>

        {habits.length ? (() => {
          const cells = habits.flatMap((c) => days.filter((d) => d >= c.start_date && d <= c.end_date).map((d) => cell(c, d)));
          const yes = cells.filter((x) => x === 'yes').length, empty = cells.filter((x) => x === null).length;
          return (
            <div className="v-tile tone t-mint wide v-rise" style={{ minHeight: 0 }}>
              <span className="k">Last {LOG_DAYS} days</span>
              <span className="big" style={{ marginTop: 6 }}>{yes}<small>of {cells.length} check-ins done</small></span>
              <span className="v-meter" style={{ display: 'block', marginTop: 10 }}><i style={{ width: `${cells.length ? (yes / cells.length) * 100 : 0}%` }} /></span>
              <span className="s" style={{ marginTop: 8 }}>{empty ? `${empty} still empty. Tap them below to fill in.` : 'Nothing left to fill in. Brilliant!'}</span>
            </div>
          );
        })() : null}

        {habits.length || exercise.length ? (
          <section className="v-panel v-rise" style={{ padding: 14 }}>
            <div className="v-grid" style={{ gridTemplateColumns: `minmax(0, 1fr) repeat(${days.length}, 42px)` }}>
              <span />
              {days.map((d) => (
                <span key={d} className={`v-grid-h${d === today() ? ' now' : ''}`}>
                  {d === today() ? 'Today' : parse(d).toLocaleDateString('en-GB', { weekday: 'short' })}<b>{parse(d).getDate()}</b>
                </span>
              ))}
              {habits.map((c) => {
                const h = habitByKey(c.habit_key)!;
                return [
                  <button key={c.id} className={`v-grid-name t-${toneOf(c)}`} onClick={() => nav(`/c/${c.id}`)}>
                    <span className="v-bub" style={{ width: 32, height: 32, borderRadius: 10 }}><Icon name={lookOf(c).icon} /></span>
                    <span>{h.name}</span>
                  </button>,
                  ...days.map((d) => {
                    const inside = d >= c.start_date && d <= c.end_date;
                    const v = cell(c, d);
                    if (!inside) return <span key={d} className="v-grid-c off" />;
                    if (!quickable(c)) return <button key={d} className={`v-grid-c t-${toneOf(c)} ${v ?? ''}`} onClick={() => setExact(c)} aria-label={`${h.name}, ${d}: log`}><Icon name={v === 'yes' ? 'check' : 'plus'} /></button>;
                    return (
                      <button key={d} className={`v-grid-c t-${toneOf(c)} ${v ?? ''}${changed.includes(key(c, d)) ? ' changed' : ''}`} onClick={() => cycle(c, d)}
                        aria-label={`${h.name}, ${parse(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}: ${v === 'yes' ? 'done' : v === 'no' ? 'not done' : 'not logged'}. Tap to change`}>
                        {v === 'yes' ? <Icon name="check" /> : v === 'no' ? <Icon name="x" /> : null}
                      </button>
                    );
                  }),
                ];
              })}
              {exercise.map((c) => [
                <button key={c.id} className={`v-grid-name t-${toneOf(c)}`} onClick={() => nav(`/c/${c.id}`)}>
                  <span className="v-bub" style={{ width: 32, height: 32, borderRadius: 10 }}><Icon name={c.sport ?? 'walk'} /></span>
                  <span>{c.title}</span>
                </button>,
                ...days.map((d) => {
                  if (d < c.start_date || d > c.end_date) return <span key={d} className="v-grid-c off" />;
                  const km = kmOn(c, d);
                  const ch = (act[c.id]?.adds.some((x) => x.date === d) || act[c.id]?.removes.some((id) => allActivities.find((a) => a.id === id)?.date === d)) ? ' changed' : '';
                  return (
                    <button key={d} className={`v-grid-c km t-${toneOf(c)}${km > 0 ? ' yes' : ''}${ch}`} onClick={() => setDaySheet({ c, d })} aria-label={`${c.title}, ${d}: ${km > 0 ? `${km.toFixed(1)} km` : 'nothing yet'}. Tap to add or change`}>
                      {km > 0 ? <b>{km >= 10 ? km.toFixed(0) : km.toFixed(1)}</b> : <Icon name="plus" />}
                    </button>
                  );
                }),
              ])}
            </div>
            <p className="small muted" style={{ margin: '12px 0 0' }}>Habits: tap once for ✓, twice for ✗, three times to clear. Walks, runs and rides: tap a day to add or change it (numbers are km). Tap a name to see its progress.</p>
          </section>
        ) : null}

        {exercise.length ? (
          <section className="v-rise" style={{ animationDelay: '.05s' }}>
            <div className="v-sec-h"><h2>Activities</h2><span>Walk · run · ride</span></div>
            <div className="stack tight">
              {exercise.map((c) => {
                const km = activities.filter((a) => a.sport === c.sport && a.date === today()).reduce((s, a) => s + a.km, 0);
                return (
                  <div key={c.id} className={`v-ex t-${toneOf(c)}`}>
                    <button className="top" onClick={() => nav(`/c/${c.id}`)}>
                      <span className="v-bub"><Icon name={c.sport ?? 'walk'} /></span>
                      <span className="grow"><span style={{ display: 'block', fontWeight: 800 }}>{c.title}</span><span style={{ fontSize: 12.5, fontWeight: 600, opacity: .75 }}>{km ? `${km.toFixed(1)} km today` : 'Nothing added today'}</span></span>
                      <Icon name="chev" />
                    </button>
                    <div className="acts">
                      <button className="strava" onClick={() => setAddFor(c)}><Icon name="link" />Add from Strava</button>
                      <button onClick={() => setManual(true)}><Icon name="camera" />Upload / Manual</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {!active.length && !loading ? (() => {
          const open = challenges.filter((c) => !c.joined && canJoin(c)).slice(0, 4);
          return (
            <>
              <EmptyState icon="edit" title="Your log starts with a challenge" text="Join one and you can tick off your days here: water, sleep, walks and more, all on one screen." />
              {open.length ? (
                <section>
                  <div className="v-sec-h"><h2>Open to join</h2><span>Pick one to start</span></div>
                  <div className="v-past">
                    {open.map((c) => (
                      <button key={c.id} className={`t-${toneOf(c)}`} onClick={() => nav(`/c/${c.id}`)}>
                        <span className="v-bub"><Icon name={lookOf(c).icon} /></span>
                        <span className="grow"><span className="t">{c.title}</span><span className="s">{fmtRange(c.start_date, c.end_date)} · {c.member_count.toLocaleString('en-IN')} joined</span></span>
                        <span className="v-pill live">Join</span>
                      </button>
                    ))}
                  </div>
                </section>
              ) : <Button style={{ width: 'auto', alignSelf: 'center' }} onClick={() => nav('/challenges')}>See challenges</Button>}
            </>
          );
        })() : null}

        {total ? (
          <div className="v-save" role="status" style={{ ['--acc' as string]: 'var(--ok)' }}>
            <span>{total} {total === 1 ? 'change' : 'changes'}</span>
            <button className="undo" onClick={() => { setDraft({}); setAct({}); }} disabled={busy}>Undo</button>
            <button className="go" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save all'}</button>
          </div>
        ) : null}
      </div>
      {daySheet ? <DaySheet c={daySheet.c} date={daySheet.d} onClose={() => setDaySheet(null)}
        acts={allActivities.filter((a) => a.sport === daySheet.c.sport && !a.removed_at)}
        edits={act[daySheet.c.id] ?? noEdits} setEdits={(f) => setAct((x) => ({ ...x, [daySheet.c.id]: f(x[daySheet.c.id] ?? noEdits) }))} /> : null}
      {guard}
      <HabitLogger c={exact} open={!!exact} onClose={() => setExact(null)} />
      <AddLinkSheet open={!!addFor} forChallenge={addFor} onClose={() => setAddFor(null)} />
      <ManualActivitySheet open={manual} onClose={() => setManual(false)} />
    </Page>
  );
}
