import { describe, expect, it } from 'vitest';
import { computeNatalChart } from '../natal';
import { computeSynastry } from '../synastryScoring';
import { TIME_BODIES, stripTimeLines } from '../timeUnknown';
import { resolveTimezone } from '@/lib/timezone';
import { buildProviderCacheKey } from '@/lib/ai/interpretationInput';
import {
  buildSharedPatternSection, buildSynastryAspectSection,
  buildSynastryRelationshipSummarySection, buildSynastryThemeSection,
} from '@/lib/ai/synastryPrompts';
import type { ResolvedBirth } from '../types';

const PLACE = { lat: 41.88, lng: -87.63, city: 'Chicago', region: 'Illinois', country: 'United States' };
const chart = (name: string, date: string, time: string, timeUnknown = false) => {
  const { timezone, utc } = resolveTimezone(PLACE.lat, PLACE.lng, date, time);
  const b: ResolvedBirth = { ...PLACE, name, date, time, timezone, utc, julianDayUT: 0, ...(timeUnknown ? { timeUnknown: true } : {}) };
  return computeNatalChart(b);
};

const known = chart('Ana', '1988-05-09', '08:20');
const DATES = ['1990-03-14', '1985-07-02', '2001-11-23', '1972-01-30', '1994-04-03'];
const TIMES = ['00:00', '05:00', '12:00', '19:00', '23:59'];

describe('synastry with an unknown birth time', () => {
  it('keeps only contacts that hold at any time of day, and uses no angles or houses', () => {
    for (const date of DATES) {
      const r = computeSynastry(known, chart('Bo', date, '12:00', true));
      expect(r.aspects.length).toBeGreaterThan(5);
      expect(r.hasHouseData).toBe(false);
      expect(r.overlays).toEqual([]);
      const actual = TIMES.map(t => computeSynastry(known, chart('Bo', date, t)).aspects);
      for (const a of r.aspects) {
        expect(TIME_BODIES).not.toContain(a.bodyB);
        for (const list of actual) {
          expect(list.some(x => x.bodyA === a.bodyA && x.bodyB === a.bodyB && x.kind === a.kind), `${date} ${a.bodyA} ${a.kind} ${a.bodyB}`).toBe(true);
        }
      }
      // The person whose time is known keeps their angles.
      expect(r.patterns.every(p => !/house|Ascendant|Midheaven/.test(p.label))).toBe(true);
    }
  });

  it('works whichever person has no time, and with neither', () => {
    const bo = chart('Bo', DATES[0], '12:00', true);
    const flipped = computeSynastry(bo, known);
    expect(flipped.aspects.some(a => TIME_BODIES.includes(a.bodyA))).toBe(false);
    const both = computeSynastry(bo, chart('Cy', DATES[1], '12:00', true));
    expect(both.aspects.some(a => TIME_BODIES.includes(a.bodyA) || TIME_BODIES.includes(a.bodyB))).toBe(false);
    expect(both.aspects.length).toBeGreaterThan(0);
  });

  it('never tells the AI a made-up house or rising sign, and says the time is unknown', () => {
    for (const date of DATES) {
      const bo = chart('Bo', date, '12:00', true);
      const r = computeSynastry(known, bo);
      const sections = [
        buildSynastryRelationshipSummarySection(r, 'general', 'deepdive'),
        ...r.aspects.map(a => buildSynastryAspectSection(a, known, bo)),
        ...r.themes.map(t => buildSynastryThemeSection(t, known, bo)),
        ...r.patterns.map(p => buildSharedPatternSection(p, known, bo)),
      ];
      for (const s of sections) {
        expect(s.prompt).toMatch(/BIRTH TIME UNKNOWN for Bo\./);
        const lines = s.prompt.split('\n').filter(l => /^Bo('s evidence)?:/.test(l));
        expect(lines.length).toBeGreaterThan(0);
        for (const l of lines) expect(l).not.toMatch(/\bH\d{1,2}\b|Rising/);
      }
      const flip = buildSynastryRelationshipSummarySection(computeSynastry(bo, known), 'general', 'deepdive');
      expect(stripTimeLines(flip.prompt)).toMatch(/BIRTH TIME UNKNOWN for Bo\./);
    }
  });

  it('caches readings separately from ones made with a birth time, and from ones quoting old theme levels', () => {
    const key = (b: ReturnType<typeof chart>) =>
      buildProviderCacheKey(known, buildSynastryRelationshipSummarySection(computeSynastry(known, b), 'general', 'deepdive'), 'deepdive', 'claude');
    const withTime = key(chart('Bo', DATES[0], '09:00'));
    expect(withTime).toContain('|Relationship Reading: Ana & Bo|relative-themes::');
    expect(key(chart('Bo', DATES[0], '12:00', true))).not.toBe(withTime);
    // Readings that don't quote theme levels keep the key they always had.
    const bo = chart('Bo', DATES[0], '09:00');
    const asp = buildSynastryAspectSection(computeSynastry(known, bo).aspects[0], known, bo);
    expect(buildProviderCacheKey(known, asp, 'deepdive', 'claude')).toContain(`|${asp.label}::`);
  });
});
