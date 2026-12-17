import { describe, it, expect } from 'vitest';
import { getDignityInfo } from '../dignities';

describe('modern rulerships', () => {
  it('assigns only the three standard modern rulers', () => {
    expect(getDignityInfo('pluto', 'scorpio').modernRuler).toBe('pluto');
    expect(getDignityInfo('uranus', 'aquarius').modernRuler).toBe('uranus');
    expect(getDignityInfo('neptune', 'pisces').modernRuler).toBe('neptune');
    for (const sign of ['aries', 'sagittarius', 'capricorn'] as const) {
      expect(getDignityInfo('sun', sign).modernRuler).toBeUndefined();
    }
  });

  it('does not call outer planets dignified in non-standard signs', () => {
    expect(getDignityInfo('uranus', 'capricorn').label).not.toBe('domicile');
    expect(getDignityInfo('neptune', 'sagittarius').label).not.toBe('domicile');
    expect(getDignityInfo('pluto', 'aries').label).not.toBe('domicile');
  });

  it('keeps standard domiciles', () => {
    expect(getDignityInfo('uranus', 'aquarius').label).toBe('domicile');
    expect(getDignityInfo('mars', 'aries').label).toBe('domicile');
    expect(getDignityInfo('saturn', 'capricorn').label).toBe('domicile');
  });
});
