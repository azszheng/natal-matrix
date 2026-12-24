import type { GeoResult } from '@/lib/astro/types';

/** Birth details passed from a game to the main chart form, on this device only. */
export type BirthHandoff = { name?: string; date: string; time?: string; place?: GeoResult };

const KEY = 'nm:birth-handoff';
const TTL_MS = 2 * 60_000;

/** Store the details just long enough for the newly opened chart page to read them. */
export function leaveBirthHandoff(b: BirthHandoff) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...b, at: Date.now() })); } catch { /* storage unavailable */ }
}

/** Read and delete the details at once, so they don't stay on the device. */
export function takeBirthHandoff(): BirthHandoff | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    localStorage.removeItem(KEY);
    const { at, ...b } = JSON.parse(raw);
    if (typeof at !== 'number' || Date.now() - at > TTL_MS || typeof b.date !== 'string') return null;
    return b as BirthHandoff;
  } catch { return null; }
}
