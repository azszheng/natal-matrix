'use client';

import { useState } from 'react';
import type { NatalChart, AspectKind, BodyId, BodyPosition, SignId } from '@/lib/astro/types';
import { SIGNS } from '@/lib/astro/types';
import { computeAspects } from '@/lib/astro/aspects';
import {
  CX, CY, R_OUTER, R_SIGN_IN, R_HOUSE_IN,
  lonToAngle, polarToXY,
} from './wheel-geometry';
import { PLANET_GLYPH, SIGN_GLYPH } from './glyphs';
import { placePlanets } from './WesternWheel';
import SignInfoPanel from './SignInfoPanel';
import HouseInfoPanel from './HouseInfoPanel';
import PlanetInfoPanel from './PlanetInfoPanel';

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

// Only bodies with a real photographic image in public/assets/planets are
// shown on the wheel -- no nodes, no lilith/part-of-fortune (not
// photographable points, just calculated positions), consistent with the
// request to use actual planet/luminary pictures rather than symbols for
// anything that isn't one.
const PLANET_IMAGE: Partial<Record<BodyId, string>> = {
  sun:     '/assets/planets/sun.png',
  moon:    '/assets/planets/moon.png',
  mercury: '/assets/planets/mercury.png',
  venus:   '/assets/planets/venus.png',
  mars:    '/assets/planets/mars.png',
  jupiter: '/assets/planets/jupiter.png',
  saturn:  '/assets/planets/saturn.png',
  uranus:  '/assets/planets/uranus.png',
  neptune: '/assets/planets/neptune.png',
  pluto:   '/assets/planets/pluto.png',
  chiron:  '/assets/planets/chiron.png',
};

// Each source photo crops its planet disc to a different size within its own
// frame (Sun and Moon fill theirs edge-to-edge, most others leave a visible
// margin) -- this scales each image up around its own center so the disc
// itself reads as the same size across bodies, independent of how tightly
// each photo happened to be cropped. 1 = used at native crop; Saturn is
// deliberately left smaller so enlarging it doesn't crop the rings off.
const PLANET_SCALE: Partial<Record<BodyId, number>> = {
  sun:     1,
  moon:    1.02,
  mercury: 1.2,
  venus:   1.2,
  mars:    1.2,
  jupiter: 1.15,
  saturn:  1.3,
  uranus:  1.2,
  neptune: 1.2,
  pluto:   1.0,
  chiron:  1.05,
};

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
  days: number;
  size?: number;
};

