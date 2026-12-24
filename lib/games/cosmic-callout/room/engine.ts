import { cardsFor } from '../deck';
import { cleanName, isGameOver, roundTarget, sameName, shuffleDeck, type Rng } from '../rules';
import { MAX_PLAYERS, MIN_PLAYERS, NAME_MAX, type DeckChoice, type RoundsChoice } from '../types';
import { PERSONAL_SIZES, type DeckMode, type GenerationStatus, type PersonalCard, type PersonalSize, type StableChart } from '../personal/types';

// Server-authoritative state machine for a private multiplayer room.
//
//   lobby → voting → reveal → voting … → finished
//
// A tie is shared: every tied player receives the card. (Runoff and host
// tiebreak stages remain only so rooms already in them can finish.)
//
// Every function here is pure: (room, input, now, rng) → new room, or a thrown
// GameError. Ballots live in `round.ballots` and, once a card is awarded, in
// that round's `ballots` in the history. Neither ever leaves the server (see
// view.ts: no view includes them); they are deleted with the room 24 hours
// after its last activity.

export class GameError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export type Phase = 'lobby' | 'voting' | 'runoff' | 'hostTiebreak' | 'reveal' | 'finished';

export type RoomSettings = {
  deck: DeckChoice;
  rounds: RoundsChoice;
  allowSelfVote: boolean;
  showVoteTotals: boolean;
  hostRole: 'player' | 'spectator';
  maxPlayers: number;
  /** Classic 144-card deck, or one written from the players' charts. Absent in older rooms: classic. */
  mode?: DeckMode;
  personalSize?: PersonalSize;
};

/**
 * A player's chart, kept only while they consent to it being used. It holds
 * the placements that hold across their possible birth times, never the
 * birth date, time or place themselves.
 */
export type PlayerChart = {
  chart: StableChart;
  /** May other players be told, after a vote, that a card came from this chart? */
  revealSource: boolean;
  addedAt: number;
};

export type RoomPlayer = {
  id: string;
  name: string;
  tokenHash: string;
  role: 'player' | 'spectator';
  status: 'active' | 'removed';
  /** Set when the player left on their own rather than being removed. */
  left?: boolean;
  joinedAt: number;
  lastSeenAt: number;
  personal?: PlayerChart;
  /**
   * The chart from the previous game in this room, kept so the player can
   * reuse it with one tap. Not used for anything until they consent again.
   */
  lastChart?: StableChart;
};

export type DecidedBy = 'vote' | 'runoff' | 'host' | 'tie';

export type LiveRound = {
  id: string;
  number: number;            // 1-based round number (awarded rounds so far + 1)
  cardId: string;
  stage: 'voting' | 'runoff' | 'hostTiebreak';
  eligible: string[];        // voter IDs fixed when the round opened
  candidates: string[];      // who may receive the card in this stage
  ballots: Record<string, string>; // voterId → candidateId. PRIVATE.
  firstTie?: string[];       // the tie that triggered the runoff
  openedAt: number;
};

export type FinishedRound = {
  id: string;
  number: number | null;     // null for a skipped card
  cardId: string;
  outcome: 'awarded' | 'skipped';
  /** The recipient, or the first of several when a tie was shared. */
  recipientId?: string;
  /** Every recipient, present only when a tie was shared. */
  recipientIds?: string[];
  decidedBy?: DecidedBy;
  /** Valid votes in the deciding vote, and how many chose the recipient. */
  validVotes?: number;
  recipientVotes?: number;
  eligibleCount?: number;
  /** Per-candidate totals, kept only when the room shows vote totals. */
  totals?: Record<string, number>;
  /**
   * Voters who chose themselves in the deciding vote. Each player is only ever
   * shown their own entry (for "how you see yourself"); nothing else about
   * any ballot is kept.
   */
  selfVoters?: string[];
  /** The deciding vote's ballots (voterId → candidateId). PRIVATE: server only, never in any view. */
  ballots?: Record<string, string>;
  finishedAt: number;
};

export type VoterAccuracy = {
  /** Votes for (one of) the players whose chart inspired the card. */
  right: number;
  /** Votes counted. */
  votes: number;
  /** Right answers expected from voting at random. */
  chance: number;
};

