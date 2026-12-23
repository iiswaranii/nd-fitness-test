import type { Challenge, HabitLog } from '../lib/types';
import { habitByKey } from '../lib/habits';
import type { Progress } from '../lib/progress';

/**
 * Fun facts for a member's progress, made personal with their home town:
 * "You've walked 52 km — about Ludhiana to Jalandhar". Distances are by road, estimated from the straight
 * line (× 1.25), and always shown as "about".
 */
type Place = [name: string, lat: number, lng: number];
const P: Place[] = [
  // India — Punjab, Haryana, Delhi and nearby first
  ['Ludhiana', 30.90, 75.85], ['Amritsar', 31.63, 74.87], ['Jalandhar', 31.33, 75.58], ['Patiala', 30.34, 76.39], ['Chandigarh', 30.73, 76.78],
  ['Bathinda', 30.21, 74.95], ['Moga', 30.82, 75.17], ['Firozpur', 30.92, 74.61], ['Hoshiarpur', 31.53, 75.91], ['Pathankot', 32.27, 75.65],
  ['Sangrur', 30.25, 75.84], ['Mohali', 30.70, 76.72], ['Kapurthala', 31.38, 75.38], ['Rupnagar', 30.97, 76.53], ['Anandpur Sahib', 31.24, 76.50],
  ['Ambala', 30.38, 76.78], ['Karnal', 29.69, 76.99], ['Panipat', 29.39, 76.97], ['Kurukshetra', 29.97, 76.88], ['Sonipat', 28.99, 77.02],
  ['Rohtak', 28.90, 76.61], ['Hisar', 29.15, 75.72], ['Sirsa', 29.53, 75.03], ['Yamunanagar', 30.13, 77.27], ['Gurugram', 28.46, 77.03],
  ['Faridabad', 28.41, 77.32], ['Delhi', 28.61, 77.21], ['Noida', 28.54, 77.39], ['Meerut', 28.98, 77.71], ['Saharanpur', 29.97, 77.55],
  ['Agra', 27.18, 78.01], ['Mathura', 27.49, 77.67], ['Aligarh', 27.88, 78.08], ['Bareilly', 28.37, 79.43], ['Jaipur', 26.91, 75.79],
  ['Alwar', 27.55, 76.60], ['Ajmer', 26.45, 74.64], ['Jodhpur', 26.24, 73.02], ['Bikaner', 28.02, 73.31], ['Sri Ganganagar', 29.90, 73.88],
  ['Udaipur', 24.59, 73.71], ['Shimla', 31.10, 77.17], ['Manali', 32.24, 77.19], ['Dharamshala', 32.22, 76.32], ['Dehradun', 30.32, 78.03],
  ['Haridwar', 29.95, 78.16], ['Rishikesh', 30.09, 78.27], ['Nainital', 29.38, 79.46], ['Jammu', 32.73, 74.86], ['Srinagar', 34.08, 74.80],
  ['Leh', 34.15, 77.58], ['Lucknow', 26.85, 80.95], ['Kanpur', 26.45, 80.33], ['Varanasi', 25.32, 82.97], ['Prayagraj', 25.44, 81.85],
  ['Gwalior', 26.22, 78.18], ['Jhansi', 25.45, 78.57], ['Patna', 25.59, 85.14], ['Kolkata', 22.57, 88.36], ['Mumbai', 19.08, 72.88],
  ['Pune', 18.52, 73.86], ['Ahmedabad', 23.02, 72.57], ['Surat', 21.17, 72.83], ['Bhopal', 23.26, 77.41], ['Indore', 22.72, 75.86],
  ['Nagpur', 21.15, 79.09], ['Raipur', 21.25, 81.63], ['Ranchi', 23.34, 85.31], ['Bhubaneswar', 20.30, 85.82], ['Guwahati', 26.14, 91.74],
  ['Hyderabad', 17.39, 78.49], ['Bengaluru', 12.97, 77.59], ['Chennai', 13.08, 80.27], ['Kochi', 9.93, 76.27], ['Panaji', 15.49, 73.83],
  // United Kingdom
  ['London', 51.51, -0.13], ['Birmingham', 52.49, -1.89], ['Leicester', 52.64, -1.13], ['Coventry', 52.41, -1.51], ['Wolverhampton', 52.59, -2.13],
  ['Manchester', 53.48, -2.24], ['Leeds', 53.80, -1.55], ['Bradford', 53.80, -1.75], ['Nottingham', 52.95, -1.15], ['Liverpool', 53.41, -2.98],
  ['Oxford', 51.75, -1.26], ['Cambridge', 52.21, 0.12], ['Reading', 51.45, -0.97], ['Bristol', 51.45, -2.59], ['Brighton', 50.82, -0.14],
  ['Glasgow', 55.86, -4.25], ['Edinburgh', 55.95, -3.19],
  // Canada
  ['Toronto', 43.65, -79.38], ['Brampton', 43.73, -79.76], ['Mississauga', 43.59, -79.64], ['Hamilton', 43.26, -79.87], ['Niagara Falls', 43.09, -79.08],
  ['Kitchener', 43.45, -80.49], ['Ottawa', 45.42, -75.70], ['Montreal', 45.50, -73.57], ['Vancouver', 49.28, -123.12], ['Surrey', 49.19, -122.85],
  ['Abbotsford', 49.05, -122.33], ['Calgary', 51.05, -114.07], ['Edmonton', 53.55, -113.49], ['Winnipeg', 49.90, -97.14],
  // United States
  ['New York', 40.71, -74.01], ['Philadelphia', 39.95, -75.17], ['Washington', 38.91, -77.04], ['Boston', 42.36, -71.06], ['Chicago', 41.88, -87.63],
  ['San Francisco', 37.77, -122.42], ['Sacramento', 38.58, -121.49], ['Yuba City', 39.14, -121.62], ['Fresno', 36.74, -119.79], ['Los Angeles', 34.05, -118.24],
  ['Seattle', 47.61, -122.33], ['Houston', 29.76, -95.37], ['Dallas', 32.78, -96.80],
  // Australia and New Zealand
  ['Melbourne', -37.81, 144.96], ['Geelong', -38.15, 144.36], ['Sydney', -33.87, 151.21], ['Canberra', -35.28, 149.13], ['Brisbane', -27.47, 153.03],
  ['Adelaide', -34.93, 138.60], ['Perth', -31.95, 115.86], ['Auckland', -36.85, 174.76], ['Hamilton (NZ)', -37.79, 175.28], ['Wellington', -41.29, 174.78],
  // Middle East, Africa, Asia
  ['Dubai', 25.20, 55.27], ['Abu Dhabi', 24.45, 54.38], ['Sharjah', 25.35, 55.42], ['Nairobi', -1.29, 36.82], ['Mombasa', -4.04, 39.67],
  ['Kampala', 0.35, 32.58], ['Singapore', 1.35, 103.82], ['Kuala Lumpur', 3.14, 101.69], ['Bangkok', 13.76, 100.50],
];
const STATE_CITY: Record<string, string> = {
  Punjab: 'Ludhiana', Haryana: 'Karnal', Delhi: 'Delhi', Chandigarh: 'Chandigarh', 'Himachal Pradesh': 'Shimla', 'Jammu and Kashmir': 'Jammu',
  'Uttar Pradesh': 'Lucknow', Uttarakhand: 'Dehradun', Rajasthan: 'Jaipur', Gujarat: 'Ahmedabad', Maharashtra: 'Mumbai', 'Madhya Pradesh': 'Bhopal',
  Bihar: 'Patna', 'West Bengal': 'Kolkata', Karnataka: 'Bengaluru', 'Tamil Nadu': 'Chennai', Telangana: 'Hyderabad', Kerala: 'Kochi', Goa: 'Panaji',
  Odisha: 'Bhubaneswar', Assam: 'Guwahati', Chhattisgarh: 'Raipur', Jharkhand: 'Ranchi', Ladakh: 'Leh',
};
const COUNTRY_CITY: Record<string, string> = {
  India: 'Delhi', 'United Kingdom': 'London', Canada: 'Toronto', 'United States': 'New York', Australia: 'Melbourne', 'New Zealand': 'Auckland',
  'United Arab Emirates': 'Dubai', Kenya: 'Nairobi', Uganda: 'Kampala', Singapore: 'Singapore', Malaysia: 'Kuala Lumpur', Thailand: 'Bangkok',
};
const find = (n?: string | null) => (n ? P.find((p) => p[0].toLowerCase() === n.trim().toLowerCase()) : undefined);

