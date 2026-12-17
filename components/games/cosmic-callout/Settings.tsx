'use client';

import { DECK_CHOICES, ROUND_CHOICES, type DeckChoice, type RoundsChoice } from '@/lib/games/cosmic-callout/types';

export function DeckField({ value, onChange, disabled }: { value: DeckChoice; onChange: (v: DeckChoice) => void; disabled?: boolean }) {
  return (
    <fieldset className="cc-field" disabled={disabled}>
      <legend>Cards</legend>
      <div className="cc-options">
        {DECK_CHOICES.map(d => (
          <label key={d.id} className="cc-option">
            <input type="radio" name="cc-deck" checked={value === d.id} onChange={() => onChange(d.id)} />
            {d.label} <span className="cc-figure" style={{ fontSize: 13, color: 'var(--fg-dim)' }}>{d.size}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function RoundsField({ value, onChange, disabled }: { value: RoundsChoice; onChange: (v: RoundsChoice) => void; disabled?: boolean }) {
  return (
    <fieldset className="cc-field" disabled={disabled}>
      <legend>Rounds</legend>
      <div className="cc-options">
        {ROUND_CHOICES.map(r => (
          <label key={String(r)} className="cc-option">
            <input type="radio" name="cc-rounds" checked={value === r} onChange={() => onChange(r)} />
            {r === 'unlimited' ? 'Until we stop' : r}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
