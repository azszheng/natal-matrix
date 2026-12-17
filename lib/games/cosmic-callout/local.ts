import { cardById, cardsFor } from './deck';
import { cleanName, isGameOver, roundTarget, sameName, shuffleDeck, type Rng } from './rules';
import { MAX_PLAYERS, MIN_PLAYERS, NAME_MAX, type Award, type DeckChoice, type RoundsChoice } from './types';

// Scorekeeper (single-device) mode: a pure reducer over a state object that the
// page saves to localStorage after every action, so a refresh resumes play.
// The card's sign, trait and polarity are hidden in the UI until awarded;
// that is concealment, not security, which is fine on one shared device.

export const LOCAL_STORAGE_KEY = 'natalmatrix:cosmic-callout:scorekeeper:v1';

export type LocalPlayer = { id: string; name: string };

export type LocalState = {
  v: 1;
  phase: 'setup' | 'prompt' | 'reveal' | 'finished';
  players: LocalPlayer[];
  settings: { deck: DeckChoice; rounds: RoundsChoice };
  order: string[];      // card IDs, shuffled once when play starts
  cursor: number;       // index of the current card in `order`
  awards: { roundId: string; cardId: string; playerId: string }[];
  skipped: string[];    // card IDs set aside without an award
  /** The award shown on the reveal screen; final once Next is pressed. */
  pending: { roundId: string; cardId: string; playerId: string } | null;
  nextId: number;
};

export function initialLocalState(): LocalState {
  return {
    v: 1, phase: 'setup', players: [], settings: { deck: 'full', rounds: 24 },
    order: [], cursor: 0, awards: [], skipped: [], pending: null, nextId: 1,
  };
}

export type LocalAction =
  | { type: 'addPlayer'; name: string }
  | { type: 'renamePlayer'; id: string; name: string }
  | { type: 'removePlayer'; id: string }
  | { type: 'settings'; deck?: DeckChoice; rounds?: RoundsChoice }
  | { type: 'start' }
  | { type: 'award'; playerId: string }
  | { type: 'undo' }
  | { type: 'next' }
  | { type: 'skip' }
  | { type: 'end' };

export type LocalResult = { state: LocalState; error?: string };

export function validateRoster(players: readonly LocalPlayer[]): string | null {
  if (players.length < MIN_PLAYERS) return `Add at least ${MIN_PLAYERS} players.`;
  if (players.length > MAX_PLAYERS) return `Up to ${MAX_PLAYERS} players can play.`;
  return null;
}

function nameError(players: readonly LocalPlayer[], raw: string, exceptId?: string): { name: string } | { error: string } {
  const c = cleanName(raw, NAME_MAX);
  if ('error' in c) return c;
  if (players.some(p => p.id !== exceptId && sameName(p.name, c.name))) return { error: `${c.name} is already playing. Use a different name.` };
  return c;
}

function finishIfOver(s: LocalState): LocalState {
  const target = roundTarget(s.settings.rounds, s.order.length);
  return isGameOver(s.awards.length, s.cursor, s.order.length, target) ? { ...s, phase: 'finished' } : s;
}

export function localReducer(s: LocalState, a: LocalAction, rng: Rng): LocalResult {
  switch (a.type) {
    case 'addPlayer': {
      if (s.phase !== 'setup') return { state: s, error: 'Players can only be added before the game starts.' };
      if (s.players.length >= MAX_PLAYERS) return { state: s, error: `Up to ${MAX_PLAYERS} players can play.` };
      const n = nameError(s.players, a.name);
      if ('error' in n) return { state: s, error: n.error };
      return { state: { ...s, players: [...s.players, { id: `p${s.nextId}`, name: n.name }], nextId: s.nextId + 1 } };
    }
    case 'renamePlayer': {
      // Typos can be corrected at any time; awards are keyed by player ID.
      const n = nameError(s.players, a.name, a.id);
      if ('error' in n) return { state: s, error: n.error };
      return { state: { ...s, players: s.players.map(p => (p.id === a.id ? { ...p, name: n.name } : p)) } };
    }
    case 'removePlayer':
      if (s.phase !== 'setup') return { state: s, error: 'Players can only be removed before the game starts.' };
      return { state: { ...s, players: s.players.filter(p => p.id !== a.id) } };
    case 'settings':
      if (s.phase !== 'setup') return { state: s, error: 'Settings are fixed once the game starts.' };
      return { state: { ...s, settings: { deck: a.deck ?? s.settings.deck, rounds: a.rounds ?? s.settings.rounds } } };
    case 'start': {
      if (s.phase !== 'setup') return { state: s };
      const err = validateRoster(s.players);
      if (err) return { state: s, error: err };
      const order = shuffleDeck(cardsFor(s.settings.deck), s.settings.deck, rng);
      return { state: { ...s, phase: 'prompt', order, cursor: 0, awards: [], skipped: [], pending: null } };
    }
    case 'award': {
      if (s.phase !== 'prompt') return { state: s };
      if (!s.players.some(p => p.id === a.playerId)) return { state: s, error: 'That player is not in this game.' };
      const cardId = s.order[s.cursor];
      return { state: { ...s, phase: 'reveal', pending: { roundId: `r${s.nextId}`, cardId, playerId: a.playerId }, nextId: s.nextId + 1 } };
    }
    case 'undo':
      // Returns the same card to the prompt; nothing was recorded yet.
      if (s.phase !== 'reveal') return { state: s };
      return { state: { ...s, phase: 'prompt', pending: null } };
    case 'next': {
      if (s.phase !== 'reveal' || !s.pending) return { state: s };
      const next = { ...s, phase: 'prompt' as const, awards: [...s.awards, s.pending], pending: null, cursor: s.cursor + 1 };
      return { state: finishIfOver(next) };
    }
    case 'skip': {
      if (s.phase !== 'prompt') return { state: s };
      const next = { ...s, skipped: [...s.skipped, s.order[s.cursor]], cursor: s.cursor + 1 };
      return { state: finishIfOver(next) };
    }
    case 'end':
      if (s.phase === 'setup') return { state: s };
      // A card on the reveal screen was awarded; keep it rather than lose it.
      if (s.phase === 'reveal' && s.pending) return { state: { ...s, phase: 'finished', awards: [...s.awards, s.pending], pending: null, cursor: s.cursor + 1 } };
      return { state: { ...s, phase: 'finished' } };
  }
}

export function localAwards(s: LocalState): Award[] {
  return s.awards.flatMap(a => {
    const card = cardById(a.cardId);
    return card ? [{ roundId: a.roundId, playerId: a.playerId, card }] : [];
  });
}

export function localProgress(s: LocalState) {
  const target = roundTarget(s.settings.rounds, s.order.length);
  return { round: s.awards.length + 1, target, skipped: s.skipped.length, remaining: s.order.length - s.cursor };
}

/** Accepts only a structurally sound saved game; anything else starts fresh. */
export function parseSavedLocal(raw: string | null): LocalState | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as LocalState;
    if (s?.v !== 1 || !Array.isArray(s.players) || !Array.isArray(s.order) || !Array.isArray(s.awards)) return null;
    if (!['setup', 'prompt', 'reveal', 'finished'].includes(s.phase)) return null;
    if (s.order.some(id => !cardById(id))) return null;
    return s;
  } catch {
    return null;
  }
}