export function homeOf(city?: string | null, state?: string | null, country?: string | null): Place | null {
  return find(city) ?? find(STATE_CITY[state ?? '']) ?? find(COUNTRY_CITY[country ?? '']) ?? null;
}

function roadKm(a: Place, b: Place): number {
  const R = 6371, r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(b[1] - a[1]) / 2) ** 2 + Math.cos(r(a[1])) * Math.cos(r(b[1])) * Math.sin(r(b[2] - a[2]) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h)) * 1.25;
}

export type Journey = { from: string; reached: { name: string; km: number } | null; next: { name: string; left: number } | null };

/** Where the member would be if they had walked their kilometres from home in one line. */
export function journey(home: Place, km: number): Journey | null {
  const all = P.filter((p) => p !== home).map((p) => ({ name: p[0], km: Math.round(roadKm(home, p)) })).filter((x) => x.km >= 8).sort((a, b) => a.km - b.km);
  if (!all.length) return null;
  const reached = [...all].reverse().find((x) => x.km <= km) ?? null;
  const nx = all.find((x) => x.km > km);
  return { from: home[0], reached, next: nx ? { name: nx.name, left: Math.max(1, Math.round(nx.km - km)) } : null };
}

/** `n` is how many of the pictured thing to draw; `sign` is what the road stone says. */
export type Fact = { icon: string; title: string; text: string; n?: number; sign?: [string, number] };

