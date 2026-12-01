import type { Challenge } from '../lib/types';
import { groupOf, habitByKey } from '../lib/habits';

/**
 * One short "why this matters" line at the top of each challenge. Several per kind, picked by day so it
 * changes daily but stays the same while you look. General, widely accepted health guidance only.
 */
const SPORT: Record<string, string[]> = {
  walk: [
    'A brisk 30-minute walk most days is one of the simplest ways to look after your heart.',
    'Walking after meals helps your body manage blood sugar. Even 10 minutes counts.',
    'Regular walking strengthens bones and joints, and lifts your mood on the same day.',
    'The WHO suggests at least 150 minutes of moderate activity a week. A daily walk gets you there.',
    'Walking with others keeps you going. Every step you log here inspires someone else too.',
  ],
  run: [
    'Running builds a stronger heart and lungs, a little more with every run.',
    'Even short, easy runs improve sleep and help clear the mind.',
    'Consistency beats speed. Easy runs, done often, build lasting fitness.',
    'Running strengthens bones and muscles. Warm up, cool down, and listen to your body.',
  ],
  ride: [
    'Cycling is easy on the knees and great for your heart and leg strength.',
    'A regular ride builds stamina and is a joyful way to explore your city.',
    'Cycling to nearby places saves fuel, cuts pollution and keeps you fit at the same time.',
    'Steady rides train your heart and lungs without the impact of running.',
  ],
};

const GROUP: Record<string, string[]> = {
  Hydration: [
    'Drinking enough water helps your focus, energy and digestion all day.',
    'Even mild dehydration can cause tiredness and headaches. Sip through the day.',
    'Keep a bottle in sight. You drink more when water is easy to reach.',
  ],
  Sleep: [
    'Adults do best with 7–9 hours of sleep. Your body repairs itself while you rest.',
    'A regular bedtime improves mood, memory and immunity.',
    'Early to bed and early to rise gives your day a calm, unhurried start.',
  ],
  Nutrition: [
    'Less added sugar means steadier energy and better care for your teeth and heart.',
    'Home-cooked food, more vegetables and fewer fried snacks make a big difference over weeks.',
    'Small swaps every day add up: fruit instead of sweets, water instead of soft drinks.',
  ],
  Movement: [
    'Moving every day keeps muscles strong and joints flexible at every age.',
    'Short bursts of movement through the day are as valuable as one long workout.',
    'Strength and stretching keep you independent and active for years to come.',
  ],
  Mind: [
    'A few calm minutes of simran or breathing lower stress and bring clarity.',
    'Gratitude and reflection build a steady, positive mind.',
    'A peaceful mind supports a healthy body. Both grow with daily practice.',
  ],
  Digital: [
    'Less screen time means better sleep, more focus and more time for people you love.',
    'Put the phone down for a while. Your eyes and mind will thank you.',
  ],
  'Self-care': ['Small acts of self-care, done daily, keep you well for the long run.'],
  Lifestyle: ['Healthy routines are built one day at a time. Today counts.'],
};

const dayIndex = () => Math.floor(Date.now() / 864e5);

export function quoteFor(c: Challenge): string {
  let list: string[] | undefined;
  if (c.category === 'activity') list = SPORT[c.sport ?? 'walk'];
  else {
    const h = habitByKey(c.habit_key);
    list = h ? GROUP[groupOf(h).name] : undefined;
  }
  list = list?.length ? list : SPORT.walk;
  let seed = dayIndex();
  for (const ch of c.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  return list[seed % list.length];
}
