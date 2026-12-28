import { useMemo } from 'react';
import type { NatalChart, BodyId } from '@/lib/astro/types';
import { PLANET_GLYPH } from '@/components/charts/glyphs';
import { toDMS, signLabel } from './tableUtils';
import InterpretButton from '@/components/interpret/InterpretButton';
import { buildVedicBodySection, type InterpretSection } from '@/lib/ai/prompts';
import { analyzeVedicChart } from '@/lib/ai/vedicAnalysis';
import Tooltip from '@/components/ui/Tooltip';
import { SIGNS } from '@/lib/astro/types';
import { dayDrift, isTimeUnknown } from '@/lib/astro/timeUnknown';

const VEDIC_ROWS: BodyId[] = [
  'sun', 'moon', 'mercury', 'venus', 'mars',
  'jupiter', 'saturn', 'trueNode', 'southNode',
];

const BODY_NAME: Record<string, string> = {
  sun: 'Sun', moon: 'Moon', mercury: 'Mercury', venus: 'Venus', mars: 'Mars',
  jupiter: 'Jupiter', saturn: 'Saturn', trueNode: 'Rahu', southNode: 'Ketu',
};

const LORD_GLYPH: Record<string, string> = {
  sun: '☉', moon: '☽', mercury: '☿', venus: '♀', mars: '♂',
  jupiter: '♃', saturn: '♄', trueNode: '☊', southNode: '☋',
};

