import { describe, expect, it } from 'vitest';
import { DateTime } from 'luxon';
import tzlookup from 'tz-lookup';
import { computeBody, julday } from '@/lib/astro/sweph';
import { computeNatalChart } from '@/lib/astro/natal';
import { resolveTimezone } from '@/lib/timezone';
import { stableChart } from '../personal/stability';

// Checks that the charts the game writes cards from are right:
// 1. the ephemeris against independent textbook formulas (Meeus, "Astronomical
//    Algorithms", ch. 25 and 47), so a wrong flag, zodiac or time scale shows up;
// 2. the game's exact chart against the main site's chart calculator;
// 3. for partial birth data, that every claimed placement and aspect really
//    holds for any birth that day (any time, any place).

let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
const rad = (d: number) => (d * Math.PI) / 180;
const norm = (d: number) => ((d % 360) + 360) % 360;
const diff = (a: number, b: number) => { const d = Math.abs(norm(a) - norm(b)); return d > 180 ? 360 - d : d; };

function meeusSun(jd: number) {
  const T = (jd - 2451545) / 36525;
  const L0 = 280.46646 + 36000.76983 * T;
  const M = rad(357.52911 + 35999.05029 * T);
  const C = (1.914602 - 0.004817 * T) * Math.sin(M) + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
  return norm(L0 + C - 0.00569 - 0.00478 * Math.sin(rad(125.04 - 1934.136 * T)));
}

function meeusMoon(jd: number) {
  const T = (jd - 2451545) / 36525;
  const L = 218.3164477 + 481267.88123421 * T;
  const D = rad(297.8501921 + 445267.1114034 * T);
  const M = rad(357.5291092 + 35999.0502909 * T);
  const Mp = rad(134.9633964 + 477198.8675055 * T);
  const F = rad(93.272095 + 483202.0175233 * T);
  return norm(L + 6.288774 * Math.sin(Mp) + 1.274027 * Math.sin(2 * D - Mp) + 0.658314 * Math.sin(2 * D)
    + 0.213618 * Math.sin(2 * Mp) - 0.185116 * Math.sin(M) - 0.114332 * Math.sin(2 * F)
    + 0.058793 * Math.sin(2 * D - 2 * Mp) + 0.057066 * Math.sin(2 * D - M - Mp) + 0.053322 * Math.sin(2 * D + Mp)
    + 0.045758 * Math.sin(2 * D - M) - 0.040923 * Math.sin(M - Mp) - 0.03472 * Math.sin(D) - 0.030383 * Math.sin(M + Mp));
}

const randomDate = () => {
  const ms = Date.UTC(1900, 0, 2) + rand() * (Date.UTC(2025, 0, 1) - Date.UTC(1900, 0, 2));
  return new Date(ms).toISOString().slice(0, 10);
};
const randomTime = () => `${String(Math.floor(rand() * 24)).padStart(2, '0')}:${String(Math.floor(rand() * 60)).padStart(2, '0')}`;
// Populated places across many zones (historical DST rules differ).
const PLACES = [
  { lat: 34.05, lng: -118.24 }, { lat: 40.71, lng: -74.0 }, { lat: 51.51, lng: -0.13 }, { lat: 25.03, lng: 121.56 },
  { lat: -33.87, lng: 151.21 }, { lat: 19.43, lng: -99.13 }, { lat: 28.61, lng: 77.21 }, { lat: 55.76, lng: 37.62 },
  { lat: -23.55, lng: -46.63 }, { lat: 35.68, lng: 139.69 }, { lat: 6.52, lng: 3.38 }, { lat: 64.15, lng: -21.94 },
];

describe('chart accuracy', () => {
  it('matches independent Sun and Moon formulas (tropical zodiac, universal time)', () => {
    let worstSun = 0, worstMoon = 0;
    for (let i = 0; i < 300; i++) {
      const jd = julday(new Date(Date.UTC(1900, 0, 1) + rand() * 125 * 365.25 * 864e5).toISOString());
      worstSun = Math.max(worstSun, diff(computeBody('sun', jd).longitude, meeusSun(jd)));
      worstMoon = Math.max(worstMoon, diff(computeBody('moon', jd).longitude, meeusMoon(jd)));
    }
    // The textbook formulas are good to about 0.01° (Sun) and 0.1–0.3° (Moon, main terms only).
    expect(worstSun).toBeLessThan(0.02);
    expect(worstMoon).toBeLessThan(0.4);
  });

  it('gives the same exact chart as the main chart calculator', () => {
    for (let i = 0; i < 60; i++) {
      const date = randomDate(), time = randomTime(), place = PLACES[i % PLACES.length];
      let game;
      try { game = stableChart({ date, time, place }); } catch { continue; } // a clock-change gap
      const { utc } = resolveTimezone(place.lat, place.lng, date, time);
      const site = computeNatalChart({ utc, lat: place.lat, lng: place.lng } as Parameters<typeof computeNatalChart>[0]);
      const b = site.western.bodies;
      const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
      for (const id of ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const) {
        const line = game.placements.find(p => p.startsWith(`${cap(id)} in `))!;
        expect(line, `${date} ${time} ${id}`).toContain(`in ${cap(b[id]!.sign)}`);
        if (id !== 'sun' && id !== 'moon') expect(line.includes('retrograde'), `${date} ${id} retrograde`).toBe(b[id]!.isRetrograde);
        const n = b[id]!.house;
        expect(game.houses, `${date} ${time} ${id} house`).toContain(`${cap(id)} in the ${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'} house`);
      }
      expect(game.angles).toContain(`Ascendant in ${cap(b.asc!.sign)}`);
    }
  });

  it('only claims what holds for any birth that day, wherever and whenever it was', () => {
    for (let i = 0; i < 40; i++) {
      const date = randomDate();
      const partial = stableChart({ date });
      const place = PLACES[Math.floor(rand() * PLACES.length)];
      const withPlace = stableChart({ date, place });
      for (let k = 0; k < 6; k++) {
        // A real birth on that local date: random clock time, in the chosen place's zone.
        const time = randomTime();
        let exact;
        try { exact = stableChart({ date, time, place }); } catch { continue; }
        const local = DateTime.fromISO(`${date}T${time}`, { zone: tzlookup(place.lat, place.lng) });
        expect(local.toISODate()).toBe(date);
        const has = (f: string) => [...exact.placements, ...exact.aspects].some(x => x.replace(/ \(retrograde\)$/, '') === f.replace(/ \(retrograde\)$/, ''));
        for (const f of [...partial.placements, ...partial.aspects]) expect(has(f), `${date} date-only claims "${f}"`).toBe(true);
        for (const f of [...withPlace.placements, ...withPlace.aspects]) expect(has(f), `${date} date+place claims "${f}"`).toBe(true);
      }
    }
  });
});