/** The personalized deck, private to the server until each card is revealed. */
export type PersonalDeck = {
  status: GenerationStatus;
  cards: PersonalCard[];
  /** Generation requests made by this room (each one costs money; capped). */
  attempts: number;
  /** `attempts` when the current game began; the per-game limit counts from here. */
  base?: number;
  /** UTC day (YYYY-MM-DD) of the latest attempt, for the site-wide daily cap. */
  day?: string;
  startedAt?: number;
  /** Charts changed after the deck was written. */
  stale?: boolean;
  error?: string;
};

export type Room = {
  schema: 1;
  code: string;
  hostId: string;
  settings: RoomSettings;
  phase: Phase;
  paused: boolean;
  players: RoomPlayer[];
  order: string[];           // shuffled card IDs. PRIVATE: holds the future.
  cursor: number;
  round: LiveRound | null;
  history: FinishedRound[];
  /**
   * Personalized games: per voter, how many of their votes went to the player
   * whose chart the card came from. Shown to the whole room at the end. Only
   * cards whose every chart owner shares their source count, so the scores
   * never reveal a private source. Who voted for whom is still not kept.
   */
  accuracy?: Record<string, VoterAccuracy>;
  createdAt: number;
  updatedAt: number;
  nextId: number;
  personal?: PersonalDeck;
};

export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
/** A player counts as connected if their client checked in this recently. */
export const CONNECTED_MS = 20_000;

export const DEFAULT_SETTINGS: RoomSettings = {
  deck: 'full', rounds: 24, allowSelfVote: true, showVoteTotals: false, hostRole: 'player', maxPlayers: MAX_PLAYERS,
  mode: 'classic', personalSize: 24,
};

/** Generation requests one room may make (the first, plus one retry or redo). */
export const MAX_ATTEMPTS = 2;
/** A generation still "running" after this long is treated as failed. */
export const GENERATION_STALE_MS = 4 * 60_000;
/** Anyone may take over as host once the host has been away this long. */
export const HOST_AWAY_MS = 90_000;


const err = (status: number, code: string, msg: string) => new GameError(status, code, msg);

function need(cond: unknown, status: number, code: string, msg: string): asserts cond {
  if (!cond) throw err(status, code, msg);
}

function nickname(raw: unknown): string {
  const c = cleanName(raw, NAME_MAX);
  if ('error' in c) throw err(400, 'bad_name', c.error);
  return c.name;
}

export function isConnected(p: RoomPlayer, now: number) {
  return now - p.lastSeenAt <= CONNECTED_MS;
}

const active = (r: Room) => r.players.filter(p => p.status === 'active');
const voters = (r: Room) => active(r).filter(p => p.role === 'player');

export function playerById(r: Room, id: string): RoomPlayer | undefined {
  return r.players.find(p => p.id === id);
}

function touch(r: Room, now: number): Room {
  return { ...r, updatedAt: now };
}

// ── Settings ────────────────────────────────────────────────────────────────

export function sanitizeSettings(input: Partial<RoomSettings> | undefined, base: RoomSettings = DEFAULT_SETTINGS): RoomSettings {
  const s = { ...base };
  if (!input || typeof input !== 'object') return s;
  if (input.deck !== undefined) {
    need(['full', 'light', 'shadow'].includes(input.deck), 400, 'bad_settings', 'Choose full, light or shadow.');
    s.deck = input.deck;
  }
  if (input.rounds !== undefined) {
    need([12, 24, 36, 'unlimited'].includes(input.rounds as RoundsChoice), 400, 'bad_settings', 'Choose 12, 24, 36 or unlimited rounds.');
    s.rounds = input.rounds;
  }
  if (input.allowSelfVote !== undefined) s.allowSelfVote = input.allowSelfVote === true;
  if (input.showVoteTotals !== undefined) s.showVoteTotals = input.showVoteTotals === true;
  if (input.hostRole !== undefined) {
    need(input.hostRole === 'player' || input.hostRole === 'spectator', 400, 'bad_settings', 'Choose player or spectator.');
    s.hostRole = input.hostRole;
  }
  if (input.maxPlayers !== undefined) {
    need(Number.isInteger(input.maxPlayers) && input.maxPlayers >= MIN_PLAYERS && input.maxPlayers <= MAX_PLAYERS,
      400, 'bad_settings', `Allow between ${MIN_PLAYERS} and ${MAX_PLAYERS} players.`);
    s.maxPlayers = input.maxPlayers;
  }
  if (input.mode !== undefined) {
    need(input.mode === 'classic' || input.mode === 'personal', 400, 'bad_settings', 'Choose the classic or personalized deck.');
    s.mode = input.mode;
  }
  if (input.personalSize !== undefined) {
    need((PERSONAL_SIZES as readonly number[]).includes(input.personalSize), 400, 'bad_settings', `Choose ${PERSONAL_SIZES.join(', ')} cards.`);
    s.personalSize = input.personalSize;
  }
  return s;
}

