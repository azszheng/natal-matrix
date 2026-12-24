import { cardById } from '../deck';
import type { Award, Card } from '../types';
import { cardFit, type Fit } from '../personal/fit';
import { chartFeatures, type PersonalCard, type PersonalCardView, type StableChart, type GenerationStatus } from '../personal/types';
import {
  choicesFor, chartsNotInDeck, generationRunning, hostAway, recipientsOf, isConnected, MAX_ATTEMPTS, minVotes, personalCard, targetRounds,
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
  me: {
    id: string; name: string; role: 'player' | 'spectator'; isHost: boolean; removed: boolean; left: boolean;
    /** My chart from the previous game in this room can be reused (with fresh consent). */
    lastChartAvailable: boolean;
    /** The host has been away long enough that I may take over. */
    canClaimHost: boolean;
  };
  players: { id: string; name: string; role: 'player' | 'spectator'; isHost: boolean; active: boolean; connected: boolean; hasChart: boolean }[];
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
    /** Who has voted in this stage (never for whom), so the room knows who it's waiting on. */
    votedIds: string[];
    /** Who may vote in this stage. */
    eligibleIds: string[];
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
  /** After a personalized game: how the group's picks matched real charts. */
  fit: FitSummary | null;
  /** Skipped prompts are not revealed; only their count is shared. */
  serverNow: number;
};

export type PersonalAward = {
  roundId: string; playerId: string; card: PersonalCardView; agreement?: { recipientVotes: number; validVotes: number };
  /** How the card's inspiration fits the recipient's chart (after the game; only if they allow it or it's me). */
  fit?: Fit;
};

export type PlayerFit = {
  /** Cards received that could be compared with this player's chart. */
  scored: number;
  strong: number;
  partial: number;
  /** How many of those would fit (strongly or partly) if cards had been handed out at random. */
  expected: number;
};

export type FitSummary = {
  /** Cards given to the player whose chart inspired them, against chance. Only with 3+ charts. */
  group: { matched: number; total: number; expected: number } | null;
  /** Per player, for me and for players who allow their chart to be shared. */
  players: Record<string, PlayerFit>;
  /** Whose chart inspired each card against who received it. */
  matrix: ConfusionMatrix | null;
  /** True when the grid is hidden to protect a single private chart (see confusionMatrix). */
  matrixWithheld: boolean;
  /** Each voter's votes that went to the card's chart owner, best first (cards with shared sources only). */
  voters: { id: string; right: number; votes: number; chance: number }[];
};

export type ConfusionMatrix = {
  /** Recipients: every voting player, in roster order. */
  columns: string[];
  /** One row per chart, or one merged row for two or more private charts (source null). */
  rows: {
    source: string | null; players?: number; counts: number[]; total: number;
    /** Named rows only. Hit rate: cards from this chart that the group gave to its owner, against chance. */
    hits?: number; expected?: number;
    /** Named rows only. Of the cards this player received, how many came from their own chart. */
    received?: number; receivedOwn?: number;
  }[];
  /** Cards drawn from two charts (counted in both rows) and cards shared after a tie (counted in each column). */
  blended: number;
  shared: number;
};

/** Fewest charts for the group score: with fewer, the total could hint at whose chart a card came from. */
export const GROUP_FIT_MIN_CHARTS = 3;

export type PersonalStatus = {
  status: GenerationStatus;
  size: number;
  cardCount: number;
  /** Players with a chart added (count only; who added one is not listed). */
  chartCount: number;
  attemptsLeft: number;
  stale: boolean;
  /** Players whose chart was added after the deck was started, so it isn't in the deck. */
  notInDeck: string[];
  error?: string;
};

