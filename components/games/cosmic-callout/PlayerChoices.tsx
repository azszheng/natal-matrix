'use client';

import { useRef } from 'react';

// A radio group of player names as full-width rows. Arrow keys move between
// names; the selection is only a choice until the caller confirms it.

export default function PlayerChoices({ players, selected, onSelect, disabled, label }: {
  players: { id: string; name: string; note?: string; disabled?: boolean }[];
  selected: string | null;
  onSelect: (id: string) => void;
  disabled?: boolean;
  label: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = players.map((p, i) => (!disabled && !p.disabled ? i : -1)).filter(i => i >= 0);

  function move(from: number, dir: 1 | -1) {
    if (!enabled.length) return;
    const pos = enabled.indexOf(from);
    const next = enabled[(pos + dir + enabled.length) % enabled.length];
    refs.current[next]?.focus();
    onSelect(players[next].id);
  }

  const tabStop = selected ? players.findIndex(p => p.id === selected) : enabled[0];

  return (
    <ul className="cc-choices" role="radiogroup" aria-label={label}>
      {players.map((p, i) => (
        <li key={p.id}>
          <button
            ref={el => { refs.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={selected === p.id}
            tabIndex={i === tabStop ? 0 : -1}
            disabled={disabled || p.disabled}
            className="cc-choice"
            onClick={() => onSelect(p.id)}
            onKeyDown={e => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); move(i, 1); }
              if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); move(i, -1); }
            }}
          >
            <span>{p.name}{p.note && <span className="cc-tag"> {p.note}</span>}</span>
            <span className="cc-mark" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}
