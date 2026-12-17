'use client';

import { useEffect, useState, useRef } from 'react';
import type { NatalChart } from '@/lib/astro/types';
import type { BirthAtmosphere } from '@/lib/astro/atmosphere';
import { illuminationFromPhaseAngle } from '@/lib/astro/moonPhase';
import { PLANET_GLYPH } from './glyphs';
import MoonPhaseIcon from '@/components/moon/MoonPhaseIcon';

// ── Static data ───────────────────────────────────────────────────────────────

function seeded(n: number): number {
  const x = Math.sin(n * 99991.137) * 43758.5453;
  return x - Math.floor(x);
}

const BG_STARS = Array.from({ length: 90 }, (_, i) => ({
  lon: seeded(i + 1) * 360,
  h:   0.12 + seeded(i + 50) * 0.86,
  r:   0.5  + seeded(i + 120) * 1.4,
  tw:  1.6  + seeded(i + 200) * 3.2,
  ph:  seeded(i + 300) * 6.28,
}));

// Real zodiac asterisms with proper branching edge connections (UPDATE 3)
// dl = longitude offset (°), dh = vertical offset (up = +), r = magnitude radius
const ZODIAC_DATA: { sign: string; lon: number; stars: { dl: number; dh: number; r: number }[]; edges: [number, number][] }[] = [
  { sign: 'aries', lon: 15,
    stars: [{ dl: 4, dh: 0.1, r: 2.2 }, { dl: 0, dh: -0.1, r: 1.6 }, { dl: -1.6, dh: -0.35, r: 1.2 }, { dl: 6, dh: 0.95, r: 1.2 }],
    edges: [[0,1],[1,2],[0,3]] },
  { sign: 'taurus', lon: 45,
    stars: [{ dl: 2, dh: 0, r: 2.4 }, { dl: 1, dh: 0.6, r: 1.4 }, { dl: -5, dh: 1.25, r: 2.0 }, { dl: 0, dh: -0.55, r: 1.3 }, { dl: -5, dh: -0.75, r: 1.6 }, { dl: 7, dh: 1.05, r: 1.0 }],
    edges: [[0,1],[1,2],[0,3],[3,4]] },
  { sign: 'gemini', lon: 75,
    stars: [{ dl: 4, dh: 1.05, r: 2.2 }, { dl: 1.5, dh: 1.25, r: 2.0 }, { dl: 2.5, dh: 0, r: 1.2 }, { dl: 0, dh: 0.2, r: 1.2 }, { dl: 1, dh: -1.05, r: 1.8 }, { dl: -3, dh: -0.7, r: 1.3 }],
    edges: [[1,0],[0,2],[2,4],[1,3],[3,5]] },
  { sign: 'cancer', lon: 105,
    stars: [{ dl: 0, dh: 0.1, r: 1.4 }, { dl: -3, dh: 0.85, r: 1.2 }, { dl: 3, dh: 0.75, r: 1.2 }, { dl: 1, dh: -0.95, r: 1.2 }],
    edges: [[0,1],[0,2],[0,3]] },
  { sign: 'leo', lon: 135,
    stars: [{ dl: -4, dh: -0.2, r: 2.3 }, { dl: -4, dh: 0.45, r: 1.3 }, { dl: -3.5, dh: 0.95, r: 1.9 }, { dl: -5, dh: 1.15, r: 1.3 }, { dl: -6.5, dh: 0.8, r: 1.2 }, { dl: 6, dh: 0.2, r: 2.0 }, { dl: 3, dh: 0.85, r: 1.5 }],
    edges: [[0,1],[1,2],[2,3],[3,4],[0,6],[6,5],[5,0]] },
  { sign: 'virgo', lon: 165,
    stars: [{ dl: 0, dh: -1.05, r: 2.3 }, { dl: -1, dh: -0.1, r: 1.5 }, { dl: 4, dh: 0.6, r: 1.6 }, { dl: -5, dh: 0.3, r: 1.2 }, { dl: 6.5, dh: 0.05, r: 1.2 }],
    edges: [[0,1],[1,2],[1,3],[2,4]] },
  { sign: 'libra', lon: 195,
    stars: [{ dl: -4, dh: -0.4, r: 1.9 }, { dl: 3, dh: 0.65, r: 2.0 }, { dl: 5, dh: -0.2, r: 1.3 }, { dl: -2, dh: -0.95, r: 1.2 }],
    edges: [[0,1],[1,2],[2,3],[3,0]] },
  { sign: 'scorpio', lon: 225,
    stars: [{ dl: -7.5, dh: 0.95, r: 1.5 }, { dl: -7.5, dh: 0.35, r: 1.6 }, { dl: -7.5, dh: -0.2, r: 1.3 }, { dl: -3.5, dh: 0, r: 2.4 }, { dl: -2, dh: -0.45, r: 1.3 }, { dl: 0, dh: -0.75, r: 1.4 }, { dl: 2.5, dh: -0.9, r: 1.3 }, { dl: 4.5, dh: -0.75, r: 1.4 }, { dl: 6.5, dh: -0.35, r: 2.0 }, { dl: 7, dh: -0.1, r: 1.5 }],
    edges: [[0,1],[1,2],[1,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9]] },
  { sign: 'sagittarius', lon: 255,
    stars: [{ dl: -5.5, dh: -0.2, r: 1.5 }, { dl: -1, dh: 0.85, r: 1.7 }, { dl: -3, dh: 0.1, r: 1.5 }, { dl: -3, dh: -0.7, r: 1.6 }, { dl: 2, dh: -0.6, r: 1.6 }, { dl: 4, dh: 0.5, r: 1.8 }, { dl: 4, dh: -0.3, r: 1.3 }],
    edges: [[2,1],[1,5],[5,6],[6,4],[4,3],[3,2],[0,2],[0,3]] },
  { sign: 'capricorn', lon: 285,
    stars: [{ dl: -5, dh: 0.55, r: 1.7 }, { dl: 5, dh: 0.35, r: 1.7 }, { dl: 0, dh: -0.95, r: 1.3 }],
    edges: [[0,1],[1,2],[2,0]] },
  { sign: 'aquarius', lon: 315,
    stars: [{ dl: -5, dh: 0.45, r: 1.8 }, { dl: -1, dh: 0.75, r: 1.7 }, { dl: 2, dh: 0.5, r: 1.3 }, { dl: 2.5, dh: 0.95, r: 1.1 }, { dl: 3.5, dh: 0.4, r: 1.1 }, { dl: 4.5, dh: -0.4, r: 1.2 }, { dl: 5.5, dh: -0.95, r: 1.4 }],
    edges: [[0,1],[1,2],[2,3],[2,4],[4,5],[5,6]] },
  { sign: 'pisces', lon: 345,
    stars: [{ dl: -7, dh: 0.85, r: 1.2 }, { dl: -4, dh: 0.5, r: 1.2 }, { dl: -1, dh: 0.2, r: 1.3 }, { dl: 2, dh: -0.2, r: 1.7 }, { dl: 4, dh: 0.3, r: 1.2 }, { dl: 6.5, dh: 0.9, r: 1.3 }],
    edges: [[0,1],[1,2],[2,3],[3,4],[4,5]] },
];