export type RevealView = {
  roundId: string;
  number: number;
  card: Card | PersonalCardView;
  recipientId: string;
  /** Everyone who receives the card: more than one when a tie is shared. */
  recipientIds: string[];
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
    const recipients = recipientsOf(h);
    if (!recipients.length) continue;
    const agreement = r.settings.showVoteTotals && h.validVotes !== undefined && h.recipientVotes !== undefined
      ? { recipientVotes: h.recipientVotes, validVotes: h.validVotes } : undefined;
    const pc = personalCard(r, h.cardId);
    for (const playerId of recipients) {
      if (pc) { personalAwards.push({ roundId: h.id, playerId, card: personalView(r, pc, meId), ...(agreement ? { agreement } : {}) }); continue; }
      const card = cardById(h.cardId);
      if (card) awards.push({ roundId: h.id, playerId, card, ...(agreement ? { agreement } : {}) });
    }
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
      votedIds: round.stage === 'hostTiebreak' ? [] : round.eligible.filter(id => id in round.ballots),
      eligibleIds: round.stage === 'hostTiebreak' ? [] : round.eligible.filter(id => r.players.find(p => p.id === id)?.status === 'active'),
    };
  }

  let reveal: RevealView | null = null;
  const last = r.history[r.history.length - 1];
  if (r.phase === 'reveal' && last?.outcome === 'awarded' && last.recipientId && last.number) {
    reveal = {
      roundId: last.id, number: last.number, recipientId: last.recipientId, recipientIds: recipientsOf(last),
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
    me: {
      id: me.id, name: me.name, role: me.role, isHost: me.id === r.hostId, removed: me.status === 'removed', left: !!me.left,
      lastChartAvailable: !!me.lastChart && !me.personal,
      canClaimHost: me.status === 'active' && me.id !== r.hostId && hostAway(r, now),
    },
    players: r.players.map(p => ({
      id: p.id, name: p.name, role: p.role, isHost: p.id === r.hostId,
      active: p.status === 'active', connected: p.status === 'active' && isConnected(p, now),
      // Who has added a chart (never the chart itself), so the group knows who to wait for.
      hasChart: !!p.personal,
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
    fit: r.phase === 'finished' && r.personal ? fitSummary(r, meId, personalAwards) : null,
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
    attemptsLeft: Math.max(0, MAX_ATTEMPTS - ((d?.attempts ?? 0) - (d?.base ?? 0))),
    stale: !!d?.stale,
    notInDeck: chartsNotInDeck(r),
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
    ...(c.shared ? { shared: c.shared, sharedLine: sharedLine(r, c, meId) } : {}),
  };
}

/** Who shares the placement, naming only the viewer and players who allowed it. */
function sharedLine(r: Room, c: PersonalCard, meId: string) {
  const others = c.sources.filter(id => id !== meId);
  const named = others.map(id => r.players.find(p => p.id === id)).filter(p => p?.personal?.revealSource).map(p => p!.name);
  const unnamed = others.length - named.length;
  const people = [...(c.sources.includes(meId) ? ['You'] : []), ...named];
  if (unnamed > 0) people.push(unnamed === 1 ? (people.length ? 'another player' : 'One player') : `${unnamed} ${people.length ? 'other players' : 'players'}`);
  if (people.length === 1 && unnamed > 1) return `${c.sources.length} players here share ${c.shared}.`;
  const list = people.length > 1 ? `${people.slice(0, -1).join(', ')} and ${people.at(-1)}` : people[0];
  return `${list} ${c.sources.length > 2 ? 'all' : 'both'} have ${c.shared}.`;
}

/** What a visitor without a session may learn: enough to show the join form. */
export function buildLobbyPeek(r: Room) {
  return {
    code: r.code,
    joinable: r.phase !== 'finished' && r.players.filter(p => p.status === 'active').length < r.settings.maxPlayers,
    started: r.phase !== 'lobby',
    finished: r.phase === 'finished',
    playerCount: r.players.filter(p => p.status === 'active').length,
    maxPlayers: r.settings.maxPlayers,
    personal: r.settings.mode === 'personal',
  };
}

/** Scores, for the end of a personalized game, how the group's picks match the real charts. */
function fitSummary(r: Room, meId: string, awards: PersonalAward[]): FitSummary {
  const deck = r.personal!.cards;
  const visible = (id: string) => id === meId || !!r.players.find(p => p.id === id)?.personal?.revealSource;
  const players: Record<string, PlayerFit> = {};
  for (const p of r.players) {
    const chart = p.personal?.chart;
    if (!chart || !visible(p.id)) continue;
    const mine = awards.filter(a => a.playerId === p.id);
    let scored = 0, strong = 0, partial = 0;
    for (const a of mine) {
      const f = cardFit(a.card.inspiration, chart);
      if (!f) continue;
      a.fit = f;
      scored++;
      if (f === 'strong') strong++; else if (f === 'partial') partial++;
    }
    // Chance: the share of the whole deck that would fit this chart.
    const deckFits = deck.map(c => cardFit(c.inspiration, chart)).filter((f): f is Fit => f !== null);
    const rate = deckFits.length ? deckFits.filter(f => f !== 'none').length / deckFits.length : 0;
    players[p.id] = { scored, strong, partial, expected: Math.round(rate * scored * 10) / 10 };
  }

  const charts = r.players.filter(p => p.personal && p.role === 'player').length;
  let group: FitSummary['group'] = null;
  if (charts >= GROUP_FIT_MIN_CHARTS) {
    let matched = 0, expected = 0, total = 0;
    for (const h of r.history) {
      const recipients = recipientsOf(h);
      const c = h.outcome === 'awarded' && recipients.length ? deck.find(x => x.id === h.cardId) : undefined;
      if (!c) continue;
      total++;
      if (recipients.some(id => c.sources.includes(id))) matched++;
      // Chance that random recipients would include a source.
      expected += Math.min(1, (c.sources.length * recipients.length) / Math.max(1, h.eligibleCount ?? 1));
    }
    group = { matched, total, expected: Math.round(expected * 10) / 10 };
  }
  const { matrix, withheld } = confusionMatrix(r, meId);
  const voters = Object.entries(r.accuracy ?? {})
    .filter(([, a]) => a.votes > 0)
    .map(([id, a]) => ({ id, right: a.right, votes: a.votes, chance: Math.round(a.chance * 10) / 10 }))
    .sort((a, b) => b.right / b.votes - a.right / a.votes || b.votes - a.votes);
  return { group, players, matrix, matrixWithheld: withheld, voters };
}

/**
 * Rows are the charts that inspired cards, columns the players who received
 * them; the diagonal is the group giving a card to its chart's owner.
 *
 * Privacy: a row says whose chart a card came from, so a chart is named only
 * for its owner or if they allowed it. Private charts are merged into one
 * row, and only when there are at least two of them: since everyone saw who
 * received each card, a single private row could be worked out by
 * subtracting the named rows from those totals. With exactly one private
 * chart the grid is withheld from everyone but its owner.
 */
function confusionMatrix(r: Room, meId: string): { matrix: ConfusionMatrix | null; withheld: boolean } {
  const deck = r.personal?.cards ?? [];
  const rounds = r.history
    .map(h => ({ h, c: h.outcome === 'awarded' ? deck.find(x => x.id === h.cardId) : undefined, to: recipientsOf(h) }))
    .filter((x): x is { h: typeof x.h; c: PersonalCard; to: string[] } => !!x.c && x.to.length > 0);
  if (!rounds.length) return { matrix: null, withheld: false };

  const received = new Set(rounds.flatMap(x => x.to));
  const columns = r.players.filter(p => p.role === 'player' && (p.status === 'active' || received.has(p.id))).map(p => p.id);
  const sources = r.players.filter(p => rounds.some(x => x.c.sources.includes(p.id))).map(p => p.id);
  const shown = (id: string) => id === meId || !!r.players.find(p => p.id === id)?.personal?.revealSource;
  const hidden = sources.filter(id => !shown(id));
  if (hidden.length === 1 && hidden[0] !== meId) return { matrix: null, withheld: true };

  const row = (ids: string[]) => {
    const counts = columns.map(() => 0);
    let total = 0;
    for (const { c, to } of rounds) {
      if (!c.sources.some(id => ids.includes(id))) continue;
      total++;
      for (const id of to) { const i = columns.indexOf(id); if (i >= 0) counts[i]++; }
    }
    return { counts, total };
  };
  const stats = (id: string) => {
    const mine = rounds.filter(x => x.c.sources.includes(id));
    const got = rounds.filter(x => x.to.includes(id));
    return {
      hits: mine.filter(x => x.to.includes(id)).length,
      // Chance that a card lands on its owner if each award went to a random eligible voter.
      expected: Math.round(mine.reduce((n, x) => n + Math.min(1, x.to.length / Math.max(1, x.h.eligibleCount ?? 1)), 0) * 10) / 10,
      received: got.length,
      receivedOwn: got.filter(x => x.c.sources.includes(id)).length,
    };
  };
  const rows: ConfusionMatrix['rows'] = sources.filter(shown).map(id => ({ source: id, ...row([id]), ...stats(id) }));
  if (hidden.length >= 2) rows.push({ source: null, players: hidden.length, ...row(hidden) });
  return {
    matrix: {
      columns, rows,
      blended: rounds.filter(x => x.c.sources.length > 1).length,
      shared: rounds.filter(x => x.to.length > 1).length,
    },
    withheld: false,
  };
}