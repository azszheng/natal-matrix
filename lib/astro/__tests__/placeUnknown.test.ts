import { describe, expect, it } from 'vitest';
import { DateTime } from 'luxon';
import { computeNatalChart } from '../natal';
import { computeSynastry } from '../synastryScoring';
import { birthWithoutPlace, timeFreeContext, timeUnknownSummary, TIME_BODIES } from '../timeUnknown';
import { computeAtmosphere } from '../atmosphere';
import { buildChartContext } from '@/lib/ai/prompts';
import type { BodyId, ResolvedBirth } from '../types';

const BLANK = { city: '', region: '', country: '' };
const noPlace = (date: string) => computeNatalChart(birthWithoutPlace({ date, time: '', ...BLANK }));
/** A birth at a real local time in a fixed-offset zone. */
const at = (date: string, time: string, zone: string) => {
  const utc = DateTime.fromISO(`${date}T${time}`, { zone }).toUTC().toISO()!;
  const b: ResolvedBirth = { ...BLANK, date, time, lat: 10, lng: 20, timezone: zone, utc, julianDayUT: 0 };
  return computeNatalChart(b);
};
const EXTREMES: [string, string][] = [
  ['00:00', 'UTC+14'], ['12:00', 'UTC+9'], ['00:00', 'UTC'], ['23:59', 'UTC'], ['12:00', 'UTC-6'], ['23:59', 'UTC-12'],
];
const DATES = ['1990-03-14', '1985-07-02', '2001-11-23', '1972-01-30', '1994-04-20', '1999-12-31'];

describe('charts with neither a birth time nor a birthplace', () => {
  it('shows only signs and aspects that hold wherever and whenever the person was born that date', () => {
    for (const date of DATES) {
      const c = noPlace(date);
      const range = c.western.timeUnknown!.signRange;
      for (const [time, zone] of EXTREMES) {
        const real = at(date, time, zone);
        for (const [id, b] of Object.entries(real.western.bodies)) {
          if (TIME_BODIES.includes(id as BodyId)) continue;
          expect(range[id as BodyId] ?? [c.western.bodies[id as BodyId].sign], `${date} ${time} ${zone} ${id}`).toContain(b.sign);
        }
        for (const a of c.western.aspects) {
          expect(real.western.aspects.some(x => x.kind === a.kind && ((x.a === a.a && x.b === a.b) || (x.a === a.b && x.b === a.a))), `${date} ${time} ${zone} ${a.a} ${a.kind} ${a.b}`).toBe(true);
        }
      }
    }
  });

  it('compares with another chart using only contacts that hold', () => {
    const ana = at('1988-05-09', '08:20', 'UTC-5');
    for (const date of DATES) {
      const r = computeSynastry(ana, noPlace(date));
      expect(r.aspects.length).toBeGreaterThan(0);
      for (const [time, zone] of EXTREMES) {
        const real = computeSynastry(ana, at(date, time, zone)).aspects;
        for (const a of r.aspects) {
          expect(real.some(x => x.bodyA === a.bodyA && x.bodyB === a.bodyB && x.kind === a.kind), `${date} ${zone} ${a.bodyA} ${a.kind} ${a.bodyB}`).toBe(true);
        }
      }
    }
  });

  it('says the birthplace is unknown and never gives the AI placeholder details', () => {
    const c = noPlace(DATES[0]);
    expect(timeUnknownSummary(c)).toMatch(/^Birth time and birthplace unknown/);
    const text = timeFreeContext(buildChartContext(c), c);
    expect(text).toMatch(/birthplace is unknown too/);
    expect(text).toMatch(/Birth: 1990-03-14 \(time unknown\) · birthplace unknown/);
    expect(text.split('\n').slice(3).join('\n')).not.toMatch(/\bH\d{1,2}\b|12:00/);
  });

  it('shows a plain daytime sky without looking up weather', async () => {
    const a = await computeAtmosphere(noPlace(DATES[0]));
    expect(a.isDaytime).toBe(true);
    expect(a.weatherCategory).toBe('unknown');
  });
});
