// Server only (uses the ephemeris): what holds across a birth day with an unknown time.
import { DateTime } from 'luxon';
import type { AspectKind, BodyId } from './types';
import { SIGNS } from './types';
import { ASPECTS, COMPUTED_BODIES, getOrb } from './constants';
import { computeBody, julday } from './sweph';
import type { TimeUnknownInfo } from './timeUnknown';

const separation = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const norm = (l: number) => ((l % 360) + 360) % 360;
const signOf = (l: number) => SIGNS[Math.floor(norm(l) / 30)];

/**
 * Longitudes of every computed body, hourly across the local birth day. With
 * no timezone (birthplace unknown), across every moment the date is current
 * somewhere on Earth: from UTC+14 to UTC-12.
 */
export function daySamples(date: string, timezone: string | null): Record<string, number>[] {
  const start = DateTime.fromISO(`${date}T00:00`, { zone: timezone ?? 'UTC+14' });
  const end = DateTime.fromISO(`${date}T23:59`, { zone: timezone ?? 'UTC-12' });
  const times: number[] = [];
  for (let t = start.toMillis(); t < end.toMillis(); t += 3_600_000) times.push(t);
  times.push(end.toMillis());
  return times.map(ms => {
    const jd = julday(new Date(ms).toISOString());
    const lon: Record<string, number> = {};
    for (const id of COMPUTED_BODIES) lon[id] = norm(computeBody(id, jd).longitude);
    lon.southNode = norm(lon.trueNode + 180);
    return lon;
  });
}

export function dayInfo(samples: Record<string, number>[]): TimeUnknownInfo {
  const signRange: TimeUnknownInfo['signRange'] = {};
  for (const id of Object.keys(samples[0])) {
    const signs = [...new Set(samples.map(s => signOf(s[id])))];
    if (signs.length > 1) signRange[id as BodyId] = signs;
  }
  return { signRange };
}

/** Whether an aspect is within orb at every moment of the birth day. */
export function holdsAllDay(samples: Record<string, number>[], a: BodyId, b: BodyId, kind: AspectKind) {
  const def = ASPECTS.find(d => d.kind === kind);
  if (!def || samples[0][a] === undefined || samples[0][b] === undefined) return false;
  const orb = getOrb(kind, a, b);
  return samples.every(s => Math.abs(separation(s[a], s[b]) - def.angle) <= orb);
}

