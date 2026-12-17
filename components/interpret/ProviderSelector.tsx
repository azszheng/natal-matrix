'use client';

export type ProviderMode = 'claude' | 'openai' | 'comparison';

const ENABLED = process.env.NEXT_PUBLIC_OPENAI_ENABLED === 'true';

const OPTIONS: { id: ProviderMode; label: string }[] = [
  { id: 'claude',     label: 'Claude'     },
  { id: 'openai',     label: 'OpenAI'     },
  { id: 'comparison', label: 'Compare'    },
];

type Props = {
  value: ProviderMode;
  onChange: (p: ProviderMode) => void;
};

export default function ProviderSelector({ value, onChange }: Props) {
  if (!ENABLED) return null;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span className="nm-gloss">Model</span>
      <div style={{ display: 'flex', border: '1px solid var(--line)' }}>
        {OPTIONS.map((opt, i) => (
          <button
            key={opt.id}
            onClick={() => onChange(opt.id)}
            style={{
              fontFamily: 'var(--font-display)', fontSize: 15,
              padding: '4px 14px', cursor: 'pointer', border: 'none',
              borderLeft: i > 0 ? '1px solid var(--line)' : 'none',
              background: 'transparent',
              color: value === opt.id ? 'var(--rubric)' : 'var(--fg-muted)',
              transition: 'background .12s, color .12s',
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