export const isPersonal = (r: Room) => r.settings.mode === 'personal';

// ── Lobby ───────────────────────────────────────────────────────────────────

export function createRoom(args: {
  code: string; hostName: unknown; hostTokenHash: string; settings?: Partial<RoomSettings>; now: number;
}): Room {
  const settings = sanitizeSettings(args.settings);
  const host: RoomPlayer = {
    id: 'p1', name: nickname(args.hostName), tokenHash: args.hostTokenHash,
    role: settings.hostRole, status: 'active', joinedAt: args.now, lastSeenAt: args.now,
  };
  return {
    schema: 1, code: args.code, hostId: host.id, settings, phase: 'lobby', paused: false,
    players: [host], order: [], cursor: 0, round: null, history: [],
    createdAt: args.now, updatedAt: args.now, nextId: 2,
  };
}

export function joinRoom(r: Room, rawName: unknown, tokenHash: string, now: number): { room: Room; playerId: string } {
  // Late joiners are welcome: each round's voters are fixed when it opens, so they join from the next card.
  need(r.phase !== 'finished', 409, 'finished', 'This game has ended. The host can start another one in this room.');
  const name = nickname(rawName);
  const current = active(r);
  need(current.length < r.settings.maxPlayers, 409, 'full', `This room is full (${r.settings.maxPlayers} players).`);
  need(!current.some(p => sameName(p.name, name)), 409, 'name_taken', `Someone called ${name} is already here. Choose a different nickname.`);
  const id = `p${r.nextId}`;
  const player: RoomPlayer = { id, name, tokenHash, role: 'player', status: 'active', joinedAt: now, lastSeenAt: now };
  return { room: touch({ ...r, players: [...r.players, player], nextId: r.nextId + 1 }, now), playerId: id };
}

export function updateSettings(r: Room, actorId: string, input: Partial<RoomSettings>, now: number): Room {
  requireHost(r, actorId);
  need(r.phase === 'lobby', 409, 'started', 'Settings are fixed once the game starts.');
  const settings = sanitizeSettings(input, r.settings);
  need(active(r).length <= settings.maxPlayers, 409, 'bad_settings', 'More players are already here than that limit allows.');
  const players = r.players.map(p => (p.id === r.hostId ? { ...p, role: settings.hostRole } : p));
  return touch({ ...r, settings, players }, now);
}

export function requireHost(r: Room, actorId: string) {
  need(actorId === r.hostId, 403, 'not_host', 'Only the host can do that.');
}

export function startGame(r: Room, actorId: string, now: number, rng: Rng): Room {
  requireHost(r, actorId);
  need(r.phase === 'lobby', 409, 'started', 'The game has already started.');
  need(voters(r).length >= MIN_PLAYERS, 409, 'too_few',
    `At least ${MIN_PLAYERS} voting players are needed to start${r.settings.hostRole === 'spectator' ? ' (the host is scorekeeping, not voting)' : ''}.`);
  if (isPersonal(r)) {
    const deck = r.personal;
    need(deck?.status === 'ready' && deck.cards.length > 0, 409, 'no_personal_deck',
      'Write the personalized deck first, or switch to the classic deck.');
    // Generated cards are already balanced; shuffle so no one can infer a source from position.
    const order = shuffleDeck(deck.cards.map(personalAsCard), 'full', rng);
    return openNextRound({ ...r, order, cursor: 0, history: [], accuracy: undefined }, now);
  }
  const order = shuffleDeck(cardsFor(r.settings.deck), r.settings.deck, rng);
  return openNextRound({ ...r, order, cursor: 0, history: [], accuracy: undefined }, now);
}

