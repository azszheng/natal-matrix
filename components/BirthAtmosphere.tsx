'use client';

import { useEffect, useState } from 'react';
import type { NatalChart } from '@/lib/astro/types';
import { computeAtmosphere, WEATHER_ENABLED, type BirthAtmosphere } from '@/lib/astro/atmosphere';
import { moonPhaseLabel } from '@/lib/astro/moonPhase';
import SkyBand from '@/components/charts/SkyBand';
import NatalMoonIcon from '@/components/moon/NatalMoonIcon';

// ── Label helpers ─────────────────────────────────────────────────────────────

function weatherLabel(atmo: BirthAtmosphere): string {
  if (atmo.weatherCategory === 'clear') return atmo.isDaytime ? 'Clear' : 'Clear Night';
  if (atmo.weatherCategory === 'cloudy') return 'Cloudy';
  if (atmo.weatherCategory === 'rain') return 'Rainy';
  if (atmo.weatherCategory === 'snow') return 'Snow';
  return 'Unknown';
}

function formatBirthLine(chart: NatalChart): { when: string; place: string } {
  const { date, time, city, region, country } = chart.input;
  const [y, mo, d] = date.split('-').map(Number);
  const jsDate = new Date(Date.UTC(y, mo - 1, d));
  const day = jsDate.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return { when: `${day}, ${time}`, place: [city, region || country].filter(Boolean).join(', ') };
}

// ── Main export ───────────────────────────────────────────────────────────────

export default function BirthAtmosphereHero({ chart }: { chart: NatalChart }) {
  const [atmo, setAtmo] = useState<BirthAtmosphere | null>(null);
  const [skyW, setSkyW] = useState(1600);
  const [skyH, setSkyH] = useState(340);

  useEffect(() => {
    let cancelled = false;
    computeAtmosphere(chart).then(a => { if (!cancelled) setAtmo(a); }).catch(() => {});
    return () => { cancelled = true; };
  }, [chart.input.utc]);

  useEffect(() => {
    function update() {
      // Draw the band at the frame's real width so nothing is cropped at
      // the edges (the frame sits inside a 1240px column with 40px gutters,
      // 16px on phones).
      const narrow = window.innerWidth < 720;
      const gutter = narrow ? 32 : 80;
      setSkyW(Math.max(300, Math.min(1160, window.innerWidth - gutter)));
      setSkyH(narrow ? 250 : 340);
    }
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const isDay = !!atmo && atmo.isDaytime && atmo.sunAltDeg > 6;
  const { when, place } = formatBirthLine(chart);

  return (
    <section style={{ padding: '8px 0 0' }}>
      <div className="am-main" style={{ maxWidth: 1240, margin: '0 auto', padding: '0 40px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24, flexWrap: 'wrap', marginBottom: 14 }}>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: 'clamp(26px, 2.6vw, 34px)', lineHeight: 1.15, color: 'var(--fg)', letterSpacing: '-0.01em' }}>
              The sky {place ? <>over {place} </> : null}at the moment of birth
            </h1>
            <p className="nm-gloss" style={{ margin: '6px 0 0', fontSize: 17 }}>{when}</p>
          </div>
          {atmo && (
            <div style={{ display: 'flex', gap: 26, alignItems: 'center', flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <NatalMoonIcon chart={chart} size={34} />
                <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 17, color: 'var(--fg)', lineHeight: 1.25 }}>
                  {moonPhaseLabel(atmo.moonPhase)}
                  <span className="nm-gloss" style={{ display: 'block', fontSize: 14 }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontStyle: 'normal', fontSize: 13 }}>{Math.round(atmo.moonPhase)}°</span> from the Sun
                  </span>
                </p>
              </div>
              {WEATHER_ENABLED && (
                <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 17, color: 'var(--fg)', lineHeight: 1.25 }}>
                  {weatherLabel(atmo)}
                  <span className="nm-gloss" style={{ display: 'block', fontSize: 14 }}>recorded weather</span>
                </p>
              )}
            </div>
          )}
        </div>
        <div className="nm-frame" style={{ padding: '5px 0', minHeight: skyH + 10 }}>
          {atmo && <SkyBand chart={chart} atmo={atmo} theme={isDay ? 'day' : 'night'} width={skyW} height={skyH} />}
        </div>
      </div>
    </section>
  );
}
