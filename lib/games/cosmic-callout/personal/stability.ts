import tzlookup from 'tz-lookup';
import { DateTime } from 'luxon';
import { ASPECTS, getOrb } from '@/lib/astro/constants';
import { computeBody, computeHouses, julday } from '@/lib/astro/sweph';
import { SIGNS, type AspectKind, type BodyId, type SignId } from '@/lib/astro/types';
import type { Completeness, StableChart } from './types';

// Which parts of a chart can be relied on when the birth time (or place) is
// uncertain. Server-only: it uses the Swiss Ephemeris.
//
// The possible birth moments form a window:
//   date + time + place  one instant (the full chart)
//   date + place         local 00:00–23:59 in the historical time zone
//   date + time          that clock time in any zone from UTC−12 to UTC+14
//   date only            the whole local day in any zone from UTC−12 to UTC+14
// The window is sampled at both ends and every hour between. A sign, aspect or
// pattern is kept only if it holds at every sample. Planets move smoothly, so
// a sign or an aspect's orb can only leave and re-enter the window's range by
// crossing a boundary that hourly sampling sees (the Moon, the fastest, moves
// about half a degree an hour). Noon is used only as the reference moment for
// naming the window; it is never treated as the birth time.

export const PLANETS: BodyId[] = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];

const BODY_NAME: Partial<Record<BodyId, string>> = {
  sun: 'Sun', moon: 'Moon', mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter',
  saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune', pluto: 'Pluto',
};
const ASPECT_NAME: Record<AspectKind, string> = {
  conjunction: 'conjunct', opposition: 'opposite', trine: 'trine', square: 'square', sextile: 'sextile', quincunx: 'quincunx',
};
const ELEMENT: Record<SignId, 'Fire' | 'Earth' | 'Air' | 'Water'> = {
  aries: 'Fire', leo: 'Fire', sagittarius: 'Fire', taurus: 'Earth', virgo: 'Earth', capricorn: 'Earth',
  gemini: 'Air', libra: 'Air', aquarius: 'Air', cancer: 'Water', scorpio: 'Water', pisces: 'Water',
};
const MODALITY: Record<SignId, 'Cardinal' | 'Fixed' | 'Mutable'> = {
  aries: 'Cardinal', cancer: 'Cardinal', libra: 'Cardinal', capricorn: 'Cardinal',
  taurus: 'Fixed', leo: 'Fixed', scorpio: 'Fixed', aquarius: 'Fixed',
  gemini: 'Mutable', virgo: 'Mutable', sagittarius: 'Mutable', pisces: 'Mutable',
};
const MAJOR: AspectKind[] = ['conjunction', 'opposition', 'trine', 'square', 'sextile'];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const signName = (s: SignId) => cap(s);
const bodyName = (b: BodyId) => BODY_NAME[b] ?? cap(b);

export type BirthDetails = {
  date: string;                     // YYYY-MM-DD, local to the birthplace
  time?: string;                    // HH:mm, local
  place?: { lat: number; lng: number };
};

export class BirthError extends Error {}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const HOUR = 3_600_000;

/** The earliest and latest UTC instants the birth could have happened at. */
export function birthWindow(b: BirthDetails): { start: number; end: number; completeness: Completeness; zone?: string } {
  if (!DATE_RE.test(b.date)) throw new BirthError('Enter the birth date as a full date.');
  const day = DateTime.fromISO(b.date, { zone: 'utc' });
  if (!day.isValid) throw new BirthError('That birth date isn’t a real date.');
  const year = day.year;
  if (year < 1900 || year > new Date().getUTCFullYear()) throw new BirthError('Birth dates from 1900 to today can be used.');
  if (b.time !== undefined && !TIME_RE.test(b.time)) throw new BirthError('Enter the birth time as hours and minutes.');
  if (b.place && !(Math.abs(b.place.lat) <= 90 && Math.abs(b.place.lng) <= 180)) throw new BirthError('That birthplace couldn’t be used.');

  if (b.place) {
    const zone = tzlookup(b.place.lat, b.place.lng);
    if (b.time) {
      const t = DateTime.fromISO(`${b.date}T${b.time}`, { zone });
      if (!t.isValid) throw new BirthError('That time doesn’t exist on that date in that place (a clock change).');
      return { start: t.toMillis(), end: t.toMillis(), completeness: 'exact', zone };
    }
    const from = DateTime.fromISO(`${b.date}T00:00`, { zone });
    const to = DateTime.fromISO(`${b.date}T23:59`, { zone });
    return { start: from.toMillis(), end: to.toMillis(), completeness: 'place', zone };
  }
  // Place unknown: the clock time (or whole day) could be in any zone from
  // UTC+14 (earliest UTC instant) to UTC−12 (latest).
  const [h, m] = b.time ? b.time.split(':').map(Number) : [0, 0];
  const localStart = Date.UTC(day.year, day.month - 1, day.day, h, m);
  const localEnd = b.time ? localStart : Date.UTC(day.year, day.month - 1, day.day, 23, 59);
  return { start: localStart - 14 * HOUR, end: localEnd + 12 * HOUR, completeness: b.time ? 'time' : 'date' };
}

type Sample = { lon: Record<string, number>; speed: Record<string, number> };

function sampleAt(ms: number): Sample {
  const jd = julday(new Date(ms).toISOString());
  const lon: Record<string, number> = {};
  const speed: Record<string, number> = {};
  for (const p of PLANETS) {
    const b = computeBody(p, jd);
    lon[p] = ((b.longitude % 360) + 360) % 360;
    speed[p] = b.speedLongitude;
  }
  return { lon, speed };
}