// ── Rounds ──────────────────────────────────────────────────────────────────

function awardedCount(r: Room) {
  return r.history.filter(h => h.outcome === 'awarded').length;
}

export function targetRounds(r: Room) {
  // A personalized deck is written to the chosen length, so it is played through.
  return roundTarget(isPersonal(r) ? 'unlimited' : r.settings.rounds, r.order.length);
}

function openNextRound(r: Room, now: number): Room {
  const awarded = awardedCount(r);
  if (isGameOver(awarded, r.cursor, r.order.length, targetRounds(r))) {
    return touch({ ...r, phase: 'finished', round: null, paused: false }, now);
  }
  const eligible = voters(r).map(p => p.id);
  const round: LiveRound = {
    id: `r${r.nextId}`, number: awarded + 1, cardId: r.order[r.cursor], stage: 'voting',
    eligible, candidates: [...eligible], ballots: {}, openedAt: now,
  };
  return touch({ ...r, phase: 'voting', round, nextId: r.nextId + 1 }, now);
}

/** Candidates this voter may choose in the current stage. */
export function choicesFor(r: Room, voterId: string): string[] {
  const round = r.round;
  if (!round) return [];
  return round.candidates.filter(c => r.settings.allowSelfVote || c !== voterId);
}

export function castVote(r: Room, voterId: string, candidateId: unknown, now: number): Room {
  const round = r.round;
  need(round && (r.phase === 'voting' || r.phase === 'runoff'), 409, 'not_voting', 'Voting is closed for this card.');
  need(!r.paused, 409, 'paused', 'The host has paused the game.');
  need(round.eligible.includes(voterId), 403, 'not_eligible', 'You are not voting in this round.');
  need(playerById(r, voterId)?.status === 'active', 403, 'removed', 'You are no longer in this room.');
  need(!(voterId in round.ballots), 409, 'already_voted', 'Your vote for this card is already in.');
  need(typeof candidateId === 'string' && choicesFor(r, voterId).includes(candidateId), 400, 'bad_candidate',
    candidateId === voterId ? 'Voting for yourself is turned off in this room.' : 'Choose one of the players listed.');
  const next = { ...r, round: { ...round, ballots: { ...round.ballots, [voterId]: candidateId } } };
  return maybeAutoTally(touch(next, now), now);
}

/** Minimum valid votes before the host may close voting early. */
export function minVotes(round: LiveRound): number {
  return Math.min(round.eligible.length, Math.max(2, Math.ceil(round.eligible.length / 2)));
}

/**
 * Tallies automatically once every eligible voter who is still connected has
 * voted (and at least the minimum is in). Anyone disconnected is counted as an
 * abstention, which the reveal discloses.
 */
export function maybeAutoTally(r: Room, now: number): Room {
  const round = r.round;
  if (!round || (r.phase !== 'voting' && r.phase !== 'runoff') || r.paused) return r;
  const cast = Object.keys(round.ballots).length;
  if (cast < minVotes(round)) return r;
  const waiting = round.eligible.filter(id => {
    const p = playerById(r, id);
    return p && p.status === 'active' && isConnected(p, now) && !(id in round.ballots);
  });
  return waiting.length === 0 ? tally(r, now) : r;
}

export function closeVoting(r: Room, actorId: string, now: number): Room {
  requireHost(r, actorId);
  const round = r.round;
  need(round && (r.phase === 'voting' || r.phase === 'runoff'), 409, 'not_voting', 'Voting is not open.');
  const cast = Object.keys(round.ballots).length;
  need(cast >= minVotes(round), 409, 'too_few_votes',
    `At least ${minVotes(round)} votes are needed before voting can close. You can skip this card instead.`);
  return tally(r, now);
}

