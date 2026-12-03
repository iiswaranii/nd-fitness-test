/**
 * Feed data. Members can only post their own progress card (numbers the app already has) with a quote
 * from QUOTES. One post a day. Posts are kept for 6 months.
 */
import { supabase } from '../lib/supabase';
import { auth } from '../lib/auth';
import { today } from '../lib/dates';
import type { Tone } from './palette';
import { samplesOn } from './samples';

export const QUOTES = [
  'Small steps, every day.',
  'Showing up is the win.',
  'Stronger than yesterday.',
  'One day at a time.',
  'Consistency beats intensity.',
  'Healthy body, peaceful mind.',
  'Together we go further.',
  'Progress, not perfection.',
  'My health, my commitment.',
  'Every day counts.',
];

/** What a card shows. Kept small; it's all the server stores for a post. */
export type CardData = {
  title: string; tone: Tone; icon: string;
  day: number; days: number;
  value: number; target: number; unit: string; pct: number;
  today?: number; // today's ring, 0–100
  streak?: number;
  done: boolean;
  /** The member's card photo (one per member, replaced when they pick a new one). */
  photo?: string;
  /** How the card is laid out (classic, bold, ring, stack, minimal); classic when missing. */
  layout?: CardLayout;
  /** A card for several challenges at once. */
  multi?: { title: string; tone: Tone; icon: string; pct: number; value: number; target: number; unit: string }[];
};
export type CardLayout = 'classic' | 'bold' | 'ring' | 'stack' | 'minimal';
export type Post = {
  id: string; user_id: string; name: string; city: string | null; challenge_id: string | null; day: string;
  kind: 'progress' | 'finished' | 'announcement'; quote: number; card: CardData; created_at: string; cheers: number; cheered: boolean; mine: boolean;
  /** Announcements (admins only): text, how urgent, and pinned to the top. */
  body?: string | null; priority?: Priority; pinned?: boolean;
};
export type Priority = 'normal' | 'important' | 'alert';

const LOCAL = 'ndf-feed-v1';
const local = (): Post[] => { try { return JSON.parse(localStorage.getItem(LOCAL) || '[]'); } catch { return []; } };
const saveLocal = (p: Post[]) => { try { localStorage.setItem(LOCAL, JSON.stringify(p.slice(0, 200))); } catch { /* ignore */ } };
const sixMonths = () => Date.now() - 180 * 864e5;

/** Example photos (made-up pictures) on some sample posts, to show how a card looks with a photo. */
const PHOTOS: Record<number, string> = { 1: 'sunrise-walk.jpg', 3: 'lake-ride.jpg', 6: 'morning-water.jpg' };

