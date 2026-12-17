import { ELEMENTS, SIGNS, type Award, type Card, type Element, type Sign } from './types';

// The end-of-game "Social Zodiac Profile": how the group saw each player,
// derived only from the cards actually awarded to them.

/** Cards count as high agreement when at least this share of valid votes chose the recipient. */
export const HIGH_AGREEMENT_SHARE = 0.75;
/** …and at least this many valid votes were cast in the deciding vote. */
export const HIGH_AGREEMENT_MIN_VOTES = 3;

export type ReceivedCard = {
  roundId: string;
  card: Card;
  highAgreement: boolean;
  agreement?: { recipientVotes: number; validVotes: number };
};

export type PlayerProfile = {
  playerId: string;
  name: string;
  total: number;
  signs: { sign: Sign; count: number; percent: number }[];
  /** Every sign tied for the most cards; empty when no cards were received. */
  dominant: Sign[];
  light: { count: number; percent: number };
  shadow: { count: number; percent: number };
  elements: { element: Element; count: number; percent: number }[];
  received: ReceivedCard[];
};

const pct = (n: number, total: number) => (total === 0 ? 0 : (n / total) * 100);

export function isHighAgreement(a: Award['agreement']): boolean {
  return !!a && a.validVotes >= HIGH_AGREEMENT_MIN_VOTES && a.recipientVotes / a.validVotes >= HIGH_AGREEMENT_SHARE;
}

export function buildProfile(player: { id: string; name: string }, awards: readonly Award[]): PlayerProfile {
  const mine = awards.filter(a => a.playerId === player.id);
  const total = mine.length;
  const signs = SIGNS.map(sign => {
    const count = mine.filter(a => a.card.sign === sign).length;
    return { sign, count, percent: pct(count, total) };
  });
  const top = Math.max(0, ...signs.map(s => s.count));
  const light = mine.filter(a => a.card.polarity === 'light').length;
  return {
    playerId: player.id,
    name: player.name,
    total,
    signs,
    dominant: top === 0 ? [] : signs.filter(s => s.count === top).map(s => s.sign),
    light: { count: light, percent: pct(light, total) },
    shadow: { count: total - light, percent: pct(total - light, total) },
    elements: ELEMENTS.map(element => {
      const count = mine.filter(a => a.card.element === element).length;
      return { element, count, percent: pct(count, total) };
    }),
    received: mine.map(a => ({ roundId: a.roundId, card: a.card, agreement: a.agreement, highAgreement: isHighAgreement(a.agreement) })),
  };
}

export function buildProfiles(players: readonly { id: string; name: string }[], awards: readonly Award[]): PlayerProfile[] {
  return players.map(p => buildProfile(p, awards));
}

export function formatPercent(p: number): string {
  return `${Math.round(p)}%`;
}

/** Plain-text summary for "Copy my results". Never sent anywhere by the app. */
export function profileSummaryText(p: PlayerProfile, gameName = 'Cosmic Callout on NatalMatrix'): string {
  const lines = [`${p.name}: how the group saw me in ${gameName}`];
  if (p.total === 0) {
    lines.push('No cards received yet.');
  } else {
    lines.push(`${p.total} card${p.total === 1 ? '' : 's'} received.`);
    lines.push(`Strongest archetype${p.dominant.length > 1 ? 's' : ''}: ${p.dominant.join(', ')}.`);
    lines.push(`Light ${p.light.count}, shadow ${p.shadow.count}.`);
    lines.push(`Elements: ${p.elements.filter(e => e.count > 0).map(e => `${e.element} ${e.count}`).join(', ')}.`);
    lines.push('', 'Cards:');
    for (const r of p.received) lines.push(`- ${r.card.prompt} (${r.card.sign}, ${r.card.trait}, ${r.card.polarity})`);
  }
  lines.push('', 'For entertainment and reflection. Zodiac associations are archetypal, not a validated personality assessment.');
  return lines.join('\n');
}
