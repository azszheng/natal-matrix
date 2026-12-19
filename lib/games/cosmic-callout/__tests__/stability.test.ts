import { describe, expect, it } from 'vitest';
import { DateTime } from 'luxon';
import { computeBody, julday } from '@/lib/astro/sweph';
import { SIGNS } from '@/lib/astro/types';
import { birthWindow, BirthError, sampleTimes, stableChart } from '../personal/stability';

const LONDON = { lat: 51.5074, lng: -0.1278 };
const moonSignAt = (iso: string) => {
  const lon = computeBody('moon', julday(iso)).longitude;
  const s = SIGNS[Math.floor((((lon % 360) + 360) % 360) / 30)];
  return s.charAt(0).toUpperCase() + s.slice(1);
};

describe('birth window', () => {
  it('uses the local day in the historical time zone when the place is known', () => {
    const w = birthWindow({ date: '1990-07-15', place: LONDON });
    // London was on BST (UTC+1) in July 1990.
    expect(new Date(w.start).toISOString()).toBe('1990-07-14T23:00:00.000Z');
    expect(new Date(w.end).toISOString()).toBe('1990-07-15T22:59:00.000Z');
    expect(w.completeness).toBe('place');
  });

  it('spans every time zone when the place is unknown, never assuming UTC', () => {
    const d = birthWindow({ date: '1990-07-15' });
    expect(new Date(d.start).toISOString()).toBe('1990-07-14T10:00:00.000Z'); // 00:00 at UTC+14
    expect(new Date(d.end).toISOString()).toBe('1990-07-16T11:59:00.000Z');   // 23:59 at UTC−12
    const t = birthWindow({ date: '1990-07-15', time: '08:30' });
    expect(new Date(t.start).toISOString()).toBe('1990-07-14T18:30:00.000Z');
    expect(new Date(t.end).toISOString()).toBe('1990-07-15T20:30:00.000Z');
    expect(t.completeness).toBe('time');
  });

  it('is a single instant with date, time and place', () => {
    const w = birthWindow({ date: '1990-07-15', time: '08:30', place: LONDON });
    expect(w.start).toBe(w.end);
    expect(new Date(w.start).toISOString()).toBe('1990-07-15T07:30:00.000Z');
    expect(w.completeness).toBe('exact');
  });

  it('rejects bad input', () => {
    expect(() => birthWindow({ date: '1990-02-30' })).toThrow(BirthError);
    expect(() => birthWindow({ date: '1850-01-01' })).toThrow(BirthError);
    expect(() => birthWindow({ date: '1990-01-01', time: '25:00' })).toThrow(BirthError);
  });

  it('samples both ends and every hour', () => {
    const s = sampleTimes(0, 3.5 * 3_600_000);
    expect(s).toEqual([0, 3_600_000, 7_200_000, 10_800_000, 12_600_000]);
  });
});

describe('stable chart', () => {
  it('keeps the Moon only when its sign holds for the whole local day', () => {
    let kept = 0, dropped = 0;
    for (let i = 0; i < 40; i++) {
      const date = DateTime.fromISO('2000-03-01').plus({ days: i }).toISODate()!;
      const w = birthWindow({ date, place: LONDON });
      const a = moonSignAt(new Date(w.start).toISOString());
      const b = moonSignAt(new Date(w.end).toISOString());
      const chart = stableChart({ date, place: LONDON });
      const moon = chart.placements.find(p => p.startsWith('Moon in'));
      if (a === b) { expect(moon).toBe(`Moon in ${a}`); kept++; }
      else { expect(moon).toBeUndefined(); expect(chart.excluded.join(' ')).toMatch(/Moon: changes sign/); dropped++; }
    }
    // Over 40 days the Moon changes sign on roughly 18 of them.
    expect(kept).toBeGreaterThan(10);
    expect(dropped).toBeGreaterThan(10);
  });

  it('always keeps slow planets, and drops houses and angles without a time', () => {
    const c = stableChart({ date: '1985-11-02' });
    for (const p of ['Saturn', 'Uranus', 'Neptune', 'Pluto']) expect(c.placements.some(x => x.startsWith(`${p} in`))).toBe(true);
    expect(c.angles).toEqual([]);
    expect(c.houses).toEqual([]);
    expect(c.excluded.join(' ')).toMatch(/Rising sign, Midheaven and houses/);
    expect(c.completeness).toBe('date');
  });

  it('only reports aspects that are within orb across the window', () => {
    const wide = stableChart({ date: '1985-11-02' });
    const exact = stableChart({ date: '1985-11-02', time: '12:00', place: LONDON });
    // A wider window can only lose aspects, never gain them.
    for (const a of wide.aspects) expect(exact.aspects).toContain(a);
    for (const p of wide.placements) expect(exact.placements).toContain(p);
  });

  it('adds the rising sign, Midheaven and houses for an exact chart', () => {
    const c = stableChart({ date: '1985-11-02', time: '14:20', place: LONDON });
    expect(c.completeness).toBe('exact');
    expect(c.angles).toHaveLength(2);
    expect(c.angles[0]).toMatch(/^Ascendant in [A-Z][a-z]+$/);
    expect(c.houses).toHaveLength(10);
    expect(c.placements).toHaveLength(10);
  });
});
