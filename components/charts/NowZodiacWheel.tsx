'use client';

import { useEffect, useRef, useState } from 'react';
import type { NatalChart, AspectKind, BodyId, BodyPosition, SignId } from '@/lib/astro/types';
import { SIGNS } from '@/lib/astro/types';
import { computeAspects } from '@/lib/astro/aspects';
import {
  CX, CY, R_OUTER, R_SIGN_IN, R_HOUSE_IN,
  lonToAngle, polarToXY,
} from './wheel-geometry';
import { PLANET_GLYPH, SIGN_GLYPH } from './glyphs';
import { placePlanets } from './WesternWheel';

// No chart location, no ascendant, no houses -- this is the zodiac itself,
// a fixed frame of reference every visitor sees identically. 0° Aries is
// anchored at the same spot every time (same rotation handedness as the
// natal wheel elsewhere in the app, just with the reference fixed at 0
// instead of an ascendant). House numbers use the "natural chart"
// convention -- Aries = 1st house, Taurus = 2nd, etc. -- the traditional
// default wheel astrologers fall back to when there's no real birth
// location to derive an ascendant from.
const FIXED_REF = 0;

const ASPECT_COLOR: Record<AspectKind, string> = {
  trine:       '#5fae7a',
  sextile:     '#5fae7a',
  conjunction: '#9a9a9a',
  opposition:  '#d6554a',
  square:      '#d6554a',
  quincunx:    '#c9a44c',
};

// One vivid hue per sign, evenly spaced around the color wheel -- a
// deliberately bolder, more saturated palette than the app's usual muted
// parchment theme, just for this widget.
function signColor(i: number): string {
  return `hsl(${i * 30}, 62%, 38%)`;
}

const PLANET_COLOR: Partial<Record<BodyId, string>> = {
  sun:             '#e8a93c',
  moon:            '#9fb3d6',
  mercury:         '#e07b3f',
  venus:           '#d6587a',
  mars:            '#c44536',
  jupiter:         '#8a5fc9',
  saturn:          '#9c6b3f',
  uranus:          '#3fa8a8',
  neptune:         '#3f6fc9',
  pluto:           '#7a6a5f',
  trueNode:        '#7a6fc9',
  southNode:       '#5f5590',
  chiron:          '#4f9c7a',
  blackMoonLilith: '#8a3a4a',
  partOfFortune:   '#c9b44c',
};
const DEFAULT_PLANET_COLOR = '#8a8a8a';

// Days advance per real second while "playing" -- slow enough to read
// comfortably: the Moon (the fastest body, ~13°/day) takes roughly a
// minute per lap rather than a few seconds, inner planets drift visibly
// over the course of watching, and the outer planets barely creep --
// which is itself an accurate picture of how differently these bodies
// actually move.
const DAYS_PER_SECOND = 0.35;
const LOOP_AFTER_DAYS = 730; // ~2 years

// Projects a real body forward by `days` using its own current daily
// motion (speedLongitude, already computed by Swiss Ephemeris) -- a linear
// approximation that drifts from true ephemeris over long spans, but is
// indistinguishable from reality over the scale of this decorative loop.
function advance(body: BodyPosition, days: number): BodyPosition {
  const longitude = ((body.longitude + body.speedLongitude * days) % 360 + 360) % 360;
  return { ...body, longitude };
}

