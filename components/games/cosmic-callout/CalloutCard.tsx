'use client';

import { SIGN_GLYPH, type Card } from '@/lib/games/cosmic-callout/types';

// One card, two faces. The prompt face carries no hint of its sign, trait or
// polarity; the reveal face ("The Cosmic Reveal") shows them with the
// recipient. Prompt text comes from the canonical deck unchanged.

type Props =
  | { face: 'prompt'; prompt: string; status?: React.ReactNode }
  | { face: 'reveal'; card: Card; recipient: string; note?: React.ReactNode };

export default function CalloutCard(props: Props) {
  if (props.face === 'prompt') {
    return (
      <section className="cc-card" aria-label="Prompt">
        <div className="cc-card-inner">
          <p className="cc-prompt">{props.prompt}</p>
          {props.status && <p className="cc-card-meta" style={{ margin: 0 }}>{props.status}</p>}
        </div>
      </section>
    );
  }
  const { card, recipient, note } = props;
  return (
    <section className="cc-card cc-turn" aria-labelledby="cc-reveal-title" aria-live="polite">
      <div className="cc-card-inner">
        <h2 id="cc-reveal-title" className="cc-card-meta" style={{ margin: 0, fontWeight: 400 }}>The Cosmic Reveal</h2>
        <p className="cc-recipient"><strong>{recipient}</strong> receives this card</p>
        <p className="cc-prompt" style={{ fontSize: 'clamp(19px, 4.4vw, 24px)', color: 'var(--fg-muted)' }}>{card.prompt}</p>
        <div className="cc-reveal-head" style={{ marginTop: 6 }}>
          <span className="cc-glyph" aria-hidden="true">{SIGN_GLYPH[card.sign]}</span>
          <div>
            <p className="cc-sign">{card.sign}</p>
            <p className="cc-trait">{card.trait}</p>
          </div>
        </div>
        <p className="cc-facts">
          <span>{card.element} sign</span>
          <span>{card.polarity === 'light' ? 'Light side' : 'Shadow side'}</span>
        </p>
        {note && <p className="cc-card-meta" style={{ margin: 0 }}>{note}</p>}
      </div>
    </section>
  );
}