/** Made-up posts so the feed has life while trying the sample challenges. */
function samplePosts(): Post[] {
  const names = ['Harjit', 'Simran', 'Gurpreet', 'Navneet', 'Jaswant', 'Manpreet', 'Baljit', 'Kuldeep'];
  const cities = ['Ludhiana', 'Birmingham', 'Jalandhar', 'Toronto', 'Sirsa', 'Delhi', 'Nairobi', 'Amritsar'];
  const cards: [string, Tone, string, number, number, number, number, string, boolean][] = [
    ['21 Day Hydration', 'aqua', 'drop', 13, 21, 12, 21, 'days', false],
    ['100 km in November', 'lime', 'walk', 13, 30, 72.4, 100, 'km', false],
    ['Amrit Vela Challenge', 'lavender', 'moon', 13, 21, 11, 21, 'days', false],
    ['Ride 150 km in 14 days', 'sky', 'ride', 14, 14, 162.5, 150, 'km', true],
    ['No Junk Food Month', 'sun', 'leaf', 6, 30, 6, 30, 'days', false],
    ['October Steps', 'peach', 'pulse', 21, 21, 21, 21, 'days', true],
    ['21 Day Hydration', 'aqua', 'drop', 12, 21, 10, 21, 'days', false],
    ['100 km in November', 'lime', 'walk', 12, 30, 41.8, 100, 'km', false],
  ];
  return cards.map(([title, tone, icon, day, days, value, target, unit, done], i) => ({
    id: `sample-post-${i}`, user_id: `sample-u${i}`, name: names[i], city: cities[i], challenge_id: null, day: today(),
    kind: done ? 'finished' : 'progress', quote: (i * 3) % QUOTES.length,
    card: { title, tone, icon, day, days, value, target, unit, pct: Math.min(100, (value / target) * 100), today: done ? 100 : [100, 80, 100, 0, 100, 100, 60, 45][i], streak: [5, 0, 9, 0, 6, 21, 3, 0][i], done,
      ...(PHOTOS[i] ? { photo: `${import.meta.env.BASE_URL}samples/${PHOTOS[i]}` } : {}) },
    created_at: new Date(Date.now() - (i * 2 + 1) * 3600e3).toISOString(), cheers: [24, 18, 41, 63, 9, 88, 12, 7][i], cheered: false, mine: false,
  } as Post)).concat([
    { id: 'sample-ann-0', user_id: 'sample-admin', name: 'Admin', city: null, challenge_id: null, day: today(), kind: 'announcement', quote: 0, card: null as unknown as CardData,
      body: 'Week 2 of the Hydration challenge starts today! Keep a bottle with you and log every glass. 💧', priority: 'important', pinned: true,
      created_at: new Date(Date.now() - 20 * 3600e3).toISOString(), cheers: 0, cheered: false, mine: false },
    { id: 'sample-ann-1', user_id: 'sample-admin', name: 'Admin', city: null, challenge_id: null, day: today(), kind: 'announcement', quote: 0, card: null as unknown as CardData,
      body: 'Heavy fog tomorrow morning in Punjab. Please walk indoors or later in the day and stay safe.', priority: 'alert', pinned: false,
      created_at: new Date(Date.now() - 4.5 * 3600e3).toISOString(), cheers: 0, cheered: false, mine: false },
  ]);
}

