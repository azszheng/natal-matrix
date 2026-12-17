import { cardById } from '../deck';
import type { Award, Card } from '../types';
import { choicesFor, isConnected, minVotes, targetRounds, type DecidedBy, type Phase, type Room, type RoomSettings } from './engine';

// The only shape of a room that ever leaves the server. It is built per
// requester and never includes: ballots (anyone's, the host's included), who
// voted for whom, the shuffled order, or any card's sign/trait/polarity before
// that card is revealed.

export type PublicCard = Pick<Card, 'id' | 'prompt'>;

export type RoomView = {
  code: string;
  version: number;
  phase: Phase;
  paused: boolean;
  settings: RoomSettings;
  me: { id: string; name: string; role: 'player' | 'spectator'; isHost: boolean; removed: boolean };
  players: { id: string; name: string; role: 'player' | 'spectator'; isHost: boolean; active: boolean; connected: boolean }[];
  progress: { round: number; target: number; awarded: number; skipped: number; remaining: number };
  /** The open card: its prompt only. */
  live: null | {
    roundId: string;
    stage: 'voting' | 'runoff' | 'hostTiebreak';
    card: PublicCard;
    choices: string[];        // whom I may vote for (empty if I'm not voting)
    candidates: string[];     // everyone on the ballot in this stage
    eligibleCount: number;
    votesCast: number;        // a count only, never choices
    iCanVote: boolean;
    iHaveVoted: boolean;
    minVotes: number;
    waitingOnConnected: number;
  };
  /** The most recent finished card, shown on the reveal screen. */
  reveal: null | RevealView;
  /** Every awarded card so far, for scores and profiles. */
  awards: Award[];
  /** Skipped prompts are not revealed; only their count is shared. */
  serverNow: number;
};

export type RevealView = {
  roundId: string;
  number: number;
  card: Card;
  recipientId: string;
  decidedBy: DecidedBy;
  validVotes?: number;
  eligibleCount?: number;
  abstentions?: number;
  totals?: Record<string, number>;
};

export function buildView(r: Room, version: number, meId: string, now: number): RoomView {
  const me = r.players.find(p => p.id === meId)!;
  const round = r.round;
  const awardedRounds = r.history.filter(h => h.outcome === 'awarded');
  const awards: Award[] = awardedRounds.flatMap(h => {
    const card = cardById(h.cardId);
    if (!card || !h.recipientId) return [];
    const agreement = r.settings.showVoteTotals && h.validVotes !== undefined && h.recipientVotes !== undefined
      ? { recipientVotes: h.recipientVotes, validVotes: h.validVotes } : undefined;
    return [{ roundId: h.id, playerId: h.recipientId, card, ...(agreement ? { agreement } : {}) }];
  });

  let live: RoomView['live'] = null;
  if (round) {
    const card = cardById(round.cardId)!;
    const iCanVote = round.stage !== 'hostTiebreak' && round.eligible.includes(meId) && me.status === 'active';
    const votesCast = Object.keys(round.ballots).length;
    live = {
      roundId: round.id,
      stage: round.stage,
      card: { id: card.id, prompt: card.prompt },
      choices: iCanVote ? choicesFor(r, meId) : [],
      candidates: round.candidates,
      eligibleCount: round.eligible.length,
      votesCast: round.stage === 'hostTiebreak' ? 0 : votesCast,
      iCanVote,
      iHaveVoted: meId in round.ballots,
      minVotes: minVotes(round),
      waitingOnConnected: round.eligible.filter(id => {
        const p = r.players.find(x => x.id === id);
        return p && p.status === 'active' && isConnected(p, now) && !(id in round.ballots);
      }).length,
    };
  }

  let reveal: RevealView | null = null;
  const last = r.history[r.history.length - 1];
  if (r.phase === 'reveal' && last?.outcome === 'awarded' && last.recipientId && last.number) {
    reveal = {
      roundId: last.id, number: last.number, card: cardById(last.cardId)!, recipientId: last.recipientId,
      decidedBy: last.decidedBy!,
      ...(last.validVotes !== undefined ? { validVotes: last.validVotes, eligibleCount: last.eligibleCount, abstentions: (last.eligibleCount ?? 0) - last.validVotes } : {}),
      ...(r.settings.showVoteTotals && last.totals ? { totals: last.totals } : {}),
    };
  }

  const target = targetRounds(r);
  return {
    code: r.code,
    version,
    phase: r.phase,
    paused: r.paused,
    settings: r.settings,
    me: { id: me.id, name: me.name, role: me.role, isHost: me.id === r.hostId, removed: me.status === 'removed' },
    players: r.players.map(p => ({
      id: p.id, name: p.name, role: p.role, isHost: p.id === r.hostId,
      active: p.status === 'active', connected: p.status === 'active' && isConnected(p, now),
    })),
    progress: {
      round: Math.min(awardedRounds.length + (r.phase === 'reveal' ? 0 : 1), Math.max(target, 1)),
      target,
      awarded: awardedRounds.length,
      skipped: r.history.length - awardedRounds.length,
      remaining: r.order.length - r.cursor,
    },
    live,
    reveal,
    awards,
    serverNow: now,
  };
}

/** What a visitor without a session may learn: enough to show the join form. */
export function buildLobbyPeek(r: Room) {
  return {
    code: r.code,
    joinable: r.phase === 'lobby' && r.players.filter(p => p.status === 'active').length < r.settings.maxPlayers,
    started: r.phase !== 'lobby',
    playerCount: r.players.filter(p => p.status === 'active').length,
    maxPlayers: r.settings.maxPlayers,
  };
}
