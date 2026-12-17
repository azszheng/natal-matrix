'use client';

import { useMemo } from 'react';
import type { NatalChart } from '@/lib/astro/types';
import type { InterpretSection } from '@/lib/ai/prompts';
import { computeTopics, topicToSection, type ScoredTopic } from '@/lib/ai/topics';

// Life topics set as a ruled folio list: each topic carries its emphasis score
// and the chart indicators that earned it, so the ranking can be checked.

const GROUPS: { label: string; match: (t: ScoredTopic) => boolean }[] = [
  { label: 'Major chart themes',  match: t => t.relevanceLabel === 'Major chart theme' },
  { label: 'Strong influences',   match: t => t.relevanceLabel === 'Strong influence' },
  { label: 'Moderate influences', match: t => t.relevanceLabel === 'Moderate influence' },
  { label: 'Background patterns', match: t => t.relevanceLabel === 'Subtle influence' || t.relevanceLabel === 'Not heavily emphasized' },
];

function TopicRow({ topic, emphasis, onInterpret }: {
  topic: ScoredTopic;
  emphasis: 'major' | 'strong' | 'quiet';
  onInterpret: (s: InterpretSection) => void;
}) {
  const anchors = topic.chartAnchors.slice(0, 3);
  return (
    <li style={{
      display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 24, rowGap: 4,
      alignItems: 'baseline', padding: '14px 0', borderTop: '1px solid var(--line)',
    }}>
      <div style={{ minWidth: 0 }}>
        <h3 style={{
          margin: 0, fontFamily: 'var(--font-display)', fontWeight: emphasis === 'major' ? 500 : 400,
          fontSize: emphasis === 'major' ? 22 : 19, lineHeight: 1.25,
          color: emphasis === 'quiet' ? 'var(--fg-muted)' : 'var(--fg)',
        }}>
          {topic.title}
        </h3>
        {anchors.length > 0 && (
          <p className="nm-gloss" style={{ margin: '4px 0 0' }}>
            From {anchors.join('; ')}
          </p>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
        <span title="Emphasis score from houses, rulers, aspects and dignity"
          style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--fg-glyph)', minWidth: '3.5ch', textAlign: 'right' }}>
          {topic.relevanceScore.toFixed(1)}
        </span>
        <button type="button" className="nm-interpret" onClick={() => onInterpret(topicToSection(topic))}
          aria-label={`Interpret ${topic.title}`}>
          Interpret
        </button>
      </div>
    </li>
  );
}

export default function TopicsPanel({ chart, onInterpret }: {
  chart: NatalChart;
  onInterpret: (section: InterpretSection) => void;
}) {
  const topics = useMemo(() => computeTopics(chart), [chart]);

  return (
    <section>
      <p style={{ margin: '0 0 22px', fontFamily: 'var(--font-display)', fontSize: 19, lineHeight: 1.6, color: 'var(--fg-muted)', maxWidth: 680 }}>
        Each area of life is scored from this chart&rsquo;s houses, rulers, aspects and dignities.
        The figure is the emphasis score; the gloss names the indicators behind it.
        An interpretation uses only those indicators.
      </p>
      {GROUPS.map((g, gi) => {
        const list = topics.filter(g.match);
        if (list.length === 0) return null;
        const emphasis = gi === 0 ? 'major' : gi === 1 ? 'strong' : 'quiet';
        return (
          <div key={g.label} style={{ margin: '0 0 26px' }}>
            <h3 className="nm-rubric" style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 400, fontStyle: 'italic' }}>{g.label}</h3>
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', borderBottom: '1px solid var(--line)' }}>
              {list.map(t => <TopicRow key={t.id} topic={t} emphasis={emphasis} onInterpret={onInterpret} />)}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
