import { describe, expect, it } from 'vitest';
import { computeNatalChart } from '../natal';
import { sunAltitudeDeg } from '../atmosphere';
import { skyAngle } from '../skyAngle';
import { resolveTimezone } from '@/lib/timezone';

const PLACES = [[41.88, -87.63], [-33.87, 151.21], [1.35, 103.82], [51.51, -0.13]];
const HOURS = ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00', '21:00'];

describe('skyAngle', () => {
  it('puts the Sun above the horizon exactly when it was up, and planets on the side their house says', () => {
    for (const [lat, lng] of PLACES) for (const date of ['1990-03-14', '1985-07-02', '2001-12-20']) for (const time of HOURS) {
      const { timezone, utc } = resolveTimezone(lat, lng, date, time);
      const c = computeNatalChart({ lat, lng, date, time, timezone, utc, julianDayUT: 0, city: '', region: '', country: '' });
      const up = (lon: number) => skyAngle(lon, c.western.houses.asc) < 180;
      const alt = sunAltitudeDeg(lat, lng, Date.parse(utc));
      if (Math.abs(alt) > 1.5) expect(up(c.western.bodies.sun.longitude), `${lat} ${date} ${time}`).toBe(alt > 0);
      for (const id of ['moon', 'venus', 'mars', 'jupiter', 'saturn'] as const) {
        expect(up(c.western.bodies[id].longitude), `${lat} ${date} ${time} ${id}`).toBe(c.western.bodies[id].house >= 7);
      }
    }
  });

  it('moves a planet from rising to overhead to setting as the Ascendant advances', () => {
    expect([0, 90, 180, 270].map(d => skyAngle(100, 100 + d))).toEqual([0, 90, 180, 270]);
  });
});
