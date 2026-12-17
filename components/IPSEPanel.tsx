'use client';

import { useMemo } from 'react';
import type { NatalChart } from '@/lib/astro/types';
import type { InterpretSection, InterpretMode } from '@/lib/ai/prompts';
import type { HdChart } from '@/lib/astro/humandesign-constants';
import { generateIPSEProfile } from '@/lib/ipse/generate-profile';
import type { IPSEDomainProfile } from '@/lib/ipse/types';
import { buildIPSEDomainSection } from '@/lib/ai/ipsePrompts';
import Disclosure from '@/components/ui/Disclosure';
import InterpretButton from '@/components/interpret/InterpretButton';

const CAPACITY_LABEL: Record<string, string> = {
  emphasized: 'Emphasized', moderate: 'Moderate', mixed: 'Mixed', less_emphasized: 'Less emphasized',
};

const EASE_LABEL: Record<string, string> = {
  natural: 'Flows naturally', conditional: 'Available under the right conditions', effortful: 'Works through real effort', variable: 'Varies by context',
};

// Folio vocabulary for IPSE: rubric italic heads, serif body at 17px, gloss
// at 15px, mono only for figures. No cards, chips or side-stripes.

const body: React.CSSProperties = { fontFamily: 'var(--font-display)', fontSize: 17, lineHeight: 1.65, color: 'var(--fg-muted)' };
const list: React.CSSProperties = { ...body, margin: 0, padding: '0 0 0 18px' };

function Head({ children }: { children: React.ReactNode }) {
  return <h4 className="nm-rubric" style={{ margin: '0 0 4px', fontFamily: 'var(--font-display)', fontStyle: 'italic', fontWeight: 400, fontSize: 16 }}>{children}</h4>;
}

