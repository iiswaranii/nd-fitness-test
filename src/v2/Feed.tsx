import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { Button } from '../components/Form';
import { EmptyState } from '../components/EmptyState';
import { PullToRefresh } from '../components/PullToRefresh';
import { useToast } from '../components/Toast';
import { useStore } from '../lib/store';
import { useSession } from '../lib/session';
import { friendlyError } from '../lib/errors';
import { addDays, ago, today } from '../lib/dates';
import { canJoin, dayOf, progress, status, totalDays, unitOf } from '../lib/progress';
import { lookOf } from '../lib/look';
import type { Activity, Challenge, HabitLog } from '../lib/types';
import { toneOf } from './palette';
import { todayPct } from './Rings';
import { feedApi, forgetCardPhoto, myCardPhoto, QUOTES, uploadCardPhoto, type CardData, type Post, type Priority } from './feedData';
import { Card3D, shareCardImage } from './ShareCard';

function cardFor(c: Challenge, acts: Activity[], logs: HabitLog[]): CardData {
  const p = progress(c, acts, logs);
  let streak = 0;
  if (c.category === 'habit') { const set = new Set(p.metDays); let d = set.has(today()) ? today() : addDays(today(), -1); while (set.has(d)) { streak++; d = addDays(d, -1); } }
  const st = status(c);
  return {
    title: c.title, tone: toneOf(c), icon: lookOf(c).icon, day: dayOf(c), days: totalDays(c),
    value: +p.value.toFixed(1), target: c.target, unit: unitOf(c), pct: p.pct,
    today: st === 'active' ? Math.round(todayPct(c, logs, acts)) : undefined, streak: streak >= 2 ? streak : undefined, done: p.done,
  };
}

/** The feed: members' progress cards. The only thing anyone can post is their own card, once a day. */
export default function Feed() {
  const nav = useNavigate();
  const toast = useToast();
  const { user, profile } = useSession();
  const { challenges } = useStore();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [ready, setReady] = useState(true);
  const [compose, setCompose] = useState(false);
  const load = useCallback(async () => { try { const r = await feedApi.list(); setPosts(r.posts); setReady(r.ready); } catch { setPosts([]); } }, []);
  useEffect(() => { load(); }, [load, challenges.length]);

  const postedToday = !!posts?.some((p) => p.mine && p.day === today() && p.kind !== 'announcement');
  const { isAdmin } = useStore();
  const [announce, setAnnounce] = useState(false);
  const mine = challenges.filter((c) => c.joined && (status(c) === 'active' || status(c) === 'finished'));
  const cheer = async (p: Post) => {
    const on = !p.cheered;
    setPosts((ps) => ps!.map((x) => (x.id === p.id ? { ...x, cheered: on, cheers: x.cheers + (on ? 1 : -1) } : x)));
    if (on && navigator.vibrate) navigator.vibrate(10);
    try { await feedApi.cheer(p, on); } catch (e) { toast(friendlyError(e)); load(); }
  };

  return (
    <Page>
      <PullToRefresh onRefresh={load}>
        <div className="stack loose">
          <div className="v-hello v-rise">
            <div className="grow"><p className="sub">Cheer each other on</p><p className="hi">Feed</p></div>
          </div>

          {mine.length ? (
            <button className={`v-share-cta v-rise${postedToday ? ' done' : ''}`} onClick={() => setCompose(true)}>
              <span className="v-bub"><Icon name={postedToday ? 'check' : 'sparkle'} /></span>
              <span className="grow" style={{ minWidth: 0 }}>
                <b>{postedToday ? 'Shared today ✓ · make more cards' : 'Make today’s card'}</b>
                <span>{postedToday ? 'You can still make cards and save them to your phone.' : 'Show your progress and inspire the sangat.'}</span>
              </span>
              <Icon name="chev" />
            </button>
          ) : null}

          {isAdmin ? (
            <button className="v-ann-cta v-rise" onClick={() => setAnnounce(true)}>
              <span className="v-bub"><Icon name="bell" /></span>
              <span className="grow" style={{ minWidth: 0 }}><b>Post an announcement</b><span>Admins only · can be marked important or pinned</span></span>
              <Icon name="chev" />
            </button>
          ) : null}

          {!ready ? <p className="small muted" style={{ textAlign: 'center' }}>The feed switches on for everyone after the next app update.</p> : null}

          {posts === null ? <div className="v-panel v-skel"><span /><span /><span /></div>
            : posts.length ? posts.map((p, i) => p.kind === 'announcement' ? (
              <Announcement key={p.id} p={p} admin={isAdmin} onChange={load} />
            ) : (
              <article key={p.id} className="v-post v-rise" style={{ animationDelay: `${Math.min(i, 6) * 50}ms` }}>
                <div className="v-post-h">
                  <Avatar name={p.name} size={38} />
                  <div className="grow"><b>{p.mine ? 'You' : p.name}</b><span>{p.city ? `${p.city} · ` : ''}{ago(p.created_at)}</span></div>
                  {p.mine ? <button className="icon-btn" aria-label="Remove your post" onClick={async () => { try { await feedApi.remove(p); load(); toast('Post removed'); } catch (e) { toast(friendlyError(e)); } }}><Icon name="trash" /></button> : null}
                </div>
                <Card3D c={p.card} name={p.name} city={p.city} quote={p.quote} hint={i === 0} />
                <div className="v-post-a">
                  <button className="v-cheer" aria-pressed={p.cheered} onClick={() => cheer(p)} disabled={p.mine} aria-label={`${p.cheered ? 'Cheered' : 'Cheer'} ${p.name}. ${p.cheers} cheers`}>
                    <span className="e" aria-hidden="true">👏</span>{p.cheers ? p.cheers : ''} {p.cheered ? 'Cheered' : p.mine ? 'cheers' : 'Cheer'}
                  </button>
                  <span className="grow" />
                  {p.mine ? <button className="v-cheer" onClick={() => shareCardImage(p.card, p.name, p.city, p.quote).catch(() => toast('Couldn’t make the image. Please try again.'))}><Icon name="download" />Save</button> : null}
                </div>
              </article>
            )) : (
              <EmptyState icon="sparkle" title={mine.length ? 'Be the first to share' : 'The feed fills up once a challenge starts'}
                text={mine.length ? 'Make your card and inspire everyone in the challenge.' : 'Members share their progress cards here and cheer each other on. When you join a challenge, you can share yours too.'}>
                {mine.length || !challenges.some((c) => !c.joined && canJoin(c)) ? null : <Button style={{ width: 'auto' }} onClick={() => nav('/challenges?tab=open')}>Join a challenge</Button>}
              </EmptyState>
            )}
          {posts?.length ? <p className="small muted" style={{ textAlign: 'center' }}>Posts from the last 6 months</p> : null}
        </div>
      </PullToRefresh>
      <Composer open={compose} onClose={() => setCompose(false)} items={mine} posted={postedToday} name={(profile?.full_name || user?.name || 'Me').split(' ')[0]} city={profile?.city ?? null}
        onPosted={() => { setCompose(false); load(); toast('Shared! Your card is in the feed.'); }} />
      <AnnounceSheet open={announce} onClose={() => setAnnounce(false)} onPosted={() => { setAnnounce(false); load(); toast('Announcement posted'); }} />
    </Page>
  );
}