export const feedApi = {
  async list(): Promise<{ posts: Post[]; ready: boolean }> {
    const me = (await auth.currentUser())?.id;
    let posts: Post[] = [], ready = true;
    if (supabase) {
      const { data, error } = await supabase.rpc('feed', { before_id: null });
      if (error) ready = false;
      else posts = (data ?? []).map((r: Omit<Post, 'mine' | 'id'> & { id: number }) => ({ ...r, id: String(r.id), mine: r.user_id === me }));
    } else posts = local().filter((p) => Date.parse(p.created_at) > sixMonths()).map((p) => ({ ...p, mine: p.user_id === me }));
    const cheered = new Set<string>(JSON.parse(localStorage.getItem('ndf-feed-cheers') || '[]'));
    const extra = samplesOn() ? samplePosts().map((p) => ({ ...p, cheered: cheered.has(p.id), cheers: p.cheers + (cheered.has(p.id) ? 1 : 0) })) : [];
    return { posts: [...posts, ...extra].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.created_at.localeCompare(a.created_at)), ready };
  },
  async post(p: { challenge_id: string | null; kind: Post['kind']; quote: number; card: CardData }): Promise<void> {
    const u = await auth.currentUser();
    if (!u) throw new Error('Please log in again.');
    if (supabase) {
      const { error } = await supabase.from('posts').insert({ user_id: u.id, challenge_id: p.challenge_id?.startsWith('sample-') ? null : p.challenge_id, day: today(), kind: p.kind, quote: p.quote, card: p.card });
      if (error) {
        if (error.code === '23505') throw new Error('You’ve already shared a card today. Come back tomorrow!');
        if (error.code === '42P01' || /posts/.test(error.message) && /exist|schema cache/i.test(error.message)) throw new Error('The feed switches on after the next database update.');
        throw error;
      }
      return;
    }
    const all = local();
    if (all.some((x) => x.user_id === u.id && x.day === today() && x.kind !== 'announcement')) throw new Error('You’ve already shared a card today. Come back tomorrow!');
    const prof = await auth.getProfile(u.id);
    all.unshift({ id: `p${Date.now()}`, user_id: u.id, name: (prof?.full_name || 'You').split(' ')[0], city: prof?.city ?? null, challenge_id: p.challenge_id, day: today(), kind: p.kind, quote: p.quote, card: p.card, created_at: new Date().toISOString(), cheers: 0, cheered: false, mine: true });
    saveLocal(all);
  },
  /** Admins: post an announcement (any number a day). */
  async announce(a: { body: string; priority: Priority; pinned: boolean }): Promise<void> {
    const u = await auth.currentUser();
    if (!u) throw new Error('Please log in again.');
    const body = a.body.trim().slice(0, 800);
    if (!body) throw new Error('Write a message first.');
    if (supabase) {
      const { error } = await supabase.from('posts').insert({ user_id: u.id, day: today(), kind: 'announcement', body, priority: a.priority, pinned: a.pinned });
      if (error) throw /posts|column/i.test(error.message) && /exist|schema cache/i.test(error.message) ? new Error('The feed switches on after the next database update.') : error;
      return;
    }
    const all = local();
    const prof = await auth.getProfile(u.id);
    all.unshift({ id: `a${Date.now()}`, user_id: u.id, name: (prof?.full_name || 'Admin').split(' ')[0], city: prof?.city ?? null, challenge_id: null, day: today(), kind: 'announcement', quote: 0, card: null as unknown as CardData, body, priority: a.priority, pinned: a.pinned, created_at: new Date().toISOString(), cheers: 0, cheered: false, mine: true });
    saveLocal(all);
  },
  async setPinned(post: Post, on: boolean): Promise<void> {
    if (post.id.startsWith('sample-')) throw new Error('This is a sample post, so it can’t be changed.');
    if (supabase) { const { error } = await supabase.from('posts').update({ pinned: on }).eq('id', Number(post.id)); if (error) throw error; return; }
    const all = local(); const x = all.find((y) => y.id === post.id); if (x) { x.pinned = on; saveLocal(all); }
  },
  async cheer(post: Post, on: boolean): Promise<void> {
    if (post.id.startsWith('sample-post-')) {
      const s = new Set<string>(JSON.parse(localStorage.getItem('ndf-feed-cheers') || '[]'));
      if (on) s.add(post.id); else s.delete(post.id);
      localStorage.setItem('ndf-feed-cheers', JSON.stringify([...s]));
      return;
    }
    const u = await auth.currentUser();
    if (!u) return;
    if (supabase) {
      const q = on ? supabase.from('post_cheers').insert({ post_id: Number(post.id), user_id: u.id }) : supabase.from('post_cheers').delete().eq('post_id', Number(post.id)).eq('user_id', u.id);
      const { error } = await q;
      if (error && error.code !== '23505') throw error;
      return;
    }
    const all = local();
    const x = all.find((y) => y.id === post.id);
    if (x) { x.cheered = on; x.cheers = Math.max(0, x.cheers + (on ? 1 : -1)); saveLocal(all); }
  },
  async remove(post: Post): Promise<void> {
    if (post.id.startsWith('sample-')) throw new Error('This is a sample post, so it can’t be changed.');
    if (supabase) { const { error } = await supabase.from('posts').delete().eq('id', Number(post.id)); if (error) throw error; return; }
    saveLocal(local().filter((x) => x.id !== post.id));
  },
};

/** Shrink a picked photo to a small JPEG (longest side 900 px). */
async function shrink(file: File, max = 900): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
    cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
    return await new Promise((r) => cv.toBlob((b) => r(b!), 'image/jpeg', .78));
  } finally { URL.revokeObjectURL(url); }
}
const PHOTO = 'ndf-card-photo';
export const myCardPhoto = () => { try { return localStorage.getItem(PHOTO); } catch { return null; } };
export function forgetCardPhoto() { try { localStorage.removeItem(PHOTO); } catch { /* ignore */ } }

/** Upload the member's card photo (replaces the previous one) and return its address. */
export async function uploadCardPhoto(file: File): Promise<string> {
  if (!supabase) {
    const blob = await shrink(file, 520);
    const url: string = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(blob); });
    try { localStorage.setItem(PHOTO, url); } catch { /* too big for this phone's storage: still used for this card */ }
    return url;
  }
  const u = await auth.currentUser();
  if (!u) throw new Error('Please log in again.');
  const blob = await shrink(file);
  const path = `${u.id}/card.jpg`;
  const { error } = await supabase.storage.from('card-photos').upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' });
  if (error) throw /bucket|not found/i.test(error.message) ? new Error('Photos on cards switch on after the next app update.') : error;
  const url = `${supabase.storage.from('card-photos').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  try { localStorage.setItem(PHOTO, url); } catch { /* ignore */ }
  return url;
}
