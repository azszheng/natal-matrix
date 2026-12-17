'use client';

import type { InterpretMode } from '@/lib/ai/prompts';
import Tooltip from '@/components/ui/Tooltip';

const MODES: {
  id: InterpretMode;
  name: string;
  subtitle: string;
  description: string;
  tooltip: string;
}[] = [
  {
    id: 'essence',
    name: 'Essence',
    subtitle: 'Clear, warm, no jargon',
    description: 'Plain language focused on how this shows up in real life.',
    tooltip: 'Simple and emotionally grounded — explains what the placement feels like to live, what it makes easy, what it makes hard. 150–300 words.',
  },
  {
    id: 'deepdive',
    name: 'Depth',
    subtitle: 'Psychological depth, fully personal',
    description: 'Traces the mechanism, the shadow, the integrated expression, and a reflection question.',
    tooltip: 'The full psychological portrait — how the placement shapes inner life, relationships, and behavior, with protective and integrated expressions. 500–900 words.',
  },
];

export default function ModeSelector({ mode, onChange }: { mode: InterpretMode; onChange: (m: InterpretMode) => void }) {
  const current = MODES.find(m => m.id === mode) ?? MODES[0];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div role="radiogroup" aria-label="Interpretation style" style={{ display: 'flex', alignItems: 'baseline', gap: 22, flexWrap: 'wrap' }}>
        <span className="nm-gloss" style={{ fontSize: 17 }}>Interpretations are written for</span>
        {MODES.map(m => (
          <Tooltip key={m.id} text={m.tooltip} width={260} align="right">
            <button role="radio" aria-checked={mode === m.id} aria-selected={mode === m.id}
              onClick={() => onChange(m.id)} className="nm-tab" style={{ padding: '4px 2px 3px' }}>
              {m.name}
            </button>
          </Tooltip>
        ))}
      </div>
      <p className="nm-gloss" style={{ margin: 0 }}>{current.subtitle}. {current.description}</p>
    </div>
  );
}