function Composer({ open, onClose, items, posted, name, city, onPosted }: { open: boolean; onClose: () => void; items: Challenge[]; posted: boolean; name: string; city: string | null; onPosted: () => void }) {
  const toast = useToast();
  const { allActivities, logs } = useStore();
  const [cid, setCid] = useState<string | null>(null);
  const [quote, setQuote] = useState(() => new Date().getDate() % QUOTES.length);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(() => myCardPhoto());
  const [upl, setUpl] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const live = items.filter((x) => status(x) === 'active');
  const all = cid === 'all' && live.length > 1;
  const c = items.find((x) => x.id === cid) ?? live[0] ?? items[0];
  const card = useMemo<CardData | null>(() => {
    if (!c) return null;
    if (all) {
      const parts = live.map((x) => cardFor(x, allActivities, logs));
      return {
        title: 'My challenges', tone: 'violet', icon: 'trophy', day: Math.max(...parts.map((q) => q.day)), days: Math.max(...parts.map((q) => q.days)),
        value: parts.length, target: parts.length, unit: parts.length === 1 ? 'challenge' : 'challenges', pct: parts.reduce((s, q) => s + q.pct, 0) / parts.length, done: false,
        multi: parts.map((q) => ({ title: q.title, tone: q.tone, icon: q.icon, pct: q.pct, value: q.value, target: q.target, unit: q.unit })), ...(photo ? { photo } : {}),
      };
    }
    return { ...cardFor(c, allActivities, logs), ...(photo ? { photo } : {}) };
  }, [c, all, live, allActivities, logs, photo]);
  if (!c || !card) return null;
  return (
    <Sheet open={open} onClose={onClose} label="Share your card">
      <div className="stack">
        <h2 className="h1" style={{ fontSize: 24 }}>Share your card</h2>
        <Card3D c={card} name={name} city={city} quote={quote} hint />
        <div className="add-row">
          <Button variant="secondary" loading={upl} onClick={() => fileRef.current?.click()}><Icon name="camera" />{photo ? 'Change photo' : 'Add your photo'}</Button>
          {photo ? <Button variant="ghost" onClick={() => { setPhoto(null); forgetCardPhoto(); }}><Icon name="x" />No photo</Button> : null}
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = '';
          if (!f) return;
          setUpl(true);
          try { setPhoto(await uploadCardPhoto(f)); } catch (er) { toast(friendlyError(er)); } finally { setUpl(false); }
        }} />
        {items.length > 1 ? (
          <div className="stack tight"><span className="small muted strong">Card for</span>
            <div className="v-opts">
              {live.length > 1 ? <button className="v-opt" aria-pressed={all} onClick={() => setCid('all')}>✨ All my challenges</button> : null}
              {items.map((x) => <button key={x.id} className="v-opt" aria-pressed={!all && x.id === c.id} onClick={() => setCid(x.id)}>{x.title}</button>)}
            </div>
          </div>
        ) : null}
        <div className="stack tight"><span className="small muted strong">Your line</span>
          <div className="v-opts">{QUOTES.map((q, i) => <button key={i} className="v-opt" aria-pressed={i === quote} onClick={() => setQuote(i)}>{q}</button>)}</div>
        </div>
        <p className="small muted" style={{ margin: 0 }}>{posted ? 'You’ve posted today. Make as many cards as you like and save them; your next post opens tomorrow.' : 'One post a day. Make as many cards as you like and save them to your phone.'}</p>
        <Button loading={busy} disabled={posted} onClick={async () => {
          setBusy(true);
          try { await feedApi.post({ challenge_id: all ? null : c.id, kind: card.done ? 'finished' : 'progress', quote, card }); onPosted(); }
          catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
        }}><Icon name={posted ? 'check' : 'sparkle'} />{posted ? 'Posted today · next post tomorrow' : 'Post to feed'}</Button>
        <Button variant="secondary" onClick={() => shareCardImage(card, name, city, quote).catch(() => toast('Couldn’t make the image. Please try again.'))}><Icon name="download" />Save or share image</Button>
      </div>
    </Sheet>
  );
}