function tally(r: Room, now: number): Room {
  const round = r.round!;
  const totals: Record<string, number> = {};
  for (const c of round.candidates) totals[c] = 0;
  for (const choice of Object.values(round.ballots)) if (choice in totals) totals[choice] += 1;
  const validVotes = Object.values(totals).reduce((a, b) => a + b, 0);
  const top = Math.max(...Object.values(totals));
  const leaders = round.candidates.filter(c => totals[c] === top);

  if (leaders.length === 1) {
    return finalize(r, leaders, round.stage === 'runoff' ? 'runoff' : 'vote', { validVotes, totals }, now);
  }
  // A tie: everyone tied shares the card, revealed straight away.
  return finalize(r, leaders, 'tie', { validVotes, totals }, now);
}

/** Everyone who received an awarded card (several when a tie was shared). */
export function recipientsOf(h: FinishedRound): string[] {
  return h.recipientIds ?? (h.recipientId ? [h.recipientId] : []);
}

export function hostTiebreak(r: Room, actorId: string, candidateId: unknown, now: number): Room {
  requireHost(r, actorId);
  need(r.phase === 'hostTiebreak' && r.round, 409, 'not_tiebreak', 'There is no tie to break.');
  need(typeof candidateId === 'string' && r.round.candidates.includes(candidateId), 400, 'bad_candidate', 'Choose one of the tied players.');
  return finalize(r, [candidateId], 'host', { validVotes: 0, totals: {} }, now);
}

/**
 * Awards the current card exactly once. Called only from states where
 * `r.round` is live, and it clears `r.round`, so a retried or concurrent
 * request (rejected by the store's version check) can never award twice.
 */
function finalize(r: Room, recipients: string[], decidedBy: DecidedBy, t: { validVotes: number; totals: Record<string, number> }, now: number): Room {
  const round = r.round!;
  const recipientId = recipients[0];
  const done: FinishedRound = {
    id: round.id, number: round.number, cardId: round.cardId, outcome: 'awarded', recipientId, decidedBy,
    ...(recipients.length > 1 ? { recipientIds: recipients } : {}),
    eligibleCount: round.eligible.length, finishedAt: now,
    ...(decidedBy === 'host' ? {} : { validVotes: t.validVotes, recipientVotes: t.totals[recipientId] ?? 0 }),
    ...(r.settings.showVoteTotals && decidedBy !== 'host' ? { totals: t.totals } : {}),
  };
  if (decidedBy !== 'host' && r.settings.allowSelfVote && isPersonal(r)) {
    const selfVoters = Object.entries(round.ballots).filter(([voter, choice]) => voter === choice).map(([voter]) => voter);
    if (selfVoters.length) done.selfVoters = selfVoters;
  }
  const accuracy = decidedBy === 'host' ? r.accuracy : addAccuracy(r, round);
  // Ballots are kept with the room (server only) until it is deleted.
  if (decidedBy !== 'host' && Object.keys(round.ballots).length) done.ballots = { ...round.ballots };
  return touch({ ...r, phase: 'reveal', round: null, history: [...r.history, done], cursor: r.cursor + 1, ...(accuracy ? { accuracy } : {}) }, now);
}

/** Adds this round's votes to each voter's count of votes that found the card's chart owner. */
function addAccuracy(r: Room, round: LiveRound): Room['accuracy'] {
  if (!isPersonal(r) || round.stage !== 'voting') return r.accuracy;
  const card = r.personal?.cards.find(c => c.id === round.cardId);
  if (!card?.sources.length) return r.accuracy;
  // Only cards whose chart owners all let the group see the source.
  if (!card.sources.every(id => r.players.find(p => p.id === id)?.personal?.revealSource)) return r.accuracy;
  const next = { ...(r.accuracy ?? {}) };
  for (const [voter, choice] of Object.entries(round.ballots)) {
    if (!round.candidates.includes(choice)) continue;
    const options = r.settings.allowSelfVote ? round.candidates : round.candidates.filter(c => c !== voter);
    const was = next[voter] ?? { right: 0, votes: 0, chance: 0 };
    next[voter] = {
      right: was.right + (card.sources.includes(choice) ? 1 : 0),
      votes: was.votes + 1,
      chance: was.chance + options.filter(c => card.sources.includes(c)).length / Math.max(1, options.length),
    };
  }
  return next;
}

