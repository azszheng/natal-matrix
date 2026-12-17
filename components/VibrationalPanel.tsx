'use client';

import { useMemo } from 'react';
import type { NatalChart, BodyId } from '@/lib/astro/types';
import type { InterpretSection, InterpretMode } from '@/lib/ai/prompts';
import { computeVibrationalProfile, HARMONIC_CONJUNCTION_ORB, type VibrationalHarmonic } from '@/lib/astro/vibrational';
import { buildVibrationalHarmonicSection, buildVibrationalProfileSection } from '@/lib/ai/vibrationalPrompts';
import { PLANET_GLYPH } from '@/components/charts/glyphs';
import Disclosure from '@/components/ui/Disclosure';
import InterpretButton from '@/components/interpret/InterpretButton';

const BODY_NAME: Partial<Record<BodyId, string>> = {
  sun: 'Sun', moon: 'Moon', mercury: 'Mercury', venus: 'Venus', mars: 'Mars',
  jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune',
  pluto: 'Pluto', trueNode: 'N.Node', chiron: 'Chiron', asc: 'ASC', mc: 'MC',
};

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:  return `${n}st`;
    case 2:  return `${n}nd`;
    case 3:  return `${n}rd`;
    default: return `${n}th`;
  }
}

// ── Harmonic row ──────────────────────────────────────────────────────────────
// Strength is a figure and a single-ink bar, never a colour code.

function HarmonicRow({
  harmonic, chart, mode, onInterpret,
}: {
  harmonic: VibrationalHarmonic;
  chart: NatalChart;
  mode: InterpretMode;
  onInterpret: (s: InterpretSection) => void;
}) {
  const hasHits = harmonic.conjunctions.length > 0;
  const section = () => buildVibrationalHarmonicSection(harmonic, chart, mode);

  return (
    <li style={{ padding: '16px 0', borderTop: '1px solid var(--line)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 24, alignItems: 'baseline' }}>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: hasHits ? 500 : 400, fontSize: 20, lineHeight: 1.25, color: hasHits ? 'var(--fg)' : 'var(--fg-muted)' }}>
            {harmonic.label}
          </h3>
          <p className="nm-gloss" style={{ margin: '4px 0 0', maxWidth: 620 }}>{harmonic.theme}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
          {hasHits && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}
              aria-label={`Strength ${harmonic.strength} percent`}>
              <span aria-hidden="true" style={{ position: 'relative', width: 72, height: 1, background: 'var(--line)', display: 'inline-block' }}>
                <span style={{ position: 'absolute', left: 0, top: -1, height: 3, width: `${Math.max(4, harmonic.strength)}%`, background: 'var(--gold)' }} />
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--fg-glyph)', minWidth: '4ch', textAlign: 'right' }}>
                {harmonic.strength}%
              </span>
            </span>
          )}
          <InterpretButton section={section()} onInterpret={onInterpret} />
        </div>
      </div>

      {hasHits ? (
        <ul style={{ margin: '10px 0 0', padding: 0, listStyle: 'none' }}>
          {/* Keep in sync with the top-5 cap the AI prompt uses (lib/ai/vibrationalPrompts.ts) so the interpretation never omits something shown here. */}
          {harmonic.conjunctions.slice(0, 5).map((c, i) => (
            <li key={i} style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, padding: '4px 0', fontFamily: 'var(--font-display)', fontSize: 17, color: 'var(--fg)' }}>
              <span>
                <span style={{ color: 'var(--fg-glyph)' }}>{PLANET_GLYPH[c.bodyA] ?? ''}</span> {BODY_NAME[c.bodyA] ?? c.bodyA}
                <em style={{ color: 'var(--fg-dim)' }}> conjunct </em>
                <span style={{ color: 'var(--fg-glyph)' }}>{PLANET_GLYPH[c.bodyB] ?? ''}</span> {BODY_NAME[c.bodyB] ?? c.bodyB}
              </span>
              <span className="nm-gloss" style={{ whiteSpace: 'nowrap' }}>
                orb <span style={{ fontFamily: 'var(--font-mono)', fontStyle: 'normal', fontSize: 13 }}>{c.orb.toFixed(2)}°</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="nm-gloss" style={{ margin: '6px 0 0' }}>
          No conjunction within <span style={{ fontFamily: 'var(--font-mono)', fontStyle: 'normal', fontSize: 13 }}>{HARMONIC_CONJUNCTION_ORB}°</span>, so this harmonic is not strongly activated in this chart.
        </p>
      )}
    </li>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────

type Props = {
  chart: NatalChart;
  mode: InterpretMode;
  onInterpret: (section: InterpretSection) => void;
};

export default function VibrationalPanel({ chart, mode, onInterpret }: Props) {
  const profile = useMemo(() => computeVibrationalProfile(chart), [chart]);
  const dominant = [...profile].sort((a, b) => b.strength - a.strength)[0];
  const profileSection = () => buildVibrationalProfileSection(profile, chart, mode);

  return (
    <section>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap', padding: '0 0 12px' }}>
        <p className="nm-gloss" style={{ margin: 0 }}>
          Reckoned from the same ephemeris positions as the Western chart, with a flat{' '}
          <span style={{ fontFamily: 'var(--font-mono)', fontStyle: 'normal', fontSize: 13 }}>{HARMONIC_CONJUNCTION_ORB}°</span> orb in every harmonic.
          {dominant && dominant.strength > 0 && <> Strongest: the {ordinal(dominant.number)} harmonic.</>}
        </p>
        <InterpretButton section={profileSection()} onInterpret={onInterpret} />
      </div>

      <div style={{ borderTop: '1px solid var(--line)', padding: '12px 0' }}>
        <Disclosure label="How the harmonics are computed">
          <p style={{ margin: '0 0 10px' }}>
            Harmonic astrology was pioneered by John Addey and later developed into &ldquo;Vibrational Astrology&rdquo; by David Cochrane. The technique is simple to state and exact to compute: take every planet&apos;s ecliptic longitude, multiply it by a whole number N (the &ldquo;harmonic&rdquo;), and reduce the result modulo 360°. Any aspect of order N in your natal chart — a trine in the 3rd harmonic, a quintile in the 5th — collapses into an exact <strong>conjunction</strong> in that harmonic chart. A tight conjunction there means two planets share a genuine, precise Nth-harmonic relationship in your birth data.
          </p>
          <p style={{ margin: 0 }}>
            A tighter orb represents a stronger &ldquo;current.&rdquo; There&apos;s no single universally published orb standard for harmonic conjunctions — practitioners vary this by preference — so this reading uses a conservative, flat {HARMONIC_CONJUNCTION_ORB}° orb across every harmonic below rather than presenting one convention as an absolute rule.
          </p>
        </Disclosure>
      </div>

      <ul style={{ margin: 0, padding: 0, listStyle: 'none', borderBottom: '1px solid var(--line)' }}>
        {profile.map(h => (
          <HarmonicRow key={h.number} harmonic={h} chart={chart} mode={mode} onInterpret={onInterpret} />
        ))}
      </ul>
    </section>
  );
}
