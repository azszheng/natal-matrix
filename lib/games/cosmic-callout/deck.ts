import deckFile from '@/data/games/cosmic-callout-deck.json';
import { SIGNS, SIGN_ELEMENT, type Card, type DeckChoice } from './types';

// The canonical deck: data/games/cosmic-callout-deck.json is the single source
// of truth. This module is imported by the scorekeeper page and by the server;
// the multiplayer room client must not import it (it would ship every reveal).

export const DECK_VERSION: string = deckFile.version;
export const CARDS: readonly Card[] = deckFile.cards as Card[];

const BY_ID = new Map(CARDS.map(c => [c.id, c]));

export function cardById(id: string): Card | undefined {
  return BY_ID.get(id);
}

export function cardsFor(choice: DeckChoice): Card[] {
  if (choice === 'full') return [...CARDS];
  return CARDS.filter(c => c.polarity === choice);
}

/** Returns a list of problems; empty when the deck meets the spec. */
export function validateDeck(cards: readonly Card[]): string[] {
  const problems: string[] = [];
  const ids = new Set(cards.map(c => c.id));
  const prompts = new Set(cards.map(c => c.prompt.trim().toLowerCase()));
  if (cards.length !== 144) problems.push(`expected 144 cards, found ${cards.length}`);
  if (ids.size !== cards.length) problems.push('card IDs are not unique');
  if (prompts.size !== cards.length) problems.push('prompts are not unique');
  for (const sign of SIGNS) {
    const own = cards.filter(c => c.sign === sign);
    const light = own.filter(c => c.polarity === 'light').length;
    if (own.length !== 12) problems.push(`${sign}: ${own.length} cards, expected 12`);
    if (light !== 6 || own.length - light !== 6) problems.push(`${sign}: ${light} light / ${own.length - light} shadow, expected 6 / 6`);
  }
  const light = cards.filter(c => c.polarity === 'light').length;
  if (light !== 72 || cards.length - light !== 72) problems.push(`overall ${light} light / ${cards.length - light} shadow, expected 72 / 72`);
  for (const c of cards) {
    if (!(SIGNS as readonly string[]).includes(c.sign)) problems.push(`${c.id}: unknown sign ${c.sign}`);
    else if (SIGN_ELEMENT[c.sign] !== c.element) problems.push(`${c.id}: ${c.sign} should be ${SIGN_ELEMENT[c.sign]}, not ${c.element}`);
    if (c.polarity !== 'light' && c.polarity !== 'shadow') problems.push(`${c.id}: bad polarity ${c.polarity}`);
    if (!c.prompt.startsWith('Who is most likely to ')) problems.push(`${c.id}: prompt must start with "Who is most likely to"`);
    if (/who is most likely to.*who is most likely to/i.test(c.prompt)) problems.push(`${c.id}: doubled prefix`);
    if (!c.trait || !c.trait.trim()) problems.push(`${c.id}: empty trait`);
    if (!/^\d{3}$/.test(c.id)) problems.push(`${c.id}: ID should be three digits`);
  }
  return problems;
}
