'use client';

import type { BodyId, BodyPosition } from '@/lib/astro/types';
import { PLANET_DATA } from '@/lib/astro/planetData';
import { PLANET_GLYPH, SIGN_GLYPH } from './glyphs';

type Props = {
  bodyId: BodyId;
  position: BodyPosition;
  onClose: () => void;
};

export default function PlanetInfoPanel({ bodyId, position, onClose }: Props) {
  const d = PLANET_DATA[bodyId];
  if (!d) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 60 }}
      />

      {/* Panel */}
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0,
        width: 'min(55vw, 480px)',
        background: 'var(--bg-raised)',
        borderLeft: '1px solid var(--line)',
        zIndex: 70,
        display: 'flex', flexDirection: 'column',
        overflowY: 'auto',
      }}>
        {/* Header */}
        <div style={{
          padding: '20px 24px 16px',
          borderBottom: '1px solid var(--line)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
          position: 'sticky', top: 0, background: 'var(--bg-raised)', zIndex: 1,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ fontSize: 44, color: 'var(--fg-glyph)', fontFamily: 'serif', lineHeight: 1 }}>
              {PLANET_GLYPH[bodyId]}
            </span>
            <div>
              <p style={{ margin: 0, fontSize: 9, fontFamily: 'var(--font-mono)', color: 'var(--fg-dim)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                {d.tagline}
              </p>
              <h2 style={{ margin: '3px 0 0', fontSize: 24, fontWeight: 500, color: 'var(--fg)', fontFamily: 'var(--font-display)', lineHeight: 1 }}>
                {d.name}
              </h2>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--fg-dim)', fontSize: 20, padding: '2px 6px', flexShrink: 0 }}>
            ×
          </button>
        </div>

        {/* Description */}
        <div style={{ padding: '18px 24px 14px', borderBottom: '1px solid var(--line)' }}>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.8, color: 'var(--fg)', fontFamily: 'var(--font-sans)' }}>
            {d.description}
          </p>
        </div>

        {/* Right now */}
        <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--line)' }}>
          <p style={{ margin: '0 0 10px', fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--fg-dim)' }}>
            Right Now
          </p>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: 'var(--fg-muted)', fontFamily: 'var(--font-sans)' }}>
            {d.name} is currently in {SIGN_GLYPH[position.sign]} {position.sign[0].toUpperCase() + position.sign.slice(1)} at {position.signDegree.toFixed(1)}°{position.isRetrograde ? ', moving retrograde' : ''}.
          </p>
        </div>

        {/* Keywords */}
        <div style={{ padding: '14px 24px 20px' }}>
          <p style={{ margin: '0 0 10px', fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--fg-dim)' }}>
            Keywords
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {d.keywords.map(k => (
              <span key={k} style={{
                fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.06em',
                padding: '3px 10px', border: '1px solid var(--line)', color: 'var(--fg-dim)',
              }}>
                {k}
              </span>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