function DomainCard({ domain, chart, mode, isMinor, onInterpret }: {
  domain: IPSEDomainProfile;
  chart: NatalChart;
  mode: InterpretMode;
  isMinor: boolean;
  onInterpret?: (section: InterpretSection) => void;
}) {
  const isEssence = mode === 'essence';
  const isAdvanced = mode === 'astrologer';
  const [lead, ...others] = domain.styles;

  return (
    <article style={{ padding: '22px 0 18px', borderTop: '1px solid var(--line)' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16 }}>
        <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 24, lineHeight: 1.2, color: 'var(--fg)' }}>
          {domain.domainLabel}
          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 400, fontSize: 13, color: 'var(--fg-dim)', marginLeft: 10 }}>{domain.shortCode}</span>
        </h3>
        {onInterpret && <InterpretButton section={buildIPSEDomainSection(domain, chart, mode, isMinor)} onInterpret={onInterpret} />}
      </div>
      <p className="nm-gloss" style={{ margin: '4px 0 14px', maxWidth: 680 }}>{domain.definition}</p>

      <p style={{ ...body, margin: '0 0 4px', color: 'var(--fg)' }}>
        {lead
          ? <>Leads with <strong style={{ fontWeight: 500 }}>{lead.label}</strong>{others.length > 0 && <span style={{ color: 'var(--fg-muted)' }}>, then {others.map(o => o.label).join(', ')}</span>}.</>
          : <em style={{ color: 'var(--fg-muted)' }}>No single style stands out yet.</em>}
      </p>
      <p style={{ ...body, margin: '0 0 4px', color: 'var(--fg)', fontWeight: 500 }}>{domain.profileStyleLabel}</p>
      <p style={{ ...body, margin: '0 0 16px', maxWidth: 720 }}>{domain.synthesis}</p>

      {!isEssence && (
        <>
          <p className="nm-gloss" style={{ margin: '0 0 16px' }}>
            Capacity {CAPACITY_LABEL[domain.capacity.level].toLowerCase()}; {EASE_LABEL[domain.expression.ease].toLowerCase()}.
          </p>

          <div className="am-grid-3" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 28, marginBottom: 16 }}>
            <div>
              <Head>Strengths</Head>
              <ul style={list}>{domain.strengths.map(s => <li key={s.text}>{s.text}</li>)}</ul>
            </div>
            <div>
              <Head>{isMinor ? 'Support cues' : 'Potential shadows'}</Head>
              <ul style={list}>{domain.shadows.map(s => <li key={s.trait}>{s.trait}</li>)}</ul>
            </div>
          </div>

          {domain.compensators.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <Head>Compensating factors</Head>
              {domain.compensators.map(c => <p key={c.narrative} style={{ ...body, margin: '0 0 6px' }}>{c.narrative}</p>)}
            </div>
          )}

          <div style={{ marginBottom: 16 }}>
            <Head>Works best when</Head>
            <ul style={list}>{domain.optimalConditions.map(c => <li key={c}>{c}</li>)}</ul>
          </div>

          {domain.crossDomainNote && (
            <p className="nm-gloss" style={{ margin: '0 0 14px', maxWidth: 720 }}>{domain.crossDomainNote}</p>
          )}
        </>
      )}

      <Disclosure label="Why? The astrological basis">
        <ul style={{ margin: '0 0 10px', padding: 0, listStyle: 'none' }}>
          {domain.basis.keyPlanets.map(p => (
            <li key={p.planet} style={{ display: 'flex', justifyContent: 'space-between', gap: 14, padding: '3px 0', borderBottom: '1px solid var(--line)' }}>
              <span>{cap(p.planet)} in {cap(p.sign)}, house <span style={{ fontFamily: 'var(--font-mono)', fontSize: 14 }}>{p.house}</span></span>
              <em style={{ color: 'var(--fg-dim)', whiteSpace: 'nowrap' }}>{p.dignity}, {p.sect.replace(/_/g, ' ')}</em>
            </li>
          ))}
        </ul>
        {domain.basis.aspects.length > 0 && (
          <div style={{ marginBottom: 10 }}>
            <Head>Aspects</Head>
            {domain.basis.aspects.map(a => <p key={a} style={{ margin: '0 0 2px' }}>{a}</p>)}
          </div>
        )}
        {domain.basis.vedic && <p style={{ margin: '0 0 6px' }}><em>Vedic:</em> {domain.basis.vedic}</p>}
        {domain.basis.vibrational && <p style={{ margin: '0 0 6px' }}><em>Vibrational:</em> {domain.basis.vibrational}</p>}
        {domain.basis.humanDesign && <p style={{ margin: 0 }}><em>Human Design:</em> {domain.basis.humanDesign}</p>}
        {isAdvanced && <p className="nm-gloss" style={{ margin: '10px 0 0' }}>Confidence: {domain.capacity.confidence}</p>}
      </Disclosure>
    </article>
  );
}

function cap(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }

type Props = {
  chart: NatalChart;
  mode: InterpretMode;
  hdChart?: HdChart | null;
  onInterpret?: (section: InterpretSection) => void;
};

export default function IPSEPanel({ chart, mode, hdChart, onInterpret }: Props) {
  const profile = useMemo(
    () => generateIPSEProfile(chart, { mode, humanDesign: hdChart ?? null }),
    [chart, mode, hdChart],
  );

  if (profile.domains.length === 0) {
    return <p style={{ ...body, margin: 0 }}>{profile.profileSummary}</p>;
  }

  return (
    <section>
      <div style={{ maxWidth: 720, marginBottom: 18 }}>
        <p style={{ ...body, fontSize: 19, margin: '0 0 12px' }}>{profile.intro}</p>
        <p className="nm-gloss" style={{ margin: '0 0 12px' }}>{profile.disclaimer}</p>
        <p style={{ ...body, margin: 0 }}>{profile.profileSummary}</p>
        {profile.crossDomainSynthesis.map(note => (
          <p key={note} className="nm-gloss" style={{ margin: '10px 0 0' }}>{note}</p>
        ))}
      </div>
      <div style={{ borderBottom: '1px solid var(--line)' }}>
        {profile.domains.map(domain => (
          <DomainCard key={domain.domain} domain={domain} chart={chart} mode={mode} isMinor={profile.isMinor} onInterpret={onInterpret} />
        ))}
      </div>
    </section>
  );
}
