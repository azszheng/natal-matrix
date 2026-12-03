'use client';

import { useEffect, useRef, useState } from 'react';
import type { NatalChart, AspectKind, BodyId, BodyPosition } from '@/lib/astro/types';
import { SIGNS } from '@/lib/astro/types';
import { computeAspects } from '@/lib/astro/aspects';
import {
  CX, CY, R_OUTER, R_SIGN_IN, R_PLANET,
  lonToAngle, polarToXY,
} from './wheel-geometry';
import { PLANET_GLYPH, SIGN_GLYPH } from './glyphs';
import { placePlanets } from './WesternWheel';

// No chart location, no ascendant, no houses -- this is the zodiac itself,
// a fixed frame of reference every visitor sees identically. 0° Aries is
// anchored at the same spot every time (same rotation handedness as the
// natal wheel elsewhere in the app, just with the reference fixed at 0
// instead of an ascendant).
const FIXED_REF = 0;

const ASPECT_COLOR: Record<AspectKind, string> = {
  trine:       'var(--aspect-harmonious)',
  sextile:     'var(--aspect-harmonious)',
  conjunction: 'var(--aspect-neutral)',
  opposition:  'var(--aspect-dynamic)',
  square:      'var(--aspect-dynamic)',
  quincunx:    'var(--aspect-minor)',
};

// Days advance per real second while "playing" -- fast enough that the
// Moon's motion (the fastest body, ~13°/day) is visible within seconds,
// slow enough that a full loop shows real variety: the Moon races around
// dozens of times, inner planets complete a couple of cycles, Mars
// completes roughly one, and the outer planets barely creep -- which is
// itself an accurate picture of how differently these bodies actually move.
const DAYS_PER_SECOND = 2.2;
const LOOP_AFTER_DAYS = 730; // ~2 years

// Projects a real body forward by `days` using its own current daily
// motion (speedLongitude, already computed by Swiss Ephemeris) -- a linear
// approximation that drifts from true ephemeris over long spans, but is
// indistinguishable from reality over the scale of this decorative loop.
function advance(body: BodyPosition, days: number): BodyPosition {
  const longitude = ((body.longitude + body.speedLongitude * days) % 360 + 360) % 360;
  return { ...body, longitude };
}

type Props = {
  bodies: NatalChart['western']['bodies'];
  size?: number;
};

export default function NowZodiacWheel({ bodies, size = 460 }: Props) {
  const [days, setDays] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [baseNow] = useState(() => Date.now());
  const rafRef = useRef<number>(0);
  const lastRef = useRef<number>(0);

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

  const liveBodies = Object.fromEntries(
    (Object.entries(bodies) as [BodyId, BodyPosition][]).map(([id, b]) => [id, advance(b, days)]),
  ) as Record<BodyId, BodyPosition>;

  // South Node is synthesized as True Node + 180° -- always an exact
  // opposition, a tautology rather than a real chart signature. Same filter
  // natal.ts applies when building the real chart's aspect list.
  const aspects = computeAspects(liveBodies).filter(a =>
    !((a.a === 'trueNode' && a.b === 'southNode') || (a.a === 'southNode' && a.b === 'trueNode'))
  );
  const placed = placePlanets(liveBodies, FIXED_REF);
  const placedMap = Object.fromEntries(placed.map(p => [p.id, p]));

  const signRing = SIGNS.map((sign, i) => {
    const startLon = i * 30;
    const midLon   = startLon + 15;
    const startA   = lonToAngle(startLon, FIXED_REF);
    const midA     = lonToAngle(midLon, FIXED_REF);
    const startOuter = polarToXY(R_OUTER, startA);
    const startInner = polarToXY(R_SIGN_IN, startA);
    const midGlyph   = polarToXY((R_OUTER + R_SIGN_IN) / 2, midA);
    return { sign, startOuter, startInner, midGlyph };
  });

  const displayDate = new Date(baseNow + days * 86400000);
  const dateLabel = displayDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const btnStyle: React.CSSProperties = {
    fontSize: 12, fontFamily: 'var(--font-mono)', borderRadius: 1,
    width: 30, height: 26, cursor: 'pointer',
    color: 'var(--fg-muted)', background: 'var(--bg)',
    border: '1px solid var(--line)',
  };

  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: size, margin: '0 auto' }}>
      <svg viewBox="0 0 460 460" width="100%" aria-label="The zodiac right now" style={{ display: 'block' }}>
        <circle cx={CX} cy={CY} r={R_OUTER} fill="var(--bg-chart)" />

        {/* Aspect lines — recomputed live as the animation advances */}
        {aspects.map((asp, i) => {
          const pa = placedMap[asp.a];
          const pb = placedMap[asp.b];
          if (!pa || !pb) return null;
          const ptA = polarToXY(R_PLANET - 24, lonToAngle(liveBodies[asp.a].longitude, FIXED_REF));
          const ptB = polarToXY(R_PLANET - 24, lonToAngle(liveBodies[asp.b].longitude, FIXED_REF));
          return (
            <line key={i}
              x1={ptA.x} y1={ptA.y} x2={ptB.x} y2={ptB.y}
              stroke={ASPECT_COLOR[asp.kind]} strokeWidth="0.6" strokeOpacity="0.4"
            >
              <title>{asp.a} {asp.kind} {asp.b}</title>
            </line>
          );
        })}

        <circle cx={CX} cy={CY} r={R_OUTER}  fill="none" stroke="var(--line-chart)" strokeWidth="1" />
        <circle cx={CX} cy={CY} r={R_SIGN_IN} fill="none" stroke="var(--line-chart)" strokeWidth="1" />

        {/* Sign ring — fixed, same for every visitor */}
        {signRing.map(({ sign, startOuter, startInner, midGlyph }) => (
          <g key={sign}>
            <line x1={startOuter.x} y1={startOuter.y} x2={startInner.x} y2={startInner.y}
              stroke="var(--line-chart)" strokeWidth="1" />
            <text x={midGlyph.x} y={midGlyph.y}
              textAnchor="middle" dominantBaseline="central" fontSize="13"
              fill="var(--fg-glyph)">
              {SIGN_GLYPH[sign]}
            </text>
          </g>
        ))}

        {/* Planets — positioned by real ecliptic longitude, animated forward in time */}
        {placed.map(({ id, angle, r }) => {
          const body = liveBodies[id as BodyId];
          if (!body) return null;
          const pt = polarToXY(r, angle);
          const glyph = PLANET_GLYPH[id as BodyId];
          return (
            <g key={id}>
              <title>{id} — {body.longitude.toFixed(1)}°</title>
              <text x={pt.x} y={pt.y}
                textAnchor="middle" dominantBaseline="central" fontSize="12"
                fill={body.isRetrograde ? 'var(--retro)' : 'var(--fg-glyph)'}>
                {glyph}
              </text>
            </g>
          );
        })}
      </svg>

      <div style={{ position: 'absolute', bottom: 2, right: 2, display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--fg-dim)', letterSpacing: '0.04em' }}>
          {days < 1 ? 'Now' : dateLabel}
        </span>
        <button onClick={() => setPlaying(p => !p)} style={btnStyle}>{playing ? '❚❚' : '▶'}</button>
        <button onClick={() => setDays(0)} style={btnStyle}>↺</button>
      </div>
    </div>
  );
}
