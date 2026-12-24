'use client';

import { useState } from 'react';
import { isTimeBody, isTimeUnknown } from '@/lib/astro/timeUnknown';
import type { NatalChart, BodyId, SignId } from '@/lib/astro/types';
import { SIGNS } from '@/lib/astro/types';
import {
  CX, CY, R_OUTER, R_SIGN_IN, R_HOUSE_IN, R_PLANET, R_CORE,
  lonToAngle, polarToXY, midAngle,
} from './wheel-geometry';
import { PLANET_GLYPH, SIGN_GLYPH, WHEEL_BODIES } from './glyphs';
import { PLANET_IMAGE, PLANET_SCALE } from './planetImages';
import { ASPECT_COLOR, signColor } from './wheelStyle';
import type { InterpretSection } from '@/lib/ai/prompts';
import { buildBodySection, buildHouseSection } from '@/lib/ai/prompts';
import SignInfoPanel from './SignInfoPanel';
import HouseInfoPanel from './HouseInfoPanel';

function signSectorPath(signIdx: number, ascLon: number): string {
  const startLon = signIdx * 30;
  const startA = lonToAngle(startLon, ascLon);
  const endA   = lonToAngle(startLon + 30, ascLon);
  const sO = polarToXY(R_OUTER,   startA);
  const eO = polarToXY(R_OUTER,   endA);
  const sI = polarToXY(R_SIGN_IN, startA);
  const eI = polarToXY(R_SIGN_IN, endA);
  return [
    `M ${sO.x.toFixed(2)} ${sO.y.toFixed(2)}`,
    `A ${R_OUTER} ${R_OUTER} 0 0 0 ${eO.x.toFixed(2)} ${eO.y.toFixed(2)}`,
    `L ${eI.x.toFixed(2)} ${eI.y.toFixed(2)}`,
    `A ${R_SIGN_IN} ${R_SIGN_IN} 0 0 1 ${sI.x.toFixed(2)} ${sI.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function houseSectorPath(startLon: number, endLon: number, ascLon: number): string {
  const startA = lonToAngle(startLon, ascLon);
  const endA   = lonToAngle(endLon,   ascLon);
  const sO = polarToXY(R_SIGN_IN, startA);
  const eO = polarToXY(R_SIGN_IN, endA);
  const sI = polarToXY(R_CORE,    startA);
  const eI = polarToXY(R_CORE,    endA);
  // CCW angular span in SVG space (since increasing longitude → decreasing SVG angle)
  const ccwSpan = ((startA - endA) + 360) % 360;
  const laf = ccwSpan > 180 ? 1 : 0;
  return [
    `M ${sO.x.toFixed(2)} ${sO.y.toFixed(2)}`,
    `A ${R_SIGN_IN} ${R_SIGN_IN} 0 ${laf} 0 ${eO.x.toFixed(2)} ${eO.y.toFixed(2)}`,
    `L ${eI.x.toFixed(2)} ${eI.y.toFixed(2)}`,
    `A ${R_CORE} ${R_CORE} 0 ${laf} 1 ${sI.x.toFixed(2)} ${sI.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

const MIN_SEP = 6;

export type PlacedBody = { id: string; angle: number; r: number; lon: number };

export function placePlanets(bodies: NatalChart['western']['bodies'], ascLon: number): PlacedBody[] {
  const placed = WHEEL_BODIES.filter(id => bodies[id]).map(id => ({
    id,
    angle: lonToAngle(bodies[id].longitude, ascLon),
    r: R_PLANET,
    lon: bodies[id].longitude,
  }));

  placed.sort((a, b) => a.angle - b.angle);
  const rings = [R_PLANET, R_PLANET - 14, R_PLANET - 28];
  const ringIdx: number[] = new Array(placed.length).fill(0);

  for (let i = 0; i < placed.length; i++) {
    const prev = placed[(i - 1 + placed.length) % placed.length];
    const angDiff = ((placed[i].angle - prev.angle + 360) % 360);
    if (angDiff < MIN_SEP && i > 0) {
      ringIdx[i] = (ringIdx[i - 1] + 1) % rings.length;
    }
    placed[i].r = rings[ringIdx[i]];
  }

  return placed;
}

type Props = {
  chart: NatalChart;
  onInterpret?: (s: InterpretSection) => void;
};

export default function WesternWheel({ chart, onInterpret }: Props) {
  const [hoveredId,     setHoveredId]     = useState<string | null>(null);
  const [hoveredSign,   setHoveredSign]   = useState<SignId | null>(null);
  const [selectedSign,  setSelectedSign]  = useState<SignId | null>(null);
  const [hoveredHouse,  setHoveredHouse]  = useState<number | null>(null);
  const [selectedHouse, setSelectedHouse] = useState<number | null>(null);

  // Without a birth time there are no houses or angles: draw the natural wheel, 0° Aries at the left.
  const noTime = isTimeUnknown(chart);
  const asc = noTime ? 0 : chart.western.houses.asc;
  const { houses, aspects } = chart.western;
  const bodies = noTime
    ? Object.fromEntries(Object.entries(chart.western.bodies).filter(([id]) => !isTimeBody(id))) as typeof chart.western.bodies
    : chart.western.bodies;

  const placed = placePlanets(bodies, asc);
  const placedMap = Object.fromEntries(placed.map(p => [p.id, p]));

  const signRing = SIGNS.map((sign, i) => {
    const startLon = i * 30;
    const midLon   = startLon + 15;
    const midA     = lonToAngle(midLon, asc);
    const midGlyph = polarToXY((R_OUTER + R_SIGN_IN) / 2, midA);
    return { sign, i, midGlyph };
  });

  const ticks = Array.from({ length: 72 }, (_, i) => {
    const lon = i * 5;
    const a   = lonToAngle(lon, asc);
    const isMajor = i % 2 === 0;
    const rInner  = isMajor ? R_OUTER - 9 : R_OUTER - 5;
    return { a, rInner };
  });

  const cusps = houses.cusps.map((lon, i) => {
    const a = lonToAngle(lon, asc);
    const outer = polarToXY(R_SIGN_IN,  a);
    const inner = polarToXY(R_HOUSE_IN, a);
    const nextLon = houses.cusps[(i + 1) % 12];
    const midA = midAngle(a, lonToAngle(nextLon, asc));
    const numPt  = polarToXY((R_SIGN_IN + R_HOUSE_IN) / 2, midA);
    return { outer, inner, num: i + 1, numPt, midA };
  });

  const ascA    = lonToAngle(asc, asc);
  const descA   = (ascA + 180) % 360;
  const mcA     = lonToAngle(chart.western.houses.mc, asc);
  const icA     = (mcA + 180) % 360;
  const ascOut  = polarToXY(R_OUTER, ascA);
  const descOut = polarToXY(R_OUTER, descA);
  const mcOut   = polarToXY(R_OUTER, mcA);
  const icOut   = polarToXY(R_OUTER, icA);

  const canInterpret = !!onInterpret;

  return (
    <>
    {selectedSign && (
      <SignInfoPanel signId={selectedSign} onClose={() => setSelectedSign(null)} />
    )}
    {selectedHouse && (
      <HouseInfoPanel houseNum={selectedHouse} onClose={() => setSelectedHouse(null)} />
    )}
    <svg
      viewBox="0 0 460 460"
      width="460"
      height="460"
      aria-label="Western natal chart wheel"
      style={{ fontFamily: 'var(--font-sans)' }}
    >
      <title>Western Natal Chart — {chart.input.name || 'Chart'}</title>

      <defs>
        <clipPath id="ww-earth-clip"><circle cx={CX} cy={CY} r={58} /></clipPath>
      </defs>

      <circle cx={CX} cy={CY} r={R_OUTER} fill="var(--bg-chart)" />

      {/* Degree ticks — drawn under the colored sign ring's boundary strokes
          but over its fill, white so they stay legible against any hue */}
      {ticks.map((t, i) => {
        const outer = polarToXY(R_OUTER,  t.a);
        const inner = polarToXY(t.rInner, t.a);
        return <line key={i} x1={outer.x} y1={outer.y} x2={inner.x} y2={inner.y}
          stroke="#fff" strokeOpacity={t.rInner === R_OUTER - 9 ? 0.5 : 0.28} strokeWidth="0.5" />;
      })}

      {/* Colored sign ring — bold hue per sign, matching the "right now"
          zodiac wheel. Click a sign to learn what it means. */}
      {signRing.map(({ sign, i, midGlyph }) => (
        <g
          key={sign}
          style={{ cursor: 'pointer' }}
          onMouseEnter={() => setHoveredSign(sign as SignId)}
          onMouseLeave={() => setHoveredSign(null)}
          onClick={() => setSelectedSign(sign as SignId)}
        >
          <path d={signSectorPath(i, asc)} fill={signColor(i)} stroke="var(--bg-chart)" strokeWidth="1.5" />
          {hoveredSign === sign && (
            <path d={signSectorPath(i, asc)} fill="#fff" fillOpacity={0.14} stroke="none" />
          )}
          <text x={midGlyph.x} y={midGlyph.y}
            textAnchor="middle" dominantBaseline="central"
            fontSize="18"
            fill="#fff" style={{ fontWeight: 700 }}>
            {SIGN_GLYPH[sign]}
          </text>
        </g>
      ))}

      {/* Ring borders */}
      <circle cx={CX} cy={CY} r={R_OUTER}   fill="none" stroke="var(--line-chart)" strokeWidth="1" />
      <circle cx={CX} cy={CY} r={R_SIGN_IN}  fill="none" stroke="var(--line-chart)" strokeWidth="1" />
      <circle cx={CX} cy={CY} r={R_HOUSE_IN} fill="none" stroke="var(--line-chart)" strokeWidth="1" />
      <circle cx={CX} cy={CY} r={R_CORE}     fill="none" stroke="var(--line-chart)" strokeWidth="0.5" strokeOpacity="0.3" />

      {/* Earth — fixed at the center, the literal point of view this chart
          is drawn from. Drawn before the aspect lines so they cross
          directly over it, same treatment as the "right now" wheel. */}
      <circle cx={CX} cy={CY} r={61} fill="#0a1830" opacity={0.35} />
      <image href="/assets/earth/earth.png" x={CX - 58} y={CY - 58} width={116} height={116}
        clipPath="url(#ww-earth-clip)" preserveAspectRatio="xMidYMid slice" />

      {/* Aspect lines — full planet-to-planet chords between each body's
          actual placed position (respecting ring-collision offsets), drawn
          over Earth with a dark underline so they stay legible against it. */}
      {aspects.map((asp, i) => {
        const pa = placedMap[asp.a];
        const pb = placedMap[asp.b];
        if (!pa || !pb) return null;
        const ptA = polarToXY(pa.r, pa.angle);
        const ptB = polarToXY(pb.r, pb.angle);
        return (
          <g key={i}>
            <title>{asp.a} {asp.kind} {asp.b} (orb {asp.orb.toFixed(2)}°)</title>
            <line x1={ptA.x} y1={ptA.y} x2={ptB.x} y2={ptB.y}
              stroke="#0a1018" strokeWidth="2.2" strokeOpacity="0.4" />
            <line x1={ptA.x} y1={ptA.y} x2={ptB.x} y2={ptB.y}
              stroke={ASPECT_COLOR[asp.kind]} strokeWidth="1.1" strokeOpacity="0.85" />
          </g>
        );
      })}

      {/* House sector hover highlights */}
      {!noTime && cusps.map(({ num }) => {
        const startLon = houses.cusps[num - 1];
        const endLon   = houses.cusps[num % 12];
        return (
          <path
            key={`house-sector-${num}`}
            d={houseSectorPath(startLon, endLon, asc)}
            fill="var(--accent)"
            fillOpacity={hoveredHouse === num ? 0.08 : 0}
            stroke="none"
            style={{ cursor: 'pointer', transition: 'fill-opacity 0.12s' }}
            onMouseEnter={() => setHoveredHouse(num)}
            onMouseLeave={() => setHoveredHouse(null)}
            onClick={() => setSelectedHouse(num)}
          />
        );
      })}

      {/* House cusp lines + house number labels */}
      {!noTime && cusps.map(({ outer, inner, num, numPt }) => (
        <g key={num}>
          <line x1={outer.x} y1={outer.y} x2={inner.x} y2={inner.y}
            stroke="var(--fg-dim)" strokeWidth="0.8" />
          <g
            style={{ cursor: 'pointer' }}
            onMouseEnter={() => setHoveredHouse(num)}
            onMouseLeave={() => setHoveredHouse(null)}
            onClick={() => setSelectedHouse(num)}
          >
            <circle cx={numPt.x} cy={numPt.y} r={10} fill="var(--bg-chart)" stroke="var(--line-chart)" strokeWidth="0.8" />
            <circle cx={numPt.x} cy={numPt.y} r={10}
              fill="var(--accent)" fillOpacity={hoveredHouse === num ? 0.18 : 0}
              stroke="var(--accent)" strokeWidth="0.8"
              strokeOpacity={hoveredHouse === num ? 0.6 : 0}
            />
            <text x={numPt.x} y={numPt.y}
              textAnchor="middle" dominantBaseline="central"
              fontSize="11" fill={hoveredHouse === num ? 'var(--accent)' : 'var(--fg-muted)'}
              fontFamily="var(--font-mono)" style={{ fontWeight: 700, transition: 'fill 0.12s' }}>
              {num}
            </text>
          </g>
        </g>
      ))}

      {/* ASC–DESC and MC–IC axes */}
      {!noTime && <>
      <line x1={ascOut.x} y1={ascOut.y} x2={descOut.x} y2={descOut.y}
        stroke="var(--accent)" strokeWidth="1.2" />
      <line x1={mcOut.x} y1={mcOut.y} x2={icOut.x} y2={icOut.y}
        stroke="var(--fg-muted)" strokeWidth="0.8" strokeDasharray="3 2" />
      </>}

      {/* Clickable planets — real photos for bodies that have one (same
          badge treatment as the "right now" wheel); the points that aren't
          photographable (nodes, Lilith, Part of Fortune) keep the plain
          glyph marker. */}
      {placed.map(({ id, angle, r }) => {
        const body = bodies[id as keyof typeof bodies];
        if (!body) return null;
        const pt = polarToXY(r, angle);
        const isRetro = body.isRetrograde;
        const isHovered = hoveredId === id;
        const image = PLANET_IMAGE[id as BodyId];

        const handlers = {
          onClick: canInterpret ? () => onInterpret(buildBodySection(id as BodyId, chart)) : undefined,
          onMouseEnter: canInterpret ? () => setHoveredId(id) : undefined,
          onMouseLeave: canInterpret ? () => setHoveredId(null) : undefined,
          style: { cursor: canInterpret ? 'pointer' : 'default' } as const,
        };

        if (image) {
          const badgeR = 13;
          const imgR = badgeR * (PLANET_SCALE[id as BodyId] ?? 1);
          const clipId = `ww-planet-clip-${id}`;
          return (
            <g key={id} {...handlers}>
              <title>{id} {body.sign} {body.signDegree.toFixed(2)}°{noTime ? '' : ` H${body.house}`}{isRetro ? ' ℞' : ''}</title>
              <defs>
                <clipPath id={clipId}><circle cx={pt.x} cy={pt.y} r={badgeR} /></clipPath>
              </defs>
              <circle cx={pt.x} cy={pt.y} r={badgeR + 2} fill="#0a1018" opacity={0.45} />
              <image href={image} x={pt.x - imgR} y={pt.y - imgR} width={imgR * 2} height={imgR * 2}
                clipPath={`url(#${clipId})`} preserveAspectRatio="xMidYMid slice" />
              <circle cx={pt.x} cy={pt.y} r={badgeR + 3} fill="none"
                stroke="var(--accent)" strokeWidth="1.2"
                opacity={isHovered ? 0.85 : 0} style={{ transition: 'opacity 0.12s' }} />
              <text x={pt.x} y={pt.y}
                textAnchor="middle" dominantBaseline="central" fontSize="10"
                fill="#1a1a1a" stroke="#fff" strokeWidth="2.2" paintOrder="stroke"
                style={{ fontWeight: 700 }}>
                {PLANET_GLYPH[id as BodyId]}
              </text>
              {isRetro && (
                <text x={pt.x + badgeR + 2} y={pt.y - badgeR} fontSize="8" fill="var(--retro)" style={{ fontWeight: 700 }}>℞</text>
              )}
            </g>
          );
        }

        const glyph = PLANET_GLYPH[id as keyof typeof PLANET_GLYPH];
        return (
          <g key={id} {...handlers}>
            <title>{id} {body.sign} {body.signDegree.toFixed(2)}°{noTime ? '' : ` H${body.house}`}{isRetro ? ' ℞' : ''}</title>
            {/* Hit area + hover highlight */}
            <circle cx={pt.x} cy={pt.y} r={10} fill="transparent" />
            <circle cx={pt.x} cy={pt.y} r={10}
              fill="var(--accent)" fillOpacity={isHovered ? 0.14 : 0}
              stroke="var(--accent)" strokeWidth="0.8"
              strokeOpacity={isHovered ? 0.5 : 0}
            />
            <text x={pt.x} y={pt.y}
              textAnchor="middle" dominantBaseline="central"
              fontSize="11"
              fill={isHovered ? 'var(--accent)' : isRetro ? 'var(--retro)' : 'var(--fg-glyph)'}
            >
              {glyph}
            </text>
            {isRetro && (
              <text x={pt.x + 7} y={pt.y - 5} fontSize="6" fill="var(--retro)">℞</text>
            )}
          </g>
        );
      })}

      {/* ASC / DESC / MC / IC labels */}
      {!noTime && (() => {
        const ascPt  = polarToXY(R_SIGN_IN - 12, ascA);
        const descPt = polarToXY(R_SIGN_IN - 12, descA);
        const mcPt   = polarToXY(R_SIGN_IN - 12, mcA);
        const icPt   = polarToXY(R_SIGN_IN - 12, icA);
        return (
          <>
            <text x={ascPt.x}  y={ascPt.y}  textAnchor="middle" dominantBaseline="central"
              fontSize="8" fill="var(--accent)" fontFamily="var(--font-mono)">AC</text>
            <text x={descPt.x} y={descPt.y} textAnchor="middle" dominantBaseline="central"
              fontSize="8" fill="var(--accent)" fontFamily="var(--font-mono)">DC</text>
            <text x={mcPt.x}   y={mcPt.y}   textAnchor="middle" dominantBaseline="central"
              fontSize="8" fill="var(--fg-muted)" fontFamily="var(--font-mono)">MC</text>
            <text x={icPt.x}   y={icPt.y}   textAnchor="middle" dominantBaseline="central"
              fontSize="8" fill="var(--fg-muted)" fontFamily="var(--font-mono)">IC</text>
          </>
        );
      })()}
    </svg>
    </>
  );
}
