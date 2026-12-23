import { useCallback, useEffect, useRef, useState } from 'react';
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
import { friendlyError } from '../lib/errors';
import { ago, today } from '../lib/dates';
import { canJoin, status } from '../lib/progress';
import { feedApi, type CardData, type Post, type Priority } from './feedData';
import { Card3D } from './cards/Card3D';
import { shareCardImage } from './cards/image';
import { CardMaker, cardable } from './CardMaker';

/** The feed: members' progress cards. The only thing anyone can post is their own card, once a day. */
export default function Feed() {
  const nav = useNavigate();
  const toast = useToast();
  const { challenges } = useStore();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [ready, setReady] = useState(true);
  const [compose, setCompose] = useState(false);
  const load = useCallback(async () => { try { const r = await feedApi.list(); setPosts(r.posts); setReady(r.ready); } catch { setPosts([]); } }, []);
  useEffect(() => { load(); }, [load, challenges.length]);

  const postedToday = !!posts?.some((p) => p.mine && p.day === today() && p.kind !== 'announcement');
  const { isAdmin } = useStore();
  const [announce, setAnnounce] = useState(false);
  const { allActivities, logs } = useStore();
  const joined = challenges.filter((c) => c.joined && (status(c) === 'active' || status(c) === 'finished'));
  const mine = cardable(challenges, allActivities, logs);
  /** The one card shown in 3D (lifted); all others are still. */
  const [open, setOpen] = useState<string | null>(null);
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

          {!mine.length && joined.length ? (
            <div className="v-share-cta done v-rise" role="note">
              <span className="v-bub"><Icon name="sparkle" /></span>
              <span className="grow" style={{ minWidth: 0 }}><b>Your first card is one day away</b><span>Complete a day in your challenge and you can make a card to share.</span></span>
            </div>
          ) : null}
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
                <FeedCard p={p} up={open === p.id} onAway={() => setOpen((o) => (o === p.id ? null : o))} />
                <div className="v-post-a">
                  <button className="v-cheer" aria-pressed={p.cheered} onClick={() => cheer(p)} disabled={p.mine} aria-label={`${p.cheered ? 'Cheered' : 'Cheer'} ${p.name}. ${p.cheers} cheers`}>
                    <span className="e" aria-hidden="true">👏</span>{p.cheers ? p.cheers : ''} {p.cheered ? 'Cheered' : p.mine ? 'cheers' : 'Cheer'}
                  </button>
                  <button className="v-cheer v-view" aria-pressed={open === p.id} onClick={() => setOpen((o) => (o === p.id ? null : p.id))}>
                    <span className="e" aria-hidden="true">✨</span>{open === p.id ? 'Done' : 'View card'}
                  </button>
                  <span className="grow" />
                  {p.mine ? <button className="v-cheer" onClick={() => shareCardImage(p.card, p.name, p.city, p.quote).catch(() => toast('Couldn’t make the image. Please try again.'))}><Icon name="download" />Save</button> : null}
                </div>
              </article>
            )) : (
              <EmptyState icon="sparkle" title={joined.length ? 'Be the first to share' : 'The feed fills up once a challenge starts'}
                text={joined.length ? 'Make your card and inspire everyone in the challenge.' : 'Members share their progress cards here and cheer each other on. When you join a challenge, you can share yours too.'}>
                {joined.length || !challenges.some((c) => !c.joined && canJoin(c)) ? null : <Button style={{ width: 'auto' }} onClick={() => nav('/challenges?tab=open')}>Join a challenge</Button>}
              </EmptyState>
            )}
          {posts?.length ? <p className="small muted" style={{ textAlign: 'center' }}>Posts from the last 6 months</p> : null}
        </div>
      </PullToRefresh>
      <CardMaker open={compose} onClose={() => { setCompose(false); load(); }} items={mine} onPosted={load} />
      <AnnounceSheet open={announce} onClose={() => setAnnounce(false)} onPosted={() => { setAnnounce(false); load(); toast('Announcement posted'); }} />
    </Page>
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

/**
 * A card in the Feed: a still, premium print while scrolling (light, and nothing happens if a thumb brushes it).
 * "View card" lifts it out in 3D with its shine and glitter; it settles back once it scrolls mostly out of view.
 */
function FeedCard({ p, up, onAway }: { p: Post; up: boolean; onAway: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const away = useRef(onAway);
  away.current = onAway;
  useEffect(() => {
    if (!up || !ref.current) return;
    const io = new IntersectionObserver(([e]) => { if (e.intersectionRatio < .45) away.current(); }, { threshold: [0, .45, 1] });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [up]);
  return (
    <div ref={ref} className={`v-fcard${up ? ' up' : ''}`}>
      <Card3D c={p.card} name={p.name} city={p.city} quote={p.quote} live={up} showcase={up} scrollable />
    </div>
  );
}