export function skipCard(r: Room, actorId: string, now: number): Room {
  requireHost(r, actorId);
  need(r.round && ['voting', 'runoff', 'hostTiebreak'].includes(r.phase), 409, 'nothing_to_skip', 'There is no card to skip.');
  const round = r.round;
  const done: FinishedRound = { id: round.id, number: null, cardId: round.cardId, outcome: 'skipped', finishedAt: now };
  return openNextRound({ ...r, round: null, history: [...r.history, done], cursor: r.cursor + 1 }, now);
}

export function nextCard(r: Room, actorId: string, now: number): Room {
  requireHost(r, actorId);
  need(r.phase === 'reveal', 409, 'not_reveal', 'Finish this card first.');
  return openNextRound(r, now);
}

/** Clears every ballot in the current stage so everyone votes again. */
export function resetVotes(r: Room, actorId: string, now: number): Room {
  requireHost(r, actorId);
  need(r.round && (r.phase === 'voting' || r.phase === 'runoff'), 409, 'not_voting', 'Voting is not open.');
  return touch({ ...r, round: { ...r.round, ballots: {}, openedAt: now } }, now);
}

export function setPaused(r: Room, actorId: string, paused: boolean, now: number): Room {
  requireHost(r, actorId);
  need(r.phase !== 'lobby' && r.phase !== 'finished', 409, 'not_playing', 'The game is not in play.');
  const next = touch({ ...r, paused }, now);
  return paused ? next : maybeAutoTally(next, now);
}

/** Removes a guest between rounds. Their past awards stay in the history. */
export function removePlayer(r: Room, actorId: string, targetId: unknown, now: number): Room {
  requireHost(r, actorId);
  need(typeof targetId === 'string' && targetId !== r.hostId, 400, 'bad_target', 'Choose a guest to remove.');
  need(r.phase === 'lobby' || r.phase === 'reveal', 409, 'mid_round', 'Players can be removed in the lobby or between cards.');
  const target = playerById(r, targetId);
  need(target && target.status === 'active', 404, 'no_player', 'That player is not in the room.');
  if (r.phase === 'lobby') {
    // Nothing recorded yet: free the name, and forget their chart and any cards written from it.
    return touch(dropChartCards({ ...r, players: r.players.filter(p => p.id !== targetId) }, targetId), now);
  }
  const players = r.players.map(p => (p.id === targetId ? { ...p, status: 'removed' as const, tokenHash: '', personal: undefined } : p));
  return touch({ ...r, players }, now);
}

/**
 * After a game: back to the lobby with the same players and settings. Cards,
 * votes and results are cleared. Charts are set aside, not reused, until each
 * player agrees again (consent was given for one game's cards).
 */
export function playAgain(r: Room, actorId: string, now: number): Room {
  requireHost(r, actorId);
  need(r.phase === 'finished', 409, 'not_finished', 'Finish this game first.');
  const players = r.players.filter(p => p.status === 'active').map(({ personal, lastChart, ...p }) => ({
    ...p, ...(personal ? { lastChart: personal.chart } : lastChart ? { lastChart } : {}),
  }));
  const d = r.personal;
  return touch({
    ...r, phase: 'lobby', paused: false, players, order: [], cursor: 0, round: null, history: [], accuracy: undefined,
    personal: d ? { status: 'idle', cards: [], attempts: d.attempts, base: d.attempts, day: d.day } : undefined,
  }, now);
}

/** Uses the chart from the previous game again, with fresh consent. */
export function reuseChart(r: Room, playerId: string, revealSource: boolean, now: number): Room {
  const p = playerById(r, playerId);
  need(p?.lastChart, 409, 'no_chart', 'There’s no earlier chart to reuse. Add your birth date instead.');
  const next = setChart(r, playerId, p.lastChart, revealSource, now);
  return { ...next, players: next.players.map(x => (x.id === playerId ? { ...x, lastChart: undefined } : x)) };
}

