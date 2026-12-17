'use client';

import { useEffect, useRef, useState } from 'react';
import type { NatalChart, ResolvedBirth } from '@/lib/astro/types';
import NowZodiacWheel from '@/components/charts/NowZodiacWheel';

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

// Days advance per real second while "playing" -- slow enough to read
// comfortably: the Moon (the fastest body, ~13°/day) takes roughly a
// minute per lap rather than a few seconds, inner planets drift visibly
// over the course of watching, and the outer planets barely creep --
// which is itself an accurate picture of how differently these bodies
// actually move.
const DAYS_PER_SECOND = 0.35;
const LOOP_AFTER_DAYS = 730; // ~2 years

export default function TodaySky({ onReady }: { onReady?: () => void }) {
  const [chart, setChart] = useState<NatalChart | null>(null);
  const [days, setDays] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [baseNow] = useState(() => Date.now());
  const rafRef = useRef<number>(0);
  const lastRef = useRef<number>(0);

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

  useEffect(() => {
    if (!playing) { lastRef.current = 0; return; }
    function tick(ts: number) {
      if (!lastRef.current) lastRef.current = ts;
      const dt = (ts - lastRef.current) / 1000;
      lastRef.current = ts;
      setDays(d => { const n = d + dt * DAYS_PER_SECOND; return n > LOOP_AFTER_DAYS ? 0 : n; });
      rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing]);

  if (!chart) return null;

  const displayDate = new Date(baseNow + days * 86400000);
  const dateLabel = days < 1 ? 'Now' : displayDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const btnStyle: React.CSSProperties = {
    fontSize: 13, fontFamily: 'var(--font-mono)', borderRadius: 1,
    width: 32, height: 28, cursor: 'pointer',
    color: 'var(--fg-muted)', background: 'var(--bg)',
    border: '1px solid var(--line)',
  };

  return (
    <section style={{ borderBottom: '1px solid var(--line)', background: 'var(--bg-raised)', padding: '26px 28px 30px' }}>
      <div style={{ maxWidth: 1040, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 28, lineHeight: 1.16, color: 'var(--fg)' }}>
            Where the sky stands on
          </h1>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--accent)', letterSpacing: '0.03em', whiteSpace: 'nowrap' }}>
            {dateLabel}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button onClick={() => setPlaying(p => !p)} style={btnStyle}>{playing ? '❚❚' : '▶'}</button>
            <button onClick={() => setDays(0)} style={btnStyle}>↺</button>
          </div>
        </div>

        <p style={{ margin: '0 0 18px', fontSize: 12, color: 'var(--fg-dim)', fontFamily: 'var(--font-sans)' }}>
          Click any sign, house number, or planet below to learn what it means.
        </p>

        <NowZodiacWheel bodies={chart.western.bodies} days={days} />
      </div>
    </section>
  );
}
