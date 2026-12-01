import type { Challenge } from '../lib/types';
import { groupOf, habitByKey } from '../lib/habits';

/**
 * Version 2 colours: every kind of task has its own pastel card colour and a strong accent.
 * Exercise: walk = lime, run = coral, ride = sky. Habits by group: water = aqua, sleep = lavender,
 * food = sunflower, movement = peach, mind = rose, digital = violet, self-care = mint, lifestyle = sand.
 * Each is a CSS class (t-…) so light and dark themes can each have their own shades.
 */
export type Tone = 'lime' | 'coral' | 'sky' | 'aqua' | 'lavender' | 'sun' | 'peach' | 'rose' | 'violet' | 'mint' | 'sand';

const BY_GROUP: Record<string, Tone> = {
  Hydration: 'aqua', Sleep: 'lavender', Nutrition: 'sun', Movement: 'peach', Mind: 'rose', Digital: 'violet', 'Self-care': 'mint', Lifestyle: 'sand',
};

export function toneOf(c: Pick<Challenge, 'category' | 'sport' | 'habit_key'>): Tone {
  if (c.category === 'activity') return c.sport === 'run' ? 'coral' : c.sport === 'ride' ? 'sky' : 'lime';
  const h = habitByKey(c.habit_key);
  return h ? BY_GROUP[groupOf(h).name] ?? 'mint' : 'mint';
}
