'use client';

import { DECK_CHOICES, ROUND_CHOICES, type DeckChoice, type RoundsChoice } from '@/lib/games/cosmic-callout/types';
import { PERSONAL_SIZES, type DeckMode, type PersonalSize } from '@/lib/games/cosmic-callout/personal/types';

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

export function DeckModeField({ mode, size, onChange, disabled }: {
  mode: DeckMode; size: PersonalSize; onChange: (v: { mode?: DeckMode; personalSize?: PersonalSize }) => void; disabled?: boolean;
}) {
  return (
    <fieldset className="cc-field" disabled={disabled}>
      <legend>Deck</legend>
      <div className="cc-options">
        <label className="cc-option"><input type="radio" name="cc-mode" checked={mode === 'classic'} onChange={() => onChange({ mode: 'classic' })} /> Classic zodiac cards</label>
        <label className="cc-option"><input type="radio" name="cc-mode" checked={mode === 'personal'} onChange={() => onChange({ mode: 'personal' })} /> Written from our charts</label>
      </div>
      {mode === 'personal' && (
        <div className="cc-options" role="group" aria-label="Number of cards">
          {PERSONAL_SIZES.map(n => (
            <label key={n} className="cc-option">
              <input type="radio" name="cc-size" checked={size === n} onChange={() => onChange({ personalSize: n })} /> {n} cards
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
