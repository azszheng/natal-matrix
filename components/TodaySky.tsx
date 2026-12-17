'use client';

import { useEffect, useState } from 'react';
import type { NatalChart, ResolvedBirth } from '@/lib/astro/types';
import ZodiacFrieze from '@/components/charts/ZodiacFrieze';

// This view is the zodiac belt itself, not a location's sky -- it never
// needs the visitor's position, so there's no geolocation prompt. lat/lng
// are passed to /api/chart purely because that endpoint's shape requires
// them; nothing here reads houses or angles, which would depend on them.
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
  const [now] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;

    async function load() {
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
        // The frieze is the page's illumination, not its function: if the
        // ephemeris call fails the folio below still works on its own.
      }
    }

    load();
    return () => { cancelled = true; };
  }, [now]);

  const when = now.toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <section style={{ padding: '8px 0 0' }}>
      <div className="am-main" style={{ maxWidth: 1240, margin: '0 auto', padding: '0 40px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16, flexWrap: 'wrap', marginBottom: 10 }}>
          <p className="nm-gloss" style={{ margin: 0, fontSize: 17 }}>
            The planets along the zodiac as this page opened
          </p>
          <p className="nm-gloss nm-hide-narrow" style={{ margin: 0, fontSize: 16 }}>{when}</p>
        </div>
        <div className="nm-frame" style={{ padding: '6px 0', minHeight: chart ? undefined : 190 }}>
          {chart && (
            <div className="nm-ink-in" style={{ animation: 'nm-ink-in .9s cubic-bezier(.16,1,.3,1) both' }}>
              <ZodiacFrieze bodies={chart.western.bodies} ariaLabel={`Planet positions along the zodiac at ${when}`} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