const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

export function factsFor(c: Challenge, p: Progress | null, logs: HabitLog[], home: Place | null): Fact[] {
  if (!p) return [];
  const out: Fact[] = [];
  const mine = logs.filter((l) => l.challenge_id === c.id);
  const total = mine.reduce((s, l) => s + (l.value || 0), 0);
  const h = habitByKey(c.habit_key);

  // distance, from exercise or from a daily-steps habit
  const km = c.category === 'activity' ? p.km : h?.key === 'steps' ? total / 1300 : h?.key === 'walk-after-meal' ? (total / 60) * 4.5 : 0;
  if (km >= 1) {
    const j = home ? journey(home, km) : null;
    if (j?.reached) out.push({ icon: 'pin', title: `${j.from} to ${j.reached.name}`, sign: j.next ? [j.next.name, j.next.left] : [j.reached.name, 0], text: `Your ${Math.round(km)} km would take you from ${j.from} to ${j.reached.name} (about ${j.reached.km} km by road).${j.next ? ` ${j.next.left} km more and you’d reach ${j.next.name}!` : ''}` });
    else if (j?.next) out.push({ icon: 'pin', title: `On the road to ${j.next.name}`, sign: [j.next.name, j.next.left], text: `${Math.round(km)} km done from ${j.from}. Just ${j.next.left} km more and you’d reach ${j.next.name}.` });
    const kcal = Math.round(km * (c.sport === 'ride' ? 25 : 60));
    out.push({ icon: 'sparkle', n: Math.max(1, Math.round(kcal / 260)), title: `About ${kcal.toLocaleString('en-IN')} kcal`, text: `Roughly the energy in ${plural(Math.max(1, Math.round(kcal / 260)), 'samosa')}. (A rough guide; it depends on your weight and pace.)` });
    if (km >= 5) out.push({ icon: 'walk', title: `${plural(Math.round(km / 0.4), 'lap')} of a running track`, n: Math.round(km / 0.4), text: `A standard track is 400 m. You’ve gone round it ${Math.round(km / 0.4).toLocaleString('en-IN')} times!` });
    if (km >= 42.2) out.push({ icon: 'trophy', title: `${(km / 42.195).toFixed(1)} marathons`, n: Math.floor(km / 42.195), text: 'A marathon is 42.2 km. You’ve covered that and more, one day at a time.' });
  }
  if (h?.key === 'water' && total > 0) {
    const L = total / 1000;
    out.push({ icon: 'drop', title: `${L.toFixed(L < 10 ? 1 : 0)} litres`, n: Math.max(1, Math.round(L / 15)), text: L >= 15 ? `That’s ${(L / 15).toFixed(1)} buckets of water (15 L each).` : `That’s ${Math.round(L)} big one-litre bottles. Keep sipping!` });
  }
  if (h?.key === 'sleep-hours' && total > 0) out.push({ icon: 'moon', title: `${Math.round(total)} hours of sleep`, text: `That’s ${(total / 24).toFixed(1)} full days of rest and repair.` });
  if (h?.kind === 'amount' && h.unit === 'min' && total >= 30) out.push({ icon: 'clock', title: `${(total / 60).toFixed(1)} hours`, text: `${Math.round(total)} minutes of ${h.name.toLowerCase()} so far. Small daily minutes become big results.` });
  if (c.category === 'habit' && p.metDays.length) {
    const d = p.metDays.length;
    out.push({ icon: 'check', n: d, title: plural(d, 'good day'), text: d >= 21 ? 'Three weeks strong. This is becoming part of who you are.' : d >= 7 ? 'A full week and more. Keep the chain going!' : 'Every day you show up makes the next one easier.' });
  }
  return out;
}