function sectorPath(rOuter: number, rInner: number, startLon: number, endLon: number): string {
  const startA = lonToAngle(startLon, FIXED_REF);
  const endA   = lonToAngle(endLon,   FIXED_REF);
  const sO = polarToXY(rOuter, startA);
  const eO = polarToXY(rOuter, endA);
  const sI = polarToXY(rInner, startA);
  const eI = polarToXY(rInner, endA);
  return [
    `M ${sO.x.toFixed(2)} ${sO.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 0 0 ${eO.x.toFixed(2)} ${eO.y.toFixed(2)}`,
    `L ${eI.x.toFixed(2)} ${eI.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 0 1 ${sI.x.toFixed(2)} ${sI.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

type Props = {
  bodies: NatalChart['western']['bodies'];
  size?: number;
};

export default function NowZodiacWheel({ bodies, size = 520 }: Props) {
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
    const midA     = lonToAngle(midLon, FIXED_REF);
    const midGlyph = polarToXY((R_OUTER + R_SIGN_IN) / 2, midA);
    return { sign, i, path: sectorPath(R_OUTER, R_SIGN_IN, startLon, startLon + 30), midGlyph };
  });

  const houseRing = SIGNS.map((_, i) => {
    const startLon = i * 30;
    const midLon   = startLon + 15;
    const midA     = lonToAngle(midLon, FIXED_REF);
    const numPt    = polarToXY((R_SIGN_IN + R_HOUSE_IN) / 2, midA);
    return { house: i + 1, path: sectorPath(R_SIGN_IN, R_HOUSE_IN, startLon, startLon + 30), numPt };
  });

  const displayDate = new Date(baseNow + days * 86400000);
  const dateLabel = displayDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const btnStyle: React.CSSProperties = {
    fontSize: 13, fontFamily: 'var(--font-mono)', borderRadius: 1,
    width: 32, height: 28, cursor: 'pointer',
    color: 'var(--fg-muted)', background: 'var(--bg)',
    border: '1px solid var(--line)',
  };

  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: size, margin: '0 auto' }}>
      <svg viewBox="0 0 460 460" width="100%" aria-label="The zodiac right now" style={{ display: 'block' }}>
        <defs>
          <radialGradient id="nzw-earth" cx="38%" cy="32%" r="75%">
            <stop offset="0%"  stopColor="#bfe3ff" />
            <stop offset="35%" stopColor="#4f9fd8" />
            <stop offset="75%" stopColor="#1f5f9e" />
            <stop offset="100%" stopColor="#123a66" />
          </radialGradient>
          <clipPath id="nzw-earth-clip"><circle cx={CX} cy={CY} r={38} /></clipPath>
        </defs>

        <circle cx={CX} cy={CY} r={R_OUTER} fill="var(--bg-chart)" />

        {/* Colored sign ring */}
        {signRing.map(({ sign, i, path, midGlyph }) => (
          <g key={sign}>
            <path d={path} fill={signColor(i)} stroke="var(--bg-chart)" strokeWidth="1.5" />
            <text x={midGlyph.x} y={midGlyph.y}
              textAnchor="middle" dominantBaseline="central" fontSize="20"
              fill="#fff" style={{ fontWeight: 700 }}>
              {SIGN_GLYPH[sign as SignId]}
            </text>
          </g>
        ))}

        {/* House ring — natural-house numbers (Aries = 1st) */}
        {houseRing.map(({ house, path, numPt }) => (
          <g key={house}>
            <path d={path} fill="none" stroke="var(--line-chart)" strokeWidth="0.8" />
            <circle cx={numPt.x} cy={numPt.y} r={10} fill="var(--bg-chart)" stroke="var(--line-chart)" strokeWidth="0.8" />
            <text x={numPt.x} y={numPt.y}
              textAnchor="middle" dominantBaseline="central" fontSize="11"
              fill="var(--fg-muted)" fontFamily="var(--font-mono)" style={{ fontWeight: 700 }}>
              {house}
            </text>
          </g>
        ))}

        <circle cx={CX} cy={CY} r={R_HOUSE_IN} fill="none" stroke="var(--line-chart)" strokeWidth="1" />

        {/* Aspect lines — recomputed live as the animation advances */}
        {aspects.map((asp, i) => {
          const pa = placedMap[asp.a];
          const pb = placedMap[asp.b];
          if (!pa || !pb) return null;
          const ptA = polarToXY(44, lonToAngle(liveBodies[asp.a].longitude, FIXED_REF));
          const ptB = polarToXY(44, lonToAngle(liveBodies[asp.b].longitude, FIXED_REF));
          return (
            <line key={i}
              x1={ptA.x} y1={ptA.y} x2={ptB.x} y2={ptB.y}
              stroke={ASPECT_COLOR[asp.kind]} strokeWidth="1" strokeOpacity="0.55"
            >
              <title>{asp.a} {asp.kind} {asp.b}</title>
            </line>
          );
        })}

        {/* Earth — fixed at the center, the literal point of view this wheel is drawn from */}
        <circle cx={CX} cy={CY} r={40} fill="#0a1830" opacity={0.35} />
        <circle cx={CX} cy={CY} r={38} fill="url(#nzw-earth)" />
        <g clipPath="url(#nzw-earth-clip)" opacity={0.85}>
          <ellipse cx={CX - 12} cy={CY - 6}  rx={13} ry={9}  fill="#3f8a4f" />
          <ellipse cx={CX + 10} cy={CY + 10} rx={10} ry={14} fill="#3f8a4f" />
          <ellipse cx={CX - 4}  cy={CY + 16} rx={8}  ry={5}  fill="#2f7a42" />
          <ellipse cx={CX - 8}  cy={CY - 18} rx={16} ry={5}  fill="#fff" opacity={0.5} />
        </g>
        <circle cx={CX} cy={CY} r={38} fill="none" stroke="#bfe3ff" strokeWidth="0.8" strokeOpacity={0.5} />

        {/* Planets — bold colored badges, positioned by real ecliptic longitude */}
        {placed.map(({ id, angle, r }) => {
          const body = liveBodies[id as BodyId];
          if (!body) return null;
          const pt = polarToXY(r, angle);
          const glyph = PLANET_GLYPH[id as BodyId];
          const color = PLANET_COLOR[id as BodyId] ?? DEFAULT_PLANET_COLOR;
          const badgeR = id === 'sun' || id === 'moon' ? 13 : 10.5;
          return (
            <g key={id}>
              <title>{id} — {body.longitude.toFixed(1)}°{body.isRetrograde ? ' ℞' : ''}</title>
              <circle cx={pt.x} cy={pt.y} r={badgeR} fill={color} stroke="#fff" strokeWidth="1.2" strokeOpacity={0.85} />
              <text x={pt.x} y={pt.y}
                textAnchor="middle" dominantBaseline="central" fontSize={badgeR + 3}
                fill="#fff" style={{ fontWeight: 700 }}>
                {glyph}
              </text>
              {body.isRetrograde && (
                <text x={pt.x + badgeR + 2} y={pt.y - badgeR} fontSize="8" fill="#ffb199" style={{ fontWeight: 700 }}>℞</text>
              )}
            </g>
          );
        })}

        <circle cx={CX} cy={CY} r={R_OUTER} fill="none" stroke="var(--line-chart)" strokeWidth="1.5" />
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
