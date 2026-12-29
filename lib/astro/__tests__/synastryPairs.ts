import { computeNatalChart } from '../natal';
import { birthWithoutPlace } from '../timeUnknown';
import { resolveTimezone } from '@/lib/timezone';
import type { NatalChart, ResolvedBirth } from '../types';

export type Known = 't' | 'u' | 'p';

/** Small repeatable random number generator. */
export function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// Populated places across time zones and latitudes.
const PLACES: [number, number][] = [
  [41.88, -87.63], [34.05, -118.24], [40.71, -74.01], [19.43, -99.13], [-23.55, -46.63], [51.51, -0.13],
  [48.86, 2.35], [6.52, 3.38], [30.04, 31.24], [28.61, 77.21], [31.23, 121.47], [35.68, 139.69], [-33.87, 151.21], [1.35, 103.82],
];

function chartFor(year: number, r: () => number, known: Known): NatalChart {
  const d = new Date(Date.UTC(1900, 0, 1) + (year - 1900) * 365.2425 * 864e5).toISOString();
  const input = { date: d.slice(0, 10), time: `${String(Math.floor(r() * 24)).padStart(2, '0')}:${String(Math.floor(r() * 60)).padStart(2, '0')}`, city: '', region: '', country: '' };
  const [lat, lng] = PLACES[Math.floor(r() * PLACES.length)];
  if (known === 'p') return computeNatalChart(birthWithoutPlace(input));
  const time = known === 'u' ? '12:00' : input.time;
  const b: ResolvedBirth = { ...input, time, lat, lng, julianDayUT: 0, ...resolveTimezone(lat, lng, input.date, time), ...(known === 'u' ? { timeUnknown: true } : {}) };
  return computeNatalChart(b);
}

/**
 * Unrelated pairs with the age gaps people actually compare: mostly similar
 * ages (partners, friends, siblings), some a generation apart.
 */
export function randomPair(r: () => number, a: Known = 't', b: Known = 't', gap?: number): [NatalChart, NatalChart] {
  const year = 1945 + r() * 65;
  const bell = (r() + r() + r() + r() - 2) * 10;
  const g = gap ?? (r() < 0.75 ? bell : (r() < 0.5 ? -1 : 1) * (18 + r() * 20));
  return [chartFor(year, r, a), chartFor(Math.min(2020, Math.max(1930, year + g)), r, b)];
}
