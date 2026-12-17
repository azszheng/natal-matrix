'use client';

import { useEffect, useRef, useState } from 'react';
import type { NatalChart, BodyId, SignId } from '@/lib/astro/types';
import { SIGNS } from '@/lib/astro/types';
import { PLANET_GLYPH, SIGN_GLYPH } from './glyphs';

// The zodiac belt drawn as an illuminated frieze: 0° Aries at the left edge,
// 360° at the right, each body set on the ecliptic with its glyph and exact
// degree on a label plane above it. Labels are stacked into rows so they
// never collide, at any width.

const FRIEZE_BODIES: BodyId[] = [
  'sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn',
  'uranus', 'neptune', 'pluto', 'trueNode',
];

const BODY_NAME: Partial<Record<BodyId, string>> = {
  sun: 'Sun', moon: 'Moon', mercury: 'Mercury', venus: 'Venus', mars: 'Mars',
  jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune',
  pluto: 'Pluto', trueNode: 'North Node',
};

const SIGN_NAME: Record<SignId, string> = {
  aries: 'Aries', taurus: 'Taurus', gemini: 'Gemini', cancer: 'Cancer',
  leo: 'Leo', virgo: 'Virgo', libra: 'Libra', scorpio: 'Scorpio',
  sagittarius: 'Sagittarius', capricorn: 'Capricorn', aquarius: 'Aquarius', pisces: 'Pisces',
};

type Placed = { id: BodyId; x: number; row: number; label: string; deg: string; sign: SignId; retro: boolean };



function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(1200);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export default function ZodiacFrieze({ bodies, ariaLabel }: {
  bodies: NatalChart['western']['bodies'];
  ariaLabel: string;
}) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const narrow = W < 720;
  // Each label is a glyph with its degree on a plane beneath it
  const labelW = narrow ? 36 : 58;
  const ROW_H = narrow ? 44 : 62;
  const pad = narrow ? 10 : 18;
  const usable = W - pad * 2;
  const xOf = (lon: number) => pad + (lon / 360) * usable;

  // Greedy row stacking on the label plane
  const items = FRIEZE_BODIES
    .filter(id => bodies[id])
    .map(id => {
      const b = bodies[id];
      const d = Math.floor(b.signDegree);
      const m = Math.floor((b.signDegree - d) * 60);
      return {
        id, x: xOf(b.longitude), sign: b.sign as SignId, retro: !!b.isRetrograde,
        label: String(PLANET_GLYPH[id] ?? id),
        deg: narrow ? `${d}°` : `${d}°${String(m).padStart(2, '0')}′`,
      };
    })
    .sort((a, b) => a.x - b.x);

  const rowEnds: number[] = [];
  const placed: Placed[] = items.map(it => {
    const left = Math.min(Math.max(it.x - labelW / 2, 0), W - labelW);
    let row = rowEnds.findIndex(end => end + 4 <= left);
    if (row === -1) { row = rowEnds.length; rowEnds.push(0); }
    rowEnds[row] = left + labelW;
    return { ...it, row };
  });
  const rows = Math.max(1, rowEnds.length);

  const top = narrow ? 12 : 22;
  const eclipticY = Math.max(top + rows * ROW_H + 22, narrow ? 150 : 236);
  const H = eclipticY + (narrow ? 44 : 62);

  return (
    <div ref={ref} style={{ width: '100%' }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} style={{ display: 'block' }}>
        <defs>
          <linearGradient id="nm-frieze-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1d3256" />
            <stop offset="72%" stopColor="#2c4a7a" />
            <stop offset="100%" stopColor="#223a62" />
          </linearGradient>
        </defs>
        {/* Lapis sky above the ecliptic, ink ground below it */}
        <rect x={0} y={0} width={W} height={eclipticY} fill="url(#nm-frieze-sky)" />
        <rect x={0} y={eclipticY} width={W} height={H - eclipticY} fill="#120e0a" />

        {/* Sign divisions along the belt */}
        {SIGNS.map((s, i) => {
          const x0 = xOf(i * 30);
          const xm = xOf(i * 30 + 15);
          return (
            <g key={s}>
              <line x1={x0} y1={eclipticY} x2={x0} y2={H} stroke="#c9a14a" strokeOpacity={0.45} strokeWidth={1} />
              <text x={xm} y={eclipticY + (narrow ? 26 : 25)} textAnchor="middle" fontSize={narrow ? 15 : 17}
                fill="#e2cd96" style={{ fontFamily: 'var(--font-display)' }}>
                {SIGN_GLYPH[s as SignId]}
              </text>
              {!narrow && (
                <text x={xm} y={eclipticY + 46} textAnchor="middle" fontSize={13} fill="#a8987c"
                  style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic' }}>
                  {SIGN_NAME[s as SignId]}
                </text>
              )}
            </g>
          );
        })}
        <line x1={xOf(360)} y1={eclipticY} x2={xOf(360)} y2={H} stroke="#c9a14a" strokeOpacity={0.45} strokeWidth={1} />

        {/* 5° ticks on the ecliptic */}
        {Array.from({ length: 72 }, (_, i) => (
          <line key={i} x1={xOf(i * 5)} y1={eclipticY} x2={xOf(i * 5)} y2={eclipticY + (i % 2 ? 4 : 7)}
            stroke="#c9a14a" strokeOpacity={0.6} strokeWidth={1} />
        ))}
        <line x1={0} y1={eclipticY} x2={W} y2={eclipticY} stroke="#c9a14a" strokeWidth={1} />

        {/* Bodies: a point on the ecliptic, a leader, a label on its row */}
        {(() => {
          const geo = placed.map(p => {
            // Rows rise from the ecliptic: row 0 sits lowest
            const rowTop = eclipticY - 22 - (p.row + 1) * ROW_H;
            const gy = rowTop + (narrow ? 22 : 30);
            const dy = gy + (narrow ? 15 : 20);
            const lx = Math.min(Math.max(p.x, labelW / 2), W - labelW / 2);
            return { p, gy, dy, lx };
          });
          // Leaders and points first; labels after, each on a halo of sky,
          // so a leader rising to a higher row passes behind lower labels.
          const halo = { stroke: '#284572', strokeWidth: 6, strokeLinejoin: 'round' as const, paintOrder: 'stroke' as const };
          return (
            <>
              {geo.map(({ p, dy, lx }) => (
                <g key={`l-${p.id}`}>
                  <line x1={p.x} y1={eclipticY - 4} x2={lx} y2={dy + 5} stroke="#e9dcc0" strokeOpacity={0.3} strokeWidth={1} />
                  <circle cx={p.x} cy={eclipticY} r={3.5} fill="#e9dcc0" />
                </g>
              ))}
              {geo.map(({ p, gy, dy, lx }) => (
                <g key={p.id}>
                  <title>{`${BODY_NAME[p.id] ?? p.id}, ${p.deg} ${SIGN_NAME[p.sign]}${p.retro ? ', retrograde' : ''}`}</title>
                  <text x={lx} y={gy} textAnchor="middle" fontSize={narrow ? 20 : 27} fill="#f1e6cc" {...halo}
                    style={{ fontFamily: 'var(--font-display)' }}>{p.label}</text>
                  <text x={lx} y={dy} textAnchor="middle" fontSize={narrow ? 11 : 13} fill="#e2cd96" {...halo}
                    style={{ fontFamily: 'var(--font-mono)' }}>{p.deg}{p.retro ? '℞' : ''}</text>
                </g>
              ))}
            </>
          );
        })()}
      </svg>
    </div>
  );
}
