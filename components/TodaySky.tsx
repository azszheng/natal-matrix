'use client';

import { useCallback, useEffect, useState } from 'react';
import type { NatalChart, ResolvedBirth } from '@/lib/astro/types';
import NatalMoonIcon from '@/components/moon/NatalMoonIcon';
import NowZodiacWheel from '@/components/charts/NowZodiacWheel';
import { moonPhaseLabel } from '@/components/BirthAtmosphere';

// This view is the zodiac itself, not a location's sky -- it never needs
// the visitor's position, so there's no geolocation prompt and no fallback
// location to pick. lat/lng are passed to /api/chart purely because that
// endpoint's shape requires them; this component never reads or displays
// houses, an ascendant, or anything else that would depend on them.
const PLACEHOLDER_LAT = 0;
const PLACEHOLDER_LNG = 0;

// julianDayUT -- same J2000-epoch conversion app/api/timezone/route.ts uses,
// inlined here since it needs only the UTC instant, not a location-resolved
// timezone (which this component has no use for).
function julianDayUT(utc: string): number {
  const msFromJ2000 = new Date(utc).getTime() - new Date('2000-01-01T12:00:00Z').getTime();
  return 2451545.0 + msFromJ2000 / 86400000;
}

export default function TodaySky({ onReady }: { onReady?: () => void }) {
  const [chart, setChart] = useState<NatalChart | null>(null);
  const [dateLabel, setDateLabel] = useState('Now');
  const onDateChange = useCallback((label: string) => setDateLabel(label), []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const now = new Date();
      const utc = now.toISOString();

      const resolved: ResolvedBirth = {
        name: '',
        date: utc.slice(0, 10),
        time: utc.slice(11, 16),
        city: '', region: '', country: '',
        lat: PLACEHOLDER_LAT, lng: PLACEHOLDER_LNG,
        timezone: 'UTC', utc, julianDayUT: julianDayUT(utc),
      };

      try {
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

  const sun  = chart.western.bodies.sun;
  const moon = chart.western.bodies.moon;
  const moonPhase = ((moon.longitude - sun.longitude) % 360 + 360) % 360;

  return (
    <section style={{ borderBottom: '1px solid var(--line)', background: 'var(--bg-raised)', padding: '26px 28px 30px' }}>
      <div style={{ maxWidth: 1040, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 28, flexWrap: 'wrap', marginBottom: 18 }}>
          <div>
            <p style={{ margin: 0, fontSize: 10, letterSpacing: '0.22em', textTransform: 'uppercase', fontFamily: 'var(--font-mono)', color: 'var(--fg-dim)' }}>
              Right Now
            </p>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
              <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 28, lineHeight: 1.16, color: 'var(--fg)' }}>
                Where the sky stands today
              </h1>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--accent)', letterSpacing: '0.03em', whiteSpace: 'nowrap' }}>
                {dateLabel}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 44, height: 44, flexShrink: 0 }}>
              <NatalMoonIcon chart={chart} size={44} />
            </div>
            <div>
              <p style={{ margin: 0, fontSize: 9, letterSpacing: '0.14em', textTransform: 'uppercase', fontFamily: 'var(--font-mono)', color: 'var(--fg-dim)' }}>Moon</p>
              <p style={{ margin: '2px 0 0', fontSize: 14, fontWeight: 600, color: 'var(--fg)', whiteSpace: 'nowrap' }}>
                {moonPhaseLabel(moonPhase)}
              </p>
            </div>
          </div>
        </div>

        <NowZodiacWheel bodies={chart.western.bodies} onDateChange={onDateChange} />
      </div>
    </section>
  );
}
