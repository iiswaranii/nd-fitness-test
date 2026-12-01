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
import { dayOf, progress, status, totalDays, unitOf } from '../lib/progress';
import { lookOf } from '../lib/look';
import type { Activity, Challenge, HabitLog } from '../lib/types';
import { toneOf } from './palette';
import { todayPct } from './Rings';
import { feedApi, forgetCardPhoto, myCardPhoto, QUOTES, uploadCardPhoto, type CardData, type Post } from './feedData';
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

  const postedToday = !!posts?.some((p) => p.mine && p.day === today());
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
          <div className="v-hello v-rise"><div className="grow"><p className="sub">Cheer each other on</p><p className="hi">Feed</p></div></div>

          {mine.length ? (
            <button className="v-share-cta v-rise" disabled={postedToday} onClick={() => setCompose(true)}>
              <span className="v-bub"><Icon name={postedToday ? 'check' : 'sparkle'} /></span>
              <span className="grow" style={{ minWidth: 0 }}>
                <b>{postedToday ? 'You’ve shared today’s card' : 'Share today’s card'}</b>
                <span>{postedToday ? 'Come back tomorrow for your next one.' : 'Show your progress and inspire the sangat.'}</span>
              </span>
              {postedToday ? null : <Icon name="chev" />}
            </button>
          ) : null}

          {!ready ? <p className="small muted" style={{ textAlign: 'center' }}>The feed switches on for everyone after the next app update.</p> : null}

          {posts === null ? <div className="v-panel v-skel"><span /><span /><span /></div>
            : posts.length ? posts.map((p, i) => (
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
              <EmptyState icon="sparkle" title="Be the first to share" text="Share your progress card and inspire everyone in the challenge.">
                {mine.length ? null : <Button style={{ width: 'auto' }} onClick={() => nav('/challenges?tab=open')}>Join a challenge</Button>}
              </EmptyState>
            )}
          {posts?.length ? <p className="small muted" style={{ textAlign: 'center' }}>Posts from the last 6 months</p> : null}
        </div>
      </PullToRefresh>
      <Composer open={compose} onClose={() => setCompose(false)} items={mine} name={(profile?.full_name || user?.name || 'Me').split(' ')[0]} city={profile?.city ?? null}
        onPosted={() => { setCompose(false); load(); toast('Shared! Your card is in the feed.'); }} />
    </Page>
  );
}

function Composer({ open, onClose, items, name, city, onPosted }: { open: boolean; onClose: () => void; items: Challenge[]; name: string; city: string | null; onPosted: () => void }) {
  const toast = useToast();
  const { allActivities, logs } = useStore();
  const [cid, setCid] = useState<string | null>(null);
  const [quote, setQuote] = useState(() => new Date().getDate() % QUOTES.length);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(() => myCardPhoto());
  const [upl, setUpl] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const c = items.find((x) => x.id === cid) ?? items[0];
  const card = useMemo(() => (c ? { ...cardFor(c, allActivities, logs), ...(photo ? { photo } : {}) } : null), [c, allActivities, logs, photo]);
  if (!c || !card) return null;
  return (
    <Sheet open={open} onClose={onClose} label="Share your card">
      <div className="stack">
        <h2 className="h1" style={{ fontSize: 24 }}>Share your card</h2>
        <Card3D c={card} name={name} city={city} quote={quote} live={open} hint />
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
          <div className="stack tight"><span className="small muted strong">Challenge</span>
            <div className="v-opts">{items.map((x) => <button key={x.id} className="v-opt" aria-pressed={x.id === c.id} onClick={() => setCid(x.id)}>{x.title}</button>)}</div>
          </div>
        ) : null}
        <div className="stack tight"><span className="small muted strong">Your line</span>
          <div className="v-opts">{QUOTES.map((q, i) => <button key={i} className="v-opt" aria-pressed={i === quote} onClick={() => setQuote(i)}>{q}</button>)}</div>
        </div>
        <p className="small muted" style={{ margin: 0 }}>One card a day. Everyone in the app can see it and cheer you on.</p>
        <Button loading={busy} onClick={async () => {
          setBusy(true);
          try { await feedApi.post({ challenge_id: c.id, kind: card.done ? 'finished' : 'progress', quote, card }); onPosted(); }
          catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
        }}><Icon name="sparkle" />Post to feed</Button>
        <Button variant="secondary" onClick={() => shareCardImage(card, name, city, quote).catch(() => toast('Couldn’t make the image. Please try again.'))}><Icon name="download" />Save or share image</Button>
      </div>
    </Sheet>
  );
}