const BODY_LABEL: Record<string, string> = {
  sun: 'Sun', moon: 'Moon', mercury: 'Mercury', venus: 'Venus',
  mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus',
  neptune: 'Neptune', pluto: 'Pluto', trueNode: 'North Node', southNode: 'South Node',
  chiron: 'Chiron', blackMoonLilith: 'Lilith', partOfFortune: 'Fortune',
};

const SKY_VISIBLE = [
  'sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn',
  'uranus', 'neptune', 'pluto', 'trueNode', 'southNode',
  'chiron', 'blackMoonLilith', 'partOfFortune',
] as const;

// Calculated points read quieter than the bodies themselves
const POINTS = new Set(['trueNode', 'southNode', 'blackMoonLilith', 'partOfFortune']);

// PLANET_GLYPH already has U+FE0E appended at source
const G = PLANET_GLYPH as Record<string, string>;

const SIGN_TITLE: Record<string, string> = {
  aries: 'Aries', taurus: 'Taurus', gemini: 'Gemini', cancer: 'Cancer', leo: 'Leo', virgo: 'Virgo',
  libra: 'Libra', scorpio: 'Scorpio', sagittarius: 'Sagittarius', capricorn: 'Capricorn', aquarius: 'Aquarius', pisces: 'Pisces',
};