const PRIO: Record<Priority, { label: string; icon: string; emoji: string }> = {
  normal: { label: 'Announcement', icon: 'bell', emoji: '📣' },
  important: { label: 'Important', icon: 'info', emoji: '⭐' },
  alert: { label: 'Alert', icon: 'alert', emoji: '⚠️' },
};

/** An admin's message in the feed: looks different from member cards, coloured by how urgent it is. */
function Announcement({ p, admin, onChange }: { p: Post; admin: boolean; onChange: () => void }) {
  const toast = useToast();
  const pr = PRIO[p.priority ?? 'normal'];
  return (
    <article className={`v-ann ${p.priority ?? 'normal'}${p.pinned ? ' pinned' : ''} v-rise`}>
      <div className="hd">
        <span className="badge"><span aria-hidden="true">{pr.emoji}</span>{pr.label}</span>
        {p.pinned ? <span className="pin">📌 Pinned</span> : null}
      </div>
      <p className="body">{p.body}</p>
      <div className="ft">
        <span className="who"><span className="dot" />From the admins · {p.name} · {ago(p.created_at)}</span>
        {admin ? (
          <span className="acts">
            <button onClick={async () => { try { await feedApi.setPinned(p, !p.pinned); onChange(); toast(p.pinned ? 'Unpinned' : 'Pinned to the top'); } catch (e) { toast(friendlyError(e)); } }}>{p.pinned ? 'Unpin' : 'Pin'}</button>
            <button onClick={async () => { try { await feedApi.remove(p); onChange(); toast('Announcement removed'); } catch (e) { toast(friendlyError(e)); } }}>Delete</button>
          </span>
        ) : null}
      </div>
    </article>
  );
}

function AnnounceSheet({ open, onClose, onPosted }: { open: boolean; onClose: () => void; onPosted: () => void }) {
  const toast = useToast();
  const [body, setBody] = useState('');
  const [prio, setPrio] = useState<Priority>('normal');
  const [pin, setPin] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} label="Post an announcement">
      <div className="stack">
        <h2 className="h1" style={{ fontSize: 24 }}>Post an announcement</h2>
        <textarea className="input" rows={5} maxLength={800} value={body} onChange={(e) => setBody(e.target.value)} placeholder="The next challenge starts on Monday. Join from the Challenges tab!" style={{ resize: 'vertical', minHeight: 120 }} />
        <span className="small muted" style={{ textAlign: 'right', marginTop: -8 }}>{body.length}/800</span>
        <div className="stack tight"><span className="small muted strong">How important is it?</span>
          <div className="v-opts">{(Object.keys(PRIO) as Priority[]).map((k) => <button key={k} className="v-opt" aria-pressed={prio === k} onClick={() => setPrio(k)}>{PRIO[k].emoji} {PRIO[k].label}</button>)}</div>
        </div>
        <button className="v-switch" role="switch" aria-checked={pin} onClick={() => setPin(!pin)}>
          <span style={{ minWidth: 0 }}><span className="strong" style={{ display: 'block' }}>📌 Pin to the top</span><span className="small muted">Stays above everything else until you unpin it.</span></span>
          <span className="knob" aria-hidden="true" />
        </button>
        {body.trim() ? <Announcement p={{ id: 'preview', user_id: '', name: 'You', city: null, challenge_id: null, day: today(), kind: 'announcement', quote: 0, card: null as unknown as CardData, body, priority: prio, pinned: pin, created_at: new Date().toISOString(), cheers: 0, cheered: false, mine: true }} admin={false} onChange={() => {}} /> : null}
        <Button loading={busy} onClick={async () => {
          setBusy(true);
          try { await feedApi.announce({ body, priority: prio, pinned: pin }); setBody(''); setPrio('normal'); setPin(false); onPosted(); }
          catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
        }}><Icon name="bell" />Post announcement</Button>
      </div>
    </Sheet>
  );
}