export default function NowZodiacWheel({ bodies, days, size = 520 }: Props) {
  const [selectedSign, setSelectedSign] = useState<SignId | null>(null);
  const [selectedHouse, setSelectedHouse] = useState<number | null>(null);
  const [selectedPlanet, setSelectedPlanet] = useState<BodyId | null>(null);

  const liveBodies = Object.fromEntries(
    (Object.entries(bodies) as [BodyId, BodyPosition][]).map(([id, b]) => [id, advance(b, days)]),
  ) as Record<BodyId, BodyPosition>;

  // South Node is synthesized as True Node + 180° -- always an exact
  // opposition, a tautology rather than a real chart signature. Same filter
  // natal.ts applies when building the real chart's aspect list.
  const aspects = computeAspects(liveBodies).filter(a =>
    !((a.a === 'trueNode' && a.b === 'southNode') || (a.a === 'southNode' && a.b === 'trueNode'))
  );
  // Only place bodies with a real planet image -- placePlanets resolves
  // overlap purely within whatever set it's given, so trimming first (rather
  // than placing all 15 and hiding some at render time) gives the visible
  // planets tighter, less wasted ring spacing.
  const visibleBodies = Object.fromEntries(
    Object.entries(liveBodies).filter(([id]) => id in PLANET_IMAGE),
  ) as NatalChart['western']['bodies'];
  const placed = placePlanets(visibleBodies, FIXED_REF);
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

  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: size, margin: '0 auto' }}>
      {selectedSign && <SignInfoPanel signId={selectedSign} onClose={() => setSelectedSign(null)} />}
      {selectedHouse && <HouseInfoPanel houseNum={selectedHouse} onClose={() => setSelectedHouse(null)} />}
      {selectedPlanet && liveBodies[selectedPlanet] && (
        <PlanetInfoPanel bodyId={selectedPlanet} position={liveBodies[selectedPlanet]} onClose={() => setSelectedPlanet(null)} />
      )}

      <svg viewBox="0 0 460 460" width="100%" aria-label="The zodiac right now" style={{ display: 'block' }}>
        <defs>
          <clipPath id="nzw-earth-clip"><circle cx={CX} cy={CY} r={58} /></clipPath>
        </defs>

        <circle cx={CX} cy={CY} r={R_OUTER} fill="var(--bg-chart)" />

        {/* Colored sign ring — click a sign to learn what it means */}
        {signRing.map(({ sign, i, path, midGlyph }) => (
          <g key={sign} onClick={() => setSelectedSign(sign)} style={{ cursor: 'pointer' }}>
            <path d={path} fill={signColor(i)} stroke="var(--bg-chart)" strokeWidth="1.5" />
            <text x={midGlyph.x} y={midGlyph.y}
              textAnchor="middle" dominantBaseline="central" fontSize="20"
              fill="#fff" style={{ fontWeight: 700 }}>
              {SIGN_GLYPH[sign as SignId]}
            </text>
          </g>
        ))}

        {/* House ring — natural-house numbers (Aries = 1st); click a number
            to learn what that house represents */}
        {houseRing.map(({ house, path, numPt }) => (
          <g key={house} onClick={() => setSelectedHouse(house)} style={{ cursor: 'pointer' }}>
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

        {/* Earth — fixed at the center, the literal point of view this wheel is drawn from.
            Drawn before the aspect lines so they cross directly over it. */}
        <circle cx={CX} cy={CY} r={61} fill="#0a1830" opacity={0.35} />
        <image href="/assets/earth/earth.png" x={CX - 58} y={CY - 58} width={116} height={116}
          clipPath="url(#nzw-earth-clip)" preserveAspectRatio="xMidYMid slice" />

        {/* Aspect lines — full planet-to-planet chords, drawn on top of Earth so
            it's unambiguous which bodies a given line connects. Recomputed live
            as the animation advances. A dark underline widens the line against
            both the bright Earth and the dark sky so it stays legible either way. */}
        {aspects.map((asp, i) => {
          const pa = placedMap[asp.a];
          const pb = placedMap[asp.b];
          if (!pa || !pb) return null;
          const ptA = polarToXY(pa.r, pa.angle);
          const ptB = polarToXY(pb.r, pb.angle);
          return (
            <g key={i}>
              <title>{asp.a} {asp.kind} {asp.b}</title>
              <line x1={ptA.x} y1={ptA.y} x2={ptB.x} y2={ptB.y}
                stroke="#0a1018" strokeWidth="2.6" strokeOpacity="0.45" />
              <line x1={ptA.x} y1={ptA.y} x2={ptB.x} y2={ptB.y}
                stroke={ASPECT_COLOR[asp.kind]} strokeWidth="1.4" strokeOpacity="0.9" />
            </g>
          );
        })}

        {/* Planets — real photos, positioned by real ecliptic longitude, each
            labeled with its astrology symbol so it's identifiable at a glance.
            Click a planet to learn what it represents. */}
        {placed.map(({ id, angle, r }) => {
          const body = liveBodies[id as BodyId];
          const image = PLANET_IMAGE[id as BodyId];
          if (!body || !image) return null;
          const pt = polarToXY(r, angle);
          const badgeR = 13;
          const imgR = badgeR * (PLANET_SCALE[id as BodyId] ?? 1);
          const clipId = `nzw-planet-clip-${id}`;
          return (
            <g key={id} onClick={() => setSelectedPlanet(id as BodyId)} style={{ cursor: 'pointer' }}>
              <title>{id} — {body.longitude.toFixed(1)}°{body.isRetrograde ? ' ℞' : ''}</title>
              <defs>
                <clipPath id={clipId}><circle cx={pt.x} cy={pt.y} r={badgeR} /></clipPath>
              </defs>
              <circle cx={pt.x} cy={pt.y} r={badgeR + 2} fill="#0a1018" opacity={0.45} />
              <image href={image} x={pt.x - imgR} y={pt.y - imgR} width={imgR * 2} height={imgR * 2}
                clipPath={`url(#${clipId})`} preserveAspectRatio="xMidYMid slice" />
              <text x={pt.x} y={pt.y}
                textAnchor="middle" dominantBaseline="central" fontSize="10"
                fill="#1a1a1a" stroke="#fff" strokeWidth="2.2" paintOrder="stroke"
                style={{ fontWeight: 700 }}>
                {PLANET_GLYPH[id as BodyId]}
              </text>
              {body.isRetrograde && (
                <text x={pt.x + badgeR + 2} y={pt.y - badgeR} fontSize="8" fill="#ffb199" style={{ fontWeight: 700 }}>℞</text>
              )}
            </g>
          );
        })}

        <circle cx={CX} cy={CY} r={R_OUTER} fill="none" stroke="var(--line-chart)" strokeWidth="1.5" />
      </svg>
    </div>
  );
}