/** A guest leaves. In the lobby they're forgotten; mid-game their past cards stay in the results. */
export function leaveRoom(r: Room, playerId: string, now: number): Room {
  need(playerId !== r.hostId, 409, 'host_cannot_leave', 'Hand the host role to someone else first.');
  const p = playerById(r, playerId);
  need(p && p.status === 'active', 404, 'no_player', 'You are not in this room.');
  if (r.phase === 'lobby') return touch(dropChartCards({ ...r, players: r.players.filter(x => x.id !== playerId) }, playerId), now);
  const players = r.players.map(x => (x.id === playerId ? { ...x, status: 'removed' as const, left: true, tokenHash: '', personal: undefined, lastChart: undefined } : x));
  // If they were the last vote outstanding, the round can now close.
  return maybeAutoTally(touch({ ...r, players }, now), now);
}

/** The host hands the role to another player (who then plays and votes). */
export function makeHost(r: Room, actorId: string, targetId: unknown, now: number): Room {
  requireHost(r, actorId);
  const target = typeof targetId === 'string' ? playerById(r, targetId) : undefined;
  need(target && target.status === 'active' && target.id !== actorId, 400, 'bad_target', 'Choose another player in the room.');
  return touch(transferHost(r, target.id), now);
}

/** Anyone may take over when the host has been away for a while (a dead phone shouldn't end the game). */
export function claimHost(r: Room, actorId: string, now: number): Room {
  const me = playerById(r, actorId);
  need(me && me.status === 'active' && actorId !== r.hostId, 403, 'not_allowed', 'You can’t take over this room.');
  need(hostAway(r, now), 409, 'host_here', 'The host is still here.');
  return touch(transferHost(r, actorId), now);
}

export function hostAway(r: Room, now: number) {
  const host = playerById(r, r.hostId);
  return !host || host.status !== 'active' || now - host.lastSeenAt > HOST_AWAY_MS;
}

function transferHost(r: Room, newHostId: string): Room {
  // A scorekeeping host goes back to playing; the new host keeps playing.
  const players = r.players.map(p => (p.id === r.hostId && p.role === 'spectator' ? { ...p, role: 'player' as const } : p));
  return { ...r, hostId: newHostId, players, settings: { ...r.settings, hostRole: 'player' } };
}

export function endGame(r: Room, actorId: string, now: number): Room {
  requireHost(r, actorId);
  need(r.phase !== 'finished', 409, 'finished', 'The game has already ended.');
  return touch({ ...r, phase: 'finished', round: null, paused: false }, now);
}

/** Records that a player's client checked in. Only writes when stale, to keep store traffic low. */
export function markSeen(r: Room, playerId: string, now: number, minGapMs = 8_000): Room | null {
  const p = playerById(r, playerId);
  if (!p || now - p.lastSeenAt < minGapMs) return null;
  const next = touch({ ...r, players: r.players.map(x => (x.id === playerId ? { ...x, lastSeenAt: now } : x)) }, now);
  return maybeAutoTally(next, now);
}

export function isExpired(r: Room, now: number) {
  return now - r.updatedAt > ROOM_TTL_MS;
}

// ── Personalized deck ───────────────────────────────────────────────────────

/** Stand-in shape so the shuffler can interleave light and shadow. */
function personalAsCard(c: PersonalCard) {
  return { id: c.id, prompt: c.prompt, polarity: c.polarity, trait: c.trait, sign: 'Aries' as const, element: 'Fire' as const };
}

export function personalCard(r: Room, id: string): PersonalCard | undefined {
  return r.personal?.cards.find(c => c.id === id);
}

/** Removes a player's chart-sourced cards from an unstarted deck (consent withdrawn or player gone). */
function dropChartCards(r: Room, playerId: string): Room {
  const deck = r.personal;
  if (!deck || !deck.cards.some(c => c.sources.includes(playerId))) return r;
  const cards = deck.cards.filter(c => !c.sources.includes(playerId));
  return { ...r, personal: { ...deck, cards, status: cards.length ? deck.status : 'idle' } };
}

const markStale = (r: Room): Room =>
  r.personal?.status === 'ready' ? { ...r, personal: { ...r.personal, stale: true } } : r;

/** Adds or replaces the requesting player's chart (consent to use it is the act of adding it). */
export function setChart(r: Room, playerId: string, chart: StableChart, revealSource: boolean, now: number): Room {
  need(r.phase === 'lobby', 409, 'started', 'Charts can only be added before the game starts.');
  const p = playerById(r, playerId);
  need(p && p.status === 'active', 403, 'removed', 'You are no longer in this room.');
  const players = r.players.map(x => (x.id === playerId ? { ...x, personal: { chart, revealSource: revealSource === true, addedAt: now } } : x));
  // A replaced chart can't keep cards written from the old one.
  return touch(markStale(dropChartCards({ ...r, players }, playerId)), now);
}