type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// Hours the sky turns back through when a chart first opens, settling on
// the birth moment: the frieze's one authored motion.
const SETTLE_MINUTES = 180;
const SETTLE_MS = 1800;

// ── Main component ────────────────────────────────────────────────────────────

type Props = {
  chart: NatalChart;
  atmo: BirthAtmosphere;
  width?: number;
  height?: number;
  speed?: number;
  theme: 'night' | 'day';
};

export default function SkyBand({ chart, atmo, width = 1600, height = 380, speed = 4, theme }: Props) {
  const W = width, H = height;
  const narrow = W < 720;
  const mid = H * 0.56;
  const amp = H * 0.30;

  const [reduceMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [mins, setMins] = useState(reduceMotion ? 0 : SETTLE_MINUTES);
  const [playing, setPlaying] = useState(false);
  const rafRef = useRef<number>(0);
  const lastRef = useRef<number>(0);

  // Settle: the sky turns back from a few hours later to the birth moment
  useEffect(() => {
    if (reduceMotion) return;
    let raf = 0;
    const t0 = performance.now();
    function step(ts: number) {
      const t = Math.min(1, (ts - t0) / SETTLE_MS);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setMins(SETTLE_MINUTES * (1 - eased));
      if (t < 1) raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [chart.input.utc, reduceMotion]);

  useEffect(() => {
    if (!playing) { lastRef.current = 0; return; }
    function tick(ts: number) {
      if (!lastRef.current) lastRef.current = ts;
      const dt = (ts - lastRef.current) / 1000;
      lastRef.current = ts;
      setMins(m => { const n = m + dt * speed; return n > 1440 ? 0 : n; });
      rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, speed]);

  const ascNow = (chart.western.houses.asc + mins * 0.25 + 360) % 360;
  const ang = (lon: number) => ((lon - ascNow) % 360 + 360) % 360;
  const pos = (lon: number, hp = 1) => {
    const a = ang(lon);
    return { x: (a / 360) * W, y: mid - Math.sin(a * Math.PI / 180) * amp * hp, a };
  };
  const edgeFade = (x: number) => Math.max(0, Math.min(1, Math.min(x, W - x) / (W * 0.045)));

  // Clock
  const [bh, bm] = chart.input.time.split(':').map(Number);
  const birthMin = bh * 60 + bm;
  const totalMin = ((birthMin + mins) % 1440 + 1440) % 1440;
  const hh = Math.floor(totalMin / 60), mm = Math.floor(totalMin % 60);
  const clock = `${String(hh).padStart(2, '0')}:${mm.toString().padStart(2, '0')}`;
  const atBirth = mins < 1;

  const isDay = theme === 'day';
  const ink = '#f1e6cc';
  const gilt = '#e2cd96';

  // Static ecliptic ribbon
  const wavePts = Array.from({ length: 81 }, (_, i) => {
    const x = (i / 80) * W;
    const a = (i / 80) * 360;
    return `${x.toFixed(0)},${(mid - Math.sin(a * Math.PI / 180) * amp).toFixed(1)}`;
  });
  const wave = 'M ' + wavePts.join(' L ');

  // Background stars (night only), small gilt points
  const stars = isDay ? [] : BG_STARS.map((s, i) => {
    const x = (ang(s.lon) / 360) * W;
    const y = H * 0.08 + (1 - s.h) * (mid - H * 0.08);
    return <circle key={i} cx={x} cy={y} r={s.r * 0.7} fill={gilt} opacity={0.5 * edgeFade(x)} />;
  });

  // Label plane: constellation names are placed first as obstacles, then
  // every body label finds the nearest free slot above or below its point.
  const taken: Box[] = [];
  const consts = ZODIAC_DATA.map(c => {
    const cp = pos(c.lon, 1);
    const fade = edgeFade(cp.x);
    if (fade <= 0.02 || cp.x < (narrow ? 70 : 140)) return null;
    const CSCALE = 0.32;
    const pts = c.stars.map(st => {
      const p = pos((c.lon + st.dl * CSCALE + 360) % 360, 1);
      return { x: p.x, y: p.y - st.dh * amp * 0.4 * CSCALE, r: st.r * 0.55 };
    });
    const segs = c.edges.map(([a, b]) =>
      `M${pts[a].x.toFixed(1)} ${pts[a].y.toFixed(1)}L${pts[b].x.toFixed(1)} ${pts[b].y.toFixed(1)}`
    ).join('');
    const name = SIGN_TITLE[c.sign];
    const ly = cp.y + 26;
    if (!narrow) taken.push({ x: cp.x - name.length * 3.6, y: ly - 11, w: name.length * 7.2, h: 14 });
    return (
      <g key={c.sign} opacity={fade}>
        <path d={segs} fill="none" stroke={gilt} strokeWidth={0.8} strokeLinecap="round" opacity={0.45} />
        {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} fill={gilt} opacity={0.75} />)}
        {!narrow && (
          <text x={cp.x} y={ly} fontSize={13} fill={gilt} textAnchor="middle" opacity={0.6}
            style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic' }}>{name}</text>
        )}
      </g>
    );
  });

  taken.push({ x: 0, y: mid - 24, w: narrow ? 70 : 80, h: 20 }, { x: 0, y: mid + 6, w: narrow ? 120 : 130, h: 20 });

  const bodyList = SKY_VISIBLE
    .map(id => {
      const body = chart.western.bodies[id as keyof typeof chart.western.bodies];
      if (!body) return null;
      const p = pos((body as { longitude: number }).longitude, 1);
      return { id: id as string, p };
    })
    .filter(Boolean) as { id: string; p: { x: number; y: number; a: number } }[];

  // Points reserve their marks first so labels never sit on another body
  bodyList.forEach(({ p }) => taken.push({ x: p.x - 6, y: p.y - 6, w: 12, h: 12 }));

  const bodies = bodyList
    .sort((a, b) => (POINTS.has(a.id) ? 1 : 0) - (POINTS.has(b.id) ? 1 : 0))
    .map(({ id, p }) => {
      const below = p.a > 180;
      const fade = edgeFade(p.x) * (below ? 0.6 : 1);
      const isPoint = POINTS.has(id);
      const name = narrow ? '' : (BODY_LABEL[id] ?? id);
      const glyph = G[id] ?? id;
      const w = 18 + name.length * 7.4;
      const h = 18;
      const offsets = [-26, 26, -44, 44, -62, 62, -80, 80, -98, 98, -116, 116];
      // On phones the trough is dense: also try sideways shifts, and keep a
      // small gap so glyphs never touch a neighbour or another body's dot.
      const shifts = narrow ? [0, -20, 20, -38, 38] : [0];
      const gap = narrow ? 3 : 0;
      const pad = (t: Box): Box => ({ x: t.x - gap, y: t.y - gap, w: t.w + gap * 2, h: t.h + gap * 2 });
      let box: Box = { x: p.x - w / 2, y: p.y - 26 - h / 2, w, h };
      search: for (const dy of offsets) {
        for (const dx of shifts) {
          const cand = { x: Math.min(Math.max(p.x - w / 2 + dx, 2), W - w - 2), y: p.y + dy - h / 2, w, h };
          if (cand.y < 4 || cand.y + h > H - 4) continue;
          if (!taken.some(t => overlaps(pad(t), cand))) { box = cand; break search; }
        }
      }
      taken.push(box);
      const cy = box.y + h / 2;
      const moved = Math.abs(cy - p.y) > 14;
      const isMoon = id === 'moon';
      const { illuminatedFraction, isWaxing } = illuminationFromPhaseAngle(atmo.moonPhase);
      return (
        <g key={id} opacity={fade}>
          <title>{`${BODY_LABEL[id] ?? id}${below ? ', below the horizon' : ''}`}</title>
          {moved && <line x1={p.x} y1={p.y + (cy < p.y ? -7 : 7)} x2={Math.min(Math.max(p.x, box.x + 6), box.x + box.w - 6)} y2={cy + (cy < p.y ? h / 2 - 2 : -h / 2 + 2)} stroke={ink} strokeOpacity={0.35} strokeWidth={1} />}
          {isMoon ? (
            <g transform={`translate(${p.x - 8},${p.y - 8})`}>
              <MoonPhaseIcon illuminatedFraction={illuminatedFraction} isWaxing={isWaxing} size={16} />
            </g>
          ) : isPoint ? (
            <circle cx={p.x} cy={p.y} r={3} fill="none" stroke={gilt} strokeWidth={1.1} />
          ) : (
            <circle cx={p.x} cy={p.y} r={4} fill={ink} />
          )}
          <text x={box.x + 2} y={cy + 6} fontSize={isPoint ? 15 : 18} fill={isPoint ? gilt : ink}
            style={{ fontFamily: 'var(--font-display)' }}>
            {glyph}
            {name && <tspan dx={5} fontSize={isPoint ? 12.5 : 14} fill={isPoint ? gilt : '#d8ccb0'}>{name}</tspan>}
          </text>
        </g>
      );
    });

  const capColor = '#c9bfa6';
  const btn: React.CSSProperties = {
    fontFamily: 'var(--font-display)', fontSize: 15, cursor: 'pointer', padding: '3px 12px',
    color: ink, background: 'rgba(18,14,10,0.55)', border: '1px solid rgba(201,161,74,0.6)',
  };

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" style={{ display: 'block' }}
        role="img" aria-label={`The sky at birth, ${atBirth ? 'at the birth moment' : clock}: planets above and below the horizon`}>
        <defs>
          <linearGradient id="pano-sky" x1="0" y1="0" x2="0" y2="1">
            {isDay
              ? <><stop offset="0%" stopColor="#2c4a7a" /><stop offset="100%" stopColor="#5d7fae" /></>
              : <><stop offset="0%" stopColor="#0d1526" /><stop offset="100%" stopColor="#1d3256" /></>}
          </linearGradient>
        </defs>

        <rect x="0" y="0" width={W} height={mid} fill="url(#pano-sky)" />
        <rect x="0" y={mid} width={W} height={H - mid} fill="#120e0a" />
        {stars}
        <path d={wave} fill="none" stroke={gilt} strokeWidth={1} opacity={0.35} strokeDasharray="2 6" />
        <line x1="0" y1={mid} x2={W} y2={mid} stroke="#c9a14a" strokeWidth={1} />
        {consts}
        {bodies}
        {/* Horizon captions carry a halo in their ground colour, so the
            ecliptic and edge figures pass behind them, never through */}
        <text x={narrow ? 10 : 18} y={mid - 8} fontSize={13} fill={capColor} stroke={isDay ? '#5d7fae' : '#1d3256'} strokeWidth={5} paintOrder="stroke"
          style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic' }}>Horizon</text>
        <text x={narrow ? 10 : 18} y={mid + 20} fontSize={13} fill="#a8987c" stroke="#120e0a" strokeWidth={5} paintOrder="stroke"
          style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic' }}>Below the horizon</text>
      </svg>

      {/* Controls: turn the sky through the day of birth */}
      <div style={{ position: 'absolute', top: 10, right: narrow ? 8 : 16, display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: atBirth ? '#f1e6cc' : capColor }}>
          {clock}{atBirth ? <span style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', marginLeft: 6 }}>birth</span> : null}
        </span>
        <button onClick={() => setPlaying(p => !p)} style={btn} aria-pressed={playing}>
          {playing ? 'Pause' : 'Turn the sky'}
        </button>
        {!atBirth && <button onClick={() => { setPlaying(false); setMins(0); }} style={btn}>Back to birth</button>}
      </div>
    </div>
  );
}
