import { cardsFor } from '../deck';
import { cleanName, isGameOver, roundTarget, sameName, shuffleDeck, type Rng } from '../rules';
import { MAX_PLAYERS, MIN_PLAYERS, NAME_MAX, type DeckChoice, type RoundsChoice } from '../types';

// Server-authoritative state machine for a private multiplayer room.
//
//   lobby → voting → (runoff → (hostTiebreak)) → reveal → voting … → finished
//
// Every function here is pure: (room, input, now, rng) → new room, or a thrown
// GameError. Ballots live only in `round.ballots`, which never leaves the
// server (see view.ts) and is deleted when a round is finalised; only the
// aggregates needed afterwards are kept.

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
};

export type RoomPlayer = {
  id: string;
  name: string;
  tokenHash: string;
  role: 'player' | 'spectator';
  status: 'active' | 'removed';
  joinedAt: number;
  lastSeenAt: number;
};

export type DecidedBy = 'vote' | 'runoff' | 'host';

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
  recipientId?: string;
  decidedBy?: DecidedBy;
  /** Valid votes in the deciding vote, and how many chose the recipient. */
  validVotes?: number;
  recipientVotes?: number;
  eligibleCount?: number;
  /** Per-candidate totals, kept only when the room shows vote totals. */
  totals?: Record<string, number>;
  finishedAt: number;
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
  createdAt: number;
  updatedAt: number;
  nextId: number;
};

export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
/** A player counts as connected if their client checked in this recently. */
export const CONNECTED_MS = 20_000;

export const DEFAULT_SETTINGS: RoomSettings = {
  deck: 'full', rounds: 24, allowSelfVote: true, showVoteTotals: false, hostRole: 'player', maxPlayers: MAX_PLAYERS,
};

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
  return s;
}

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
  need(r.phase === 'lobby', 409, 'started', 'This game has already started, so new players can’t join. Ask the host to start a new room.');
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
  const order = shuffleDeck(cardsFor(r.settings.deck), r.settings.deck, rng);
  return openNextRound({ ...r, order, cursor: 0, history: [] }, now);
}

// ── Rounds ──────────────────────────────────────────────────────────────────

function awardedCount(r: Room) {
  return r.history.filter(h => h.outcome === 'awarded').length;
}

export function targetRounds(r: Room) {
  return roundTarget(r.settings.rounds, r.order.length);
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
    return finalize(r, leaders[0], round.stage === 'runoff' ? 'runoff' : 'vote', { validVotes, totals }, now);
  }
  if (round.stage === 'voting') {
    // Quick private runoff between the tied players; ballots start fresh.
    const runoff: LiveRound = { ...round, stage: 'runoff', candidates: leaders, ballots: {}, firstTie: leaders, openedAt: now };
    return touch({ ...r, phase: 'runoff', round: runoff }, now);
  }
  // The runoff tied too: the host chooses among the tied players.
  const tiebreak: LiveRound = { ...round, stage: 'hostTiebreak', candidates: leaders, ballots: {}, openedAt: now };
  return touch({ ...r, phase: 'hostTiebreak', round: tiebreak }, now);
}

export function hostTiebreak(r: Room, actorId: string, candidateId: unknown, now: number): Room {
  requireHost(r, actorId);
  need(r.phase === 'hostTiebreak' && r.round, 409, 'not_tiebreak', 'There is no tie to break.');
  need(typeof candidateId === 'string' && r.round.candidates.includes(candidateId), 400, 'bad_candidate', 'Choose one of the tied players.');
  return finalize(r, candidateId, 'host', { validVotes: 0, totals: {} }, now);
}

/**
 * Awards the current card exactly once. Called only from states where
 * `r.round` is live, and it clears `r.round`, so a retried or concurrent
 * request (rejected by the store's version check) can never award twice.
 */
function finalize(r: Room, recipientId: string, decidedBy: DecidedBy, t: { validVotes: number; totals: Record<string, number> }, now: number): Room {
  const round = r.round!;
  const done: FinishedRound = {
    id: round.id, number: round.number, cardId: round.cardId, outcome: 'awarded', recipientId, decidedBy,
    eligibleCount: round.eligible.length, finishedAt: now,
    ...(decidedBy === 'host' ? {} : { validVotes: t.validVotes, recipientVotes: t.totals[recipientId] ?? 0 }),
    ...(r.settings.showVoteTotals && decidedBy !== 'host' ? { totals: t.totals } : {}),
  };
  // Raw ballots are dropped here: only the aggregates above survive.
  return touch({ ...r, phase: 'reveal', round: null, history: [...r.history, done], cursor: r.cursor + 1 }, now);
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
  const players = r.phase === 'lobby'
    ? r.players.filter(p => p.id !== targetId) // nothing recorded yet: free the name
    : r.players.map(p => (p.id === targetId ? { ...p, status: 'removed' as const, tokenHash: '' } : p));
  return touch({ ...r, players }, now);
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