/** Withdraws consent: the chart and every card written from it are deleted. */
export function removeChart(r: Room, playerId: string, now: number): Room {
  need(r.phase === 'lobby', 409, 'started', 'The game has started; your chart is no longer kept apart from the cards already written.');
  const players = r.players.map(x => (x.id === playerId ? { ...x, personal: undefined } : x));
  return touch(markStale(dropChartCards({ ...r, players }, playerId)), now);
}

/** Changes only whether the player may be named as a card's source. Allowed at any time. */
export function setRevealConsent(r: Room, playerId: string, revealSource: boolean, now: number): Room {
  const p = playerById(r, playerId);
  need(p?.personal, 409, 'no_chart', 'You haven’t added a chart.');
  const players = r.players.map(x => (x.id === playerId && x.personal ? { ...x, personal: { ...x.personal, revealSource: revealSource === true } } : x));
  return touch({ ...r, players }, now);
}

export function chartPlayers(r: Room) {
  // Only voting players: a scorekeeping host can't receive cards.
  return voters(r).filter(p => p.personal).map(p => ({ id: p.id, chart: p.personal!.chart }));
}

/**
 * Voting players whose current chart was added after the deck was started, so
 * no card in it was written from that chart. Empty when there is no deck.
 */
export function chartsNotInDeck(r: Room): string[] {
  const d = r.personal;
  if (!d || (d.status !== 'ready' && d.status !== 'generating') || d.startedAt === undefined) return [];
  return voters(r).filter(p => p.personal && p.personal.addedAt >= d.startedAt!).map(p => p.id);
}

export function generationRunning(r: Room, now: number) {
  const d = r.personal;
  return d?.status === 'generating' && now - (d.startedAt ?? 0) < GENERATION_STALE_MS;
}

/**
 * Claims the right to generate (host only, lobby only, one at a time, at most
 * MAX_ATTEMPTS per room). The daily site-wide cap is checked by the caller,
 * which counts `personal.attempts` on today's rooms.
 */
export function beginGeneration(r: Room, actorId: string, day: string, now: number): Room {
  requireHost(r, actorId);
  need(r.phase === 'lobby', 409, 'started', 'The game has already started.');
  need(isPersonal(r), 409, 'classic_mode', 'Choose the personalized deck first.');
  need(!generationRunning(r, now), 409, 'generating', 'The deck is already being written.');
  need(chartPlayers(r).length >= 1, 409, 'no_charts', 'At least one player needs to add their birth date first.');
  const attempts = r.personal?.attempts ?? 0;
  const base = r.personal?.base ?? 0;
  need(attempts - base < MAX_ATTEMPTS, 409, 'attempts_used',
    'This game has used its two deck writes. Play the classic deck instead.');
  return touch({
    ...r,
    personal: { status: 'generating', cards: [], attempts: attempts + 1, base, day, startedAt: now },
  }, now);
}

/** Stores the finished deck. Ignored if the game started or another generation took over meanwhile. */
export function finishGeneration(r: Room, startedAt: number, result: { cards: PersonalCard[] } | { error: string }, now: number): Room | null {
  const d = r.personal;
  if (r.phase !== 'lobby' || !d || d.startedAt !== startedAt) return null;
  if ('error' in result) return touch({ ...r, personal: { ...d, status: 'failed', cards: [], error: result.error } }, now);
  // Players who withdrew while the deck was being written: drop their cards.
  const consenting = new Set(chartPlayers(r).map(p => p.id));
  const cards = result.cards.filter(c => c.sources.every(id => consenting.has(id)));
  // Charts added or changed while the deck was being written aren't in it.
  const stale = chartsNotInDeck({ ...r, personal: { ...d, cards } }).length > 0;
  return touch({ ...r, personal: { ...d, status: cards.length ? 'ready' : 'failed', cards, stale, error: cards.length ? undefined : 'No cards were left to play.' } }, now);
}
