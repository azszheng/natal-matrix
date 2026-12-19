import { cardById } from '../deck';
import type { Award, Card } from '../types';
import { chartFeatures, type PersonalCard, type PersonalCardView, type StableChart, type GenerationStatus } from '../personal/types';
import {
  choicesFor, generationRunning, isConnected, MAX_ATTEMPTS, minVotes, personalCard, targetRounds,
  type DecidedBy, type Phase, type Room, type RoomSettings,
} from './engine';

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
  /** Every awarded classic card so far, for scores and profiles. */
  awards: Award[];
  /** Every awarded personalized card so far (a game uses one deck or the other). */
  personalAwards: PersonalAward[];
  /** Personalized deck status (no card content before play). */
  personal: PersonalStatus | null;
  /** My own chart, as only I see it. */
  myChart: null | { chart: StableChart; revealSource: boolean };
  /** After the game: rounds where I voted for myself (only ever my own). */
  mySelfVotes: string[];
  /** After the game: the chart themes of players who agreed to share them, for profiles. */
  sharedCharts: Record<string, string[]>;
  /** Skipped prompts are not revealed; only their count is shared. */
  serverNow: number;
};

export type PersonalAward = { roundId: string; playerId: string; card: PersonalCardView; agreement?: { recipientVotes: number; validVotes: number } };

export type PersonalStatus = {
  status: GenerationStatus;
  size: number;
  cardCount: number;
  /** Players with a chart added (count only; who added one is not listed). */
  chartCount: number;
  attemptsLeft: number;
  stale: boolean;
  error?: string;
};

export type RevealView = {
  roundId: string;
  number: number;
  card: Card | PersonalCardView;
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
  const awards: Award[] = [];
  const personalAwards: PersonalAward[] = [];
  for (const h of awardedRounds) {
    if (!h.recipientId) continue;
    const agreement = r.settings.showVoteTotals && h.validVotes !== undefined && h.recipientVotes !== undefined
      ? { recipientVotes: h.recipientVotes, validVotes: h.validVotes } : undefined;
    const pc = personalCard(r, h.cardId);
    if (pc) { personalAwards.push({ roundId: h.id, playerId: h.recipientId, card: personalView(r, pc, meId), ...(agreement ? { agreement } : {}) }); continue; }
    const card = cardById(h.cardId);
    if (card) awards.push({ roundId: h.id, playerId: h.recipientId, card, ...(agreement ? { agreement } : {}) });
  }

  let live: RoomView['live'] = null;
  if (round) {
    const card = personalCard(r, round.cardId) ?? cardById(round.cardId)!;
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
      roundId: last.id, number: last.number, recipientId: last.recipientId,
      card: (() => { const pc = personalCard(r, last.cardId); return pc ? personalView(r, pc, meId) : cardById(last.cardId)!; })(),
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
    personalAwards,
    personal: r.settings.mode === 'personal' || r.personal ? personalStatus(r, now) : null,
    myChart: me.personal ? { chart: me.personal.chart, revealSource: me.personal.revealSource } : null,
    mySelfVotes: r.phase === 'finished' ? r.history.filter(h => h.selfVoters?.includes(meId)).map(h => h.id) : [],
    sharedCharts: r.phase === 'finished'
      ? Object.fromEntries(r.players.filter(p => p.personal?.revealSource).map(p => [p.id, chartFeatures(p.personal!.chart)]))
      : {},
    serverNow: now,
  };
}

function personalStatus(r: Room, now: number): PersonalStatus {
  const d = r.personal;
  const running = d ? generationRunning(r, now) : false;
  const status: GenerationStatus = !d ? 'idle' : d.status === 'generating' && !running ? 'failed' : d.status;
  return {
    status,
    size: r.settings.personalSize ?? 24,
    cardCount: d?.cards.length ?? 0,
    chartCount: r.players.filter(p => p.status === 'active' && p.role === 'player' && p.personal).length,
    attemptsLeft: Math.max(0, MAX_ATTEMPTS - (d?.attempts ?? 0)),
    stale: !!d?.stale,
    ...(status === 'failed' ? { error: d?.status === 'generating' ? 'Writing the deck took too long.' : d?.error } : {}),
  };
}

/**
 * A revealed personalized card. Sources are named only if they agreed; the
 * requester is told when a card came from their own chart.
 */
function personalView(r: Room, c: PersonalCard, meId: string): PersonalCardView {
  const sources = c.sources.map(id => r.players.find(p => p.id === id));
  const named = sources.filter(p => p?.personal?.revealSource).map(p => p!.id);
  return {
    kind: 'personal', id: c.id, prompt: c.prompt, trait: c.trait, polarity: c.polarity,
    inspiration: c.inspiration, explanation: c.explanation,
    namedSources: named,
    unnamedSources: c.sources.length - named.length,
    ...(c.sources.includes(meId) ? { fromMyChart: true } : {}),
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
