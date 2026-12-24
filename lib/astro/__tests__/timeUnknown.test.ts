import { describe, expect, it } from 'vitest';
import { computeNatalChart } from '../natal';
import { resolveTimezone } from '@/lib/timezone';
import { timeFreeContext, TIME_BODIES } from '../timeUnknown';
import { buildChartContext, buildBodySection } from '@/lib/ai/prompts';
import type { ResolvedBirth } from '../types';

const PLACE = { lat: 41.88, lng: -87.63, city: 'Chicago', region: 'Illinois', country: 'United States' };
const birth = (date: string, time: string, timeUnknown = false): ResolvedBirth => {
  const { timezone, utc } = resolveTimezone(PLACE.lat, PLACE.lng, date, time);
  return { ...PLACE, date, time, timezone, utc, julianDayUT: 0, ...(timeUnknown ? { timeUnknown: true } : {}) };
};

describe('charts with an unknown birth time', () => {
  it('keeps only aspects that hold at every time of the day, and none to the angles', () => {
    for (const date of ['1990-03-14', '1985-07-02', '2001-11-23', '1972-01-30']) {
      const c = computeNatalChart(birth(date, '12:00', true));
      expect(c.western.timeUnknown).toBeDefined();
      const ends = ['00:00', '06:00', '18:00', '23:59'].map(t => computeNatalChart(birth(date, t)));
      for (const a of c.western.aspects) {
        expect(TIME_BODIES).not.toContain(a.a);
        expect(TIME_BODIES).not.toContain(a.b);
        for (const e of ends) {
          expect(e.western.aspects.some(x => x.kind === a.kind && ((x.a === a.a && x.b === a.b) || (x.a === a.b && x.b === a.a))), `${date} ${a.a} ${a.kind} ${a.b}`).toBe(true);
        }
      }
    }
  });

  it('reports a Moon that changes sign during the day', () => {
    // Find a day in 1990 when the Moon changes sign, then check it is reported.
    let found = false;
    for (let d = 1; d <= 28 && !found; d++) {
      const date = `1990-03-${String(d).padStart(2, '0')}`;
      const start = computeNatalChart(birth(date, '00:00')).western.bodies.moon.sign;
      const end = computeNatalChart(birth(date, '23:59')).western.bodies.moon.sign;
      const c = computeNatalChart(birth(date, '12:00', true));
      if (start !== end) {
        found = true;
        expect(c.western.timeUnknown!.signRange.moon).toEqual([start, end]);
      } else {
        expect(c.western.timeUnknown!.signRange.moon).toBeUndefined();
      }
    }
    expect(found).toBe(true);
  });

  it('keeps houses, angles and the noon time out of what the AI reads', () => {
    const c = computeNatalChart(birth('1990-03-14', '12:00', true));
    const text = timeFreeContext(buildChartContext(c), c);
    expect(text).toMatch(/^BIRTH TIME UNKNOWN/);
    const body = text.split('\n').slice(3).join('\n');
    expect(body).not.toMatch(/\bH\d{1,2}\b/);
    expect(body).not.toMatch(/\b(ASC|MC|cusp|houses?|ascendant|rising|12:00)\b/i);
    expect(body).toMatch(/sun: pisces/);
    expect(buildBodySection('sun', c).label).toBe('Sun in Pisces');
  });
});
