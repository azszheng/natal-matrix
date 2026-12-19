'use client';

import { SIGN_GLYPH, type Card } from '@/lib/games/cosmic-callout/types';
import type { PersonalCardView } from '@/lib/games/cosmic-callout/personal/types';

// One card, two faces. The prompt face carries no hint of its sign, trait or
// polarity; the reveal face ("The Cosmic Reveal") shows them with the
// recipient. Prompt text comes from the canonical deck unchanged.

type Props =
  | { face: 'prompt'; prompt: string; status?: React.ReactNode }
  | { face: 'reveal'; card: Card | PersonalCardView; recipient: string; shared?: boolean; note?: React.ReactNode; names?: Map<string, string> };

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
  const { card, recipient, note, shared } = props;
  if ('kind' in card) return <PersonalReveal card={card} recipient={recipient} shared={shared} note={note} names={props.names} />;
  return (
    <section className="cc-card cc-turn" aria-labelledby="cc-reveal-title" aria-live="polite">
      <div className="cc-card-inner">
        <h2 id="cc-reveal-title" className="cc-card-meta" style={{ margin: 0, fontWeight: 400 }}>The Cosmic Reveal</h2>
        <p className="cc-recipient"><strong>{recipient}</strong> {shared ? 'share this card' : 'receives this card'}</p>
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

/**
 * A personalized card's reveal: the trait, the placements behind it and why,
 * and whose chart it came from only when that player allowed it.
 */
function PersonalReveal({ card, recipient, shared, note, names }: { card: PersonalCardView; recipient: string; shared?: boolean; note?: React.ReactNode; names?: Map<string, string> }) {
  const named = card.namedSources.map(id => names?.get(id)).filter(Boolean) as string[];
  const source = card.fromMyChart
    ? card.namedSources.length + card.unnamedSources > 1 ? 'Written from your chart and another player’s.' : 'Written from your chart.'
    : named.length
      ? `Written from ${named.join(' and ')}’s chart${card.unnamedSources ? ' and another player’s' : ''}.`
      : null;
  return (
    <section className="cc-card cc-turn" aria-labelledby="cc-reveal-title" aria-live="polite">
      <div className="cc-card-inner">
        <h2 id="cc-reveal-title" className="cc-card-meta" style={{ margin: 0, fontWeight: 400 }}>The Cosmic Reveal</h2>
        <p className="cc-recipient"><strong>{recipient}</strong> {shared ? 'share this card' : 'receives this card'}</p>
        <p className="cc-prompt" style={{ fontSize: 'clamp(19px, 4.4vw, 24px)', color: 'var(--fg-muted)' }}>{card.prompt}</p>
        <div style={{ display: 'grid', gap: 4, marginTop: 6 }}>
          <p className="cc-trait" style={{ fontSize: 26 }}>{card.trait}</p>
          <p className="cc-facts"><span>{card.polarity === 'light' ? 'Light side' : 'Shadow side'}</span></p>
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          <p className="cc-sign" style={{ fontSize: 21, lineHeight: 1.35, color: 'var(--fg-glyph)' }}>{card.inspiration.join(' · ')}</p>
          <p style={{ margin: 0, fontSize: 17, lineHeight: 1.6, color: 'var(--fg-muted)' }}>{card.explanation}</p>
        </div>
        {source && <p className="cc-card-meta" style={{ margin: 0, fontStyle: 'normal' }}>{source}</p>}
        {note && <p className="cc-card-meta" style={{ margin: 0 }}>{note}</p>}
      </div>
    </section>
  );
}
