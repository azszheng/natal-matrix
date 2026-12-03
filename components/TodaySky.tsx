'use client';

import { useEffect, useState } from 'react';
import type { NatalChart, ResolvedBirth } from '@/lib/astro/types';
import BirthAtmosphereHero from '@/components/BirthAtmosphere';

// Used only if the visitor's browser declines or lacks geolocation --
// New York, matching the sample location used elsewhere in this app.
const FALLBACK_LAT = 40.7128;
const FALLBACK_LNG = -74.006;
const GEOLOCATION_TIMEOUT_MS = 4000;

function resolvePosition(): Promise<{ lat: number; lng: number }> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return Promise.resolve({ lat: FALLBACK_LAT, lng: FALLBACK_LNG });
  }
  return new Promise((resolve) => {
    let settled = false;
    const fallback = () => {
      if (settled) return;
      settled = true;
      resolve({ lat: FALLBACK_LAT, lng: FALLBACK_LNG });
    };
    const timer = setTimeout(fallback, GEOLOCATION_TIMEOUT_MS);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      fallback,
      { timeout: GEOLOCATION_TIMEOUT_MS, maximumAge: 10 * 60 * 1000 },
    );
  });
}

function currentLocalDateTime(): { date: string; time: string } {
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return { date, time };
}

/**
 * Computes "right now, here" through the same /api/timezone + /api/chart
 * pipeline a real birth uses, then renders it through BirthAtmosphereHero --
 * reusing the natal chart calculation, atmosphere, moon icon, and sky band
 * exactly as they already work for an actual birth, just fed the current
 * moment and the visitor's location instead.
 */
export default function TodaySky({ onReady }: { onReady?: () => void }) {
  const [chart, setChart] = useState<NatalChart | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const { lat, lng } = await resolvePosition();
      if (cancelled) return;
      const { date, time } = currentLocalDateTime();

      try {
        const tzRes = await fetch('/api/timezone', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat, lng, date, time }),
        });
        if (!tzRes.ok || cancelled) return;
        const { timezone, utc, julianDayUT } = await tzRes.json();

        const resolved: ResolvedBirth = {
          name: '', date, time, city: '', region: '', country: '',
          lat, lng, timezone, utc, julianDayUT,
        };

        const chartRes = await fetch('/api/chart', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(resolved),
        });
        if (!chartRes.ok || cancelled) return;
        const c: NatalChart = await chartRes.json();
        if (!cancelled) { setChart(c); onReady?.(); }
      } catch {
        // Decorative widget -- silently stay hidden if anything fails.
      }
    }

    load();
    return () => { cancelled = true; };
  }, []);

  if (!chart) return null;

  return (
    <BirthAtmosphereHero
      chart={chart}
      kicker="Tonight's Sky"
      headline="The sky above you right now"
      skyCaption="The current sky · press play to watch it turn"
      skyReferenceLabel="now"
    />
  );
}