export default function VedicRashiTable({ chart, onInterpret: interpret }: { chart: NatalChart; onInterpret?: (s: InterpretSection) => void }) {
  const { bodies } = chart.vedic;
  // Without a birth time: signs only. Vedic readings rest on the lagna and houses.
  const noTime = isTimeUnknown(chart);
  const onInterpret = noTime ? undefined : interpret;
  // Computed once per chart instead of once per row -- analyzeVedicChart
  // reruns house-lord loops, planet-strength scoring, and yoga detection.
  // Only needed when interpret buttons are actually rendered (PrintReport
  // renders this table without onInterpret and never needs it at all).
  const analysis = useMemo(() => (onInterpret ? analyzeVedicChart(chart) : undefined), [chart, onInterpret]);

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--line)', color: 'var(--fg-muted)', fontFamily: 'var(--font-mono)', textAlign: 'left' }}>
            <th style={th}><Tooltip text="The Vedic grahas (planets). Rahu (North Node) and Ketu (South Node) are shadow bodies — the points where the Moon's orbit crosses the ecliptic. They are not physical planets but carry immense karmic weight. Rahu represents worldly desire and the path forward; Ketu represents past-life mastery, spiritual gifts, and renunciation.">Planet</Tooltip></th>
            <th style={th}><Tooltip text="The Vedic zodiac sign (rashi). Because the sidereal zodiac is tied to fixed stars rather than seasons, it runs about 23° behind the tropical (Western) zodiac. This means most people will have one or more planets in a different sign than their Western chart shows.">Rashi</Tooltip></th>
            <th style={{ ...th, fontFamily: 'var(--font-mono)' }}><Tooltip text="The exact position within the rashi in degrees° minutes' seconds″. Each rashi spans 30°.">Degree</Tooltip></th>
            <th style={th}><Tooltip text="One of 27 lunar mansions — arguably the most important layer of Vedic astrology. The entire 360° zodiac is divided into 27 nakshatras of 13°20' each. Every nakshatra has a ruling deity, a ruling planet, a symbol, and a distinct quality. The Moon's nakshatra at birth determines which Dasha period you start life in. Nakshatras are also central to Vedic compatibility analysis.">Nakshatra</Tooltip></th>
            <th style={{ ...th, textAlign: 'center' }}><Tooltip align="center" text="Each nakshatra is divided into 4 padas (quarters) of 3°20' each. The padas cycle through the 12 signs in order — pada 1 has Aries energy, pada 2 has Taurus energy, etc. The pada adds a sign-based sub-quality to the nakshatra. Padas also form the basis of the Navamsha divisional chart, which is crucial for marriage and the soul's dharma.">Pada</Tooltip></th>
            <th style={th}><Tooltip text="The ruling planet of this nakshatra. The nakshatra lord governs the Vimshottari Dasha period associated with this nakshatra — so if your Moon is in Rohini (nakshatra lord: Moon), your life begins in a Moon Mahadasha. The lord's strength in your chart affects that entire Dasha period.">Lord</Tooltip></th>
            {!noTime && <th style={{ ...th, textAlign: 'center' }}><Tooltip align="right" text="Whole Sign house (bhava). In Vedic astrology, each house corresponds to one complete sign. The sign of your Ascendant is the 1st house, the next sign is always the 2nd house, and so on — regardless of the degree. This makes house placements clean and sign-based, unlike Western Placidus houses which vary in size.">House</Tooltip></th>}
            {onInterpret && <th style={{ ...th, width: 72, textAlign: 'center' }}><Tooltip align="right" text="Click the circle on any row to generate an AI interpretation for that Vedic placement.">Read</Tooltip></th>}
          </tr>
        </thead>
        <tbody>
          {VEDIC_ROWS.map(id => {
            const body = bodies[id];
            if (!body) return null;

            const glyph   = PLANET_GLYPH[id] ?? '';
            const name    = BODY_NAME[id] ?? id;
            const isRetro = body.isRetrograde;
            const lordGlyph = LORD_GLYPH[body.nakshatraLord] ?? '';
            const lordName  = BODY_NAME[body.nakshatraLord] ?? body.nakshatraLord;
            const nakName   = body.nakshatra.charAt(0).toUpperCase() + body.nakshatra.slice(1).replace(/([A-Z])/g, ' $1').trim();

            if (noTime && id === 'moon') {
              return (
                <tr key={id} style={{ borderBottom: '1px solid var(--line)', color: 'var(--fg)' }}>
                  <td style={{ ...td, color: 'var(--fg-glyph)', whiteSpace: 'nowrap' }}>{glyph} {name}</td>
                  <td colSpan={5} style={{ ...td, color: 'var(--fg-dim)' }}>The Moon moves a whole nakshatra a day, so its place needs the birth time</td>
                </tr>
              );
            }
            // Without a time, give only what stays the same across the day.
            const drift = dayDrift(chart, chart.western.bodies[id]);
            const ends = [body.longitudeSidereal - drift, body.longitudeSidereal + drift].map(l => ((l % 360) + 360) % 360);
            const same = (span: number) => Math.floor(ends[0] / span) === Math.floor(ends[1] / span);
            const signs = [...new Set(ends.map(l => SIGNS[Math.floor(l / 30)]))];
            const nakKnown = same(360 / 27), padaKnown = same(360 / 108);
            return (
              <tr key={id} style={{ borderBottom: '1px solid var(--line)', color: 'var(--fg)' }}>
                <td style={{ ...td, color: isRetro ? 'var(--retro)' : 'var(--fg-glyph)', whiteSpace: 'nowrap' }}>
                  {isRetro ? '℞ ' : ''}{glyph} {name}
                </td>
                <td style={td}>{signs.map(signLabel).join(' or ')}</td>
                <td style={{ ...td, fontFamily: 'var(--font-mono)', color: 'var(--fg-muted)' }}>
                  {signs.length > 1 ? 'needs time' : <>{toDMS(body.signDegree)}{isRetro ? ' R' : ''}</>}
                </td>
                <td style={{ ...td, color: 'var(--fg-muted)' }}>{nakKnown ? nakName : 'needs time'}</td>
                <td style={{ ...td, textAlign: 'center', fontFamily: 'var(--font-mono)', color: 'var(--fg-dim)' }}>
                  {padaKnown ? body.nakshatraPada : '–'}
                </td>
                <td style={{ ...td, color: 'var(--fg-glyph)', whiteSpace: 'nowrap' }}>
                  {nakKnown ? <>{lordGlyph} {lordName}</> : '–'}
                </td>
                {!noTime && (
                <td style={{ ...td, textAlign: 'center', fontFamily: 'var(--font-mono)', color: 'var(--fg-dim)' }}>
                  {body.house}
                </td>
                )}
                {onInterpret && (
                  <td style={{ ...td, textAlign: 'center' }}>
                    <InterpretButton section={buildVedicBodySection(id, chart, analysis)} onInterpret={onInterpret} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const th: React.CSSProperties = { padding: '9px 12px', fontWeight: 500, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em' };
const td: React.CSSProperties = { padding: '9px 12px', verticalAlign: 'middle' };