const signOf = (lon: number): SignId => SIGNS[Math.floor((((lon % 360) + 360) % 360) / 30)];

function separation(a: number, b: number) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Sample instants covering [start, end]: both ends and every hour between. */
export function sampleTimes(start: number, end: number): number[] {
  const out = [start];
  for (let t = start + HOUR; t < end; t += HOUR) out.push(t);
  if (end > start) out.push(end);
  return out;
}

export function stableChart(b: BirthDetails, sampler: (ms: number) => Sample = sampleAt): StableChart {
  const w = birthWindow(b);
  const samples = sampleTimes(w.start, w.end).map(sampler);
  const excluded: string[] = [];

  // Signs that hold across the window.
  const signs = new Map<BodyId, SignId>();
  for (const p of PLANETS) {
    const set = new Set(samples.map(s => signOf(s.lon[p])));
    if (set.size === 1) signs.set(p, [...set][0]);
    else excluded.push(`${bodyName(p)}: changes sign during the possible birth window`);
  }
  const retro = (p: BodyId) => samples.every(s => s.speed[p] < 0);
  const placements = [...signs].map(([p, s]) => `${bodyName(p)} in ${signName(s)}${p !== 'sun' && p !== 'moon' && retro(p) ? ' (retrograde)' : ''}`);

  // Aspects within orb at every sample (major aspects only, to keep themes clear).
  const aspects: string[] = [];
  const held: { a: BodyId; b: BodyId; kind: AspectKind }[] = [];
  for (let i = 0; i < PLANETS.length; i++) {
    for (let j = i + 1; j < PLANETS.length; j++) {
      const a = PLANETS[i], c = PLANETS[j];
      for (const def of ASPECTS) {
        if (!MAJOR.includes(def.kind)) continue;
        const orb = getOrb(def.kind, a, c);
        if (samples.every(s => Math.abs(separation(s.lon[a], s.lon[c]) - def.angle) <= orb)) {
          held.push({ a, b: c, kind: def.kind });
          aspects.push(`${bodyName(a)} ${ASPECT_NAME[def.kind]} ${bodyName(c)}`);
        }
      }
    }
  }

  // Patterns from what is stable.
  const patterns: string[] = [];
  const bySign = new Map<SignId, BodyId[]>();
  for (const [p, s] of signs) bySign.set(s, [...(bySign.get(s) ?? []), p]);
  for (const [s, ps] of bySign) if (ps.length >= 3) patterns.push(`${signName(s)} stellium (${ps.map(bodyName).join(', ')})`);
  const known = signs.size;
  const elements = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  const modes = { Cardinal: 0, Fixed: 0, Mutable: 0 };
  for (const s of signs.values()) { elements[ELEMENT[s]] += 1; modes[MODALITY[s]] += 1; }
  for (const [e, n] of Object.entries(elements)) {
    if (n >= Math.max(4, Math.ceil(known * 0.4))) patterns.push(`${e} emphasis (${n} of ${known} planets)`);
    if (n === 0 && known >= 8) patterns.push(`No planets in ${e} signs`);
  }
  for (const [m, n] of Object.entries(modes)) if (n >= Math.max(5, Math.ceil(known * 0.5))) patterns.push(`${m} emphasis (${n} of ${known} planets)`);
  const has = (x: BodyId, y: BodyId, k: AspectKind) => held.some(h => h.kind === k && ((h.a === x && h.b === y) || (h.a === y && h.b === x)));
  for (const o of held.filter(h => h.kind === 'opposition')) {
    for (const apex of PLANETS) {
      if (apex !== o.a && apex !== o.b && has(apex, o.a, 'square') && has(apex, o.b, 'square')) {
        patterns.push(`T-square (${bodyName(o.a)} opposite ${bodyName(o.b)}, both square ${bodyName(apex)})`);
      }
    }
  }
  for (let i = 0; i < PLANETS.length; i++) for (let j = i + 1; j < PLANETS.length; j++) for (let k = j + 1; k < PLANETS.length; k++) {
    const [x, y, z] = [PLANETS[i], PLANETS[j], PLANETS[k]];
    if (has(x, y, 'trine') && has(y, z, 'trine') && has(x, z, 'trine')) patterns.push(`Grand trine (${bodyName(x)}, ${bodyName(y)}, ${bodyName(z)})`);
  }

  // Angles and houses only for an exact moment and place.
  const angles: string[] = [];
  const houses: string[] = [];
  if (w.completeness === 'exact' && b.place) {
    const jd = julday(new Date(w.start).toISOString());
    const hc = computeHouses(jd, b.place.lat, b.place.lng);
    angles.push(`Ascendant in ${signName(signOf(hc.asc))}`, `Midheaven in ${signName(signOf(hc.mc))}`);
    const s0 = samples[0];
    for (const p of PLANETS) {
      const lon = s0.lon[p];
      let house = 12;
      for (let h = 0; h < 12; h++) {
        const from = hc.cusps[h], to = hc.cusps[(h + 1) % 12];
        if (from <= to ? lon >= from && lon < to : lon >= from || lon < to) { house = h + 1; break; }
      }
      houses.push(`${bodyName(p)} in the ${ordinal(house)} house`);
    }
  } else {
    excluded.push(
      w.completeness === 'place'
        ? 'Rising sign, Midheaven and houses: these need the birth time'
        : w.completeness === 'time'
          ? 'Rising sign, Midheaven and houses: these need the birthplace'
          : 'Rising sign, Midheaven and houses: these need the birth time and place',
    );
  }

  return { completeness: w.completeness, placements, aspects, patterns, angles, houses, excluded };
}

function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
