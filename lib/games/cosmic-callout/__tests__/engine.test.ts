import { MIN_PLAYERS } from '../types';
import { describe, it, expect } from 'vitest';
import {
  castVote, claimHost, closeVoting, createRoom, endGame, GameError, HOST_AWAY_MS, hostTiebreak, joinRoom, leaveRoom, makeHost,
  markSeen, nextCard, playAgain, removePlayer, resetVotes, setPaused, skipCard, startGame, updateSettings, type Room,
} from '../room/engine';
import { buildView } from '../room/view';
import { cardById } from '../deck';

let t = 1_000_000;
const now = () => (t += 1000);
const rng = (() => { let s = 11; return () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32); })();

function lobby(n = 4, settings = {}): Room {
  let r = createRoom({ code: 'ABCDEF', hostName: 'Host', hostTokenHash: 'h1', settings, now: now() });
  for (let i = 2; i <= n; i++) r = joinRoom(r, `P${i}`, `h${i}`, now()).room;
  return r;
}
const started = (n = 4, settings = {}) => startGame(lobby(n, settings), 'p1', now(), rng);
const code = (f: () => unknown) => { try { f(); } catch (e) { return (e as GameError).code; } return 'ok'; };

describe('lobby', () => {
  it('rejects duplicate names case-insensitively; late joiners vote from the next card; no joining a finished game', () => {
    const r = lobby(3);
    expect(code(() => joinRoom(r, 'p2', 'x', now()))).toBe('name_taken');
    expect(code(() => joinRoom(r, 'Bad<name>', 'x', now()))).toBe('bad_name');
    const s = startGame(r, 'p1', now(), rng);
    const j = joinRoom(s, 'Late', 'x', now());
    expect(j.room.round!.eligible).not.toContain(j.playerId);
    expect(buildView(j.room, 1, j.playerId, now()).live!.iCanVote).toBe(false);
    let v = j.room;
    for (const p of ['p1', 'p2', 'p3']) v = castVote(v, p, 'p2', now());
    v = nextCard(v, 'p1', now());
    expect(v.round!.eligible).toContain(j.playerId);
    expect(code(() => joinRoom(endGame(v, 'p1', now()), 'Later', 'y', now()))).toBe('finished');
  });

  it('shows who has voted, never for whom', () => {
    let s = started(3);
    s = castVote(s, 'p2', 'p3', now());
    const live = buildView(s, 1, 'p1', now()).live!;
    expect(live.votedIds).toEqual(['p2']);
    expect(live.eligibleIds).toEqual(['p1', 'p2', 'p3']);
    expect(JSON.stringify(live)).not.toContain('"p2":"p3"');
  });

  it('plays again in the same room with the same players', () => {
    let s = started(3);
    s = removePlayer(castVote(castVote(castVote(s, 'p1', 'p2', now()), 'p2', 'p2', now()), 'p3', 'p2', now()), 'p1', 'p3', now());
    expect(code(() => playAgain(s, 'p1', now()))).toBe('not_finished');
    s = endGame(s, 'p1', now());
    expect(code(() => playAgain(s, 'p2', now()))).toBe('not_host');
    const again = playAgain(s, 'p1', now());
    expect(again).toMatchObject({ phase: 'lobby', history: [], round: null, cursor: 0, order: [] });
    expect(again.players.map(p => p.id)).toEqual(['p1', 'p2']); // the removed player's name is free again
    expect(startGame(again, 'p1', now(), rng).phase).toBe('voting');
  });

  it('lets guests leave and hands over the host role', () => {
    const r = lobby(3);
    expect(code(() => leaveRoom(r, 'p1', now()))).toBe('host_cannot_leave');
    expect(leaveRoom(r, 'p3', now()).players.map(p => p.id)).toEqual(['p1', 'p2']);
    // Leaving mid-vote counts as no longer waiting on them.
    let s = started(3);
    s = castVote(castVote(s, 'p1', 'p2', now()), 'p2', 'p1', now());
    s = leaveRoom(s, 'p3', now());
    expect(s.players.find(p => p.id === 'p3')).toMatchObject({ status: 'removed', left: true });

    const h = makeHost(r, 'p1', 'p2', now());
    expect(h.hostId).toBe('p2');
    expect(code(() => makeHost(h, 'p1', 'p3', now()))).toBe('not_host');
    // Taking over needs the host to have been away.
    expect(code(() => claimHost(r, 'p2', r.updatedAt + 1000))).toBe('host_here');
    expect(claimHost(r, 'p2', r.players[0].lastSeenAt + HOST_AWAY_MS + 1).hostId).toBe('p2');
  });

  it('needs the minimum voting players and host rights to start', () => {
    expect(code(() => startGame(lobby(MIN_PLAYERS - 1), 'p1', now(), rng))).toBe('too_few');
    expect(code(() => startGame(lobby(MIN_PLAYERS), 'p2', now(), rng))).toBe('not_host');
    const spectating = updateSettings(lobby(MIN_PLAYERS), 'p1', { hostRole: 'spectator' }, now());
    expect(code(() => startGame(spectating, 'p1', now(), rng))).toBe('too_few');
  });

  it('enforces the player limit', () => {
    let r = updateSettings(lobby(3), 'p1', { maxPlayers: 3 }, now());
    expect(code(() => joinRoom(r, 'Extra', 'x', now()))).toBe('full');
    r = removePlayer(r, 'p1', 'p3', now());
    expect(joinRoom(r, 'P3', 'x', now()).room.players).toHaveLength(3); // freed name
  });
});

describe('voting', () => {
  it('accepts one ballot per voter and validates candidates', () => {
    let r = started(4, { allowSelfVote: false });
    expect(code(() => castVote(r, 'p2', 'p2', now()))).toBe('bad_candidate');
    expect(code(() => castVote(r, 'p2', 'p99', now()))).toBe('bad_candidate');
    expect(code(() => castVote(r, 'p9', 'p1', now()))).toBe('not_eligible');
    r = castVote(r, 'p2', 'p1', now());
    expect(code(() => castVote(r, 'p2', 'p3', now()))).toBe('already_voted');
  });

  it('tallies automatically when everyone connected has voted, and awards exactly once', () => {
    let r = started(4);
    for (const v of ['p1', 'p2', 'p3']) r = castVote(r, v, 'p4', now());
    expect(r.phase).toBe('voting');
    r = castVote(r, 'p4', 'p2', now());
    expect(r.phase).toBe('reveal');
    expect(r.round).toBeNull(); // raw ballots are gone
    const last = r.history.at(-1)!;
    expect(last).toMatchObject({ outcome: 'awarded', recipientId: 'p4', validVotes: 4, recipientVotes: 3 });
    expect(last.totals).toBeUndefined(); // totals hidden unless enabled
    expect(code(() => closeVoting(r, 'p1', now()))).toBe('not_voting');
    expect(code(() => castVote(r, 'p3', 'p4', now()))).toBe('not_voting');
    expect(r.history.filter(h => h.outcome === 'awarded')).toHaveLength(1);
  });

  it('counts disconnected players as abstentions and lets the host close with enough votes', () => {
    let r = started(4);
    t += 60_000; // everyone goes quiet
    r = markSeen(r, 'p1', now())!;
    r = markSeen(r, 'p2', now())!;
    r = castVote(r, 'p1', 'p3', now());
    expect(code(() => closeVoting(r, 'p1', now()))).toBe('too_few_votes');
    r = castVote(r, 'p2', 'p3', now()); // all connected voted, minimum met
    expect(r.phase).toBe('reveal');
    const v = buildView(r, 9, 'p1', now());
    expect(v.reveal).toMatchObject({ validVotes: 2, eligibleCount: 4, abstentions: 2 });
  });

  it('shares the card on a tie and reveals it straight away', () => {
    let r = started(4);
    r = castVote(r, 'p1', 'p2', now());
    r = castVote(r, 'p2', 'p3', now());
    r = castVote(r, 'p3', 'p2', now());
    r = castVote(r, 'p4', 'p3', now());
    expect(r.phase).toBe('reveal');
    expect(r.history.at(-1)).toMatchObject({ decidedBy: 'tie', recipientIds: ['p2', 'p3'], validVotes: 4, recipientVotes: 2 });
    const v = buildView(r, 9, 'p1', now());
    expect(v.reveal).toMatchObject({ recipientIds: ['p2', 'p3'], decidedBy: 'tie' });
    expect(v.awards.map(a => a.playerId)).toEqual(['p2', 'p3']);
    expect(v.progress.awarded).toBe(1);
  });

  it('still finishes a room that was already in a runoff or host tiebreak', () => {
    let r = started(4);
    r = { ...r, phase: 'runoff', round: { ...r.round!, stage: 'runoff', candidates: ['p2', 'p3'], ballots: {} } };
    for (const [v, c] of [['p1', 'p2'], ['p2', 'p3'], ['p3', 'p2'], ['p4', 'p3']]) r = castVote(r, v, c, now());
    expect(r.history.at(-1)).toMatchObject({ decidedBy: 'tie', recipientIds: ['p2', 'p3'] });
    let h = started(4);
    h = { ...h, phase: 'hostTiebreak', round: { ...h.round!, stage: 'hostTiebreak', candidates: ['p2', 'p3'], ballots: {} } };
    expect(code(() => hostTiebreak(h, 'p2', 'p2', now()))).toBe('not_host');
    h = hostTiebreak(h, 'p1', 'p3', now());
    expect(h.history.at(-1)).toMatchObject({ recipientId: 'p3', decidedBy: 'host' });
  });

  it('keeps vote totals only when the room shows them', () => {
    let r = started(3, { showVoteTotals: true });
    for (const v of ['p1', 'p2', 'p3']) r = castVote(r, v, 'p2', now());
    expect(r.history.at(-1)!.totals).toEqual({ p1: 0, p2: 3, p3: 0 });
  });

  it('pauses, resets ballots, skips and ends', () => {
    let r = started(3);
    r = setPaused(r, 'p1', true, now());
    expect(code(() => castVote(r, 'p2', 'p1', now()))).toBe('paused');
    r = setPaused(r, 'p1', false, now());
    r = castVote(r, 'p2', 'p1', now());
    r = resetVotes(r, 'p1', now());
    expect(r.round!.ballots).toEqual({});
    const card = r.round!.cardId;
    r = skipCard(r, 'p1', now());
    expect(r.phase).toBe('voting');
    expect(r.round!.cardId).not.toBe(card);
    expect(r.history.at(-1)).toMatchObject({ outcome: 'skipped', number: null });
    r = endGame(r, 'p1', now());
    expect(r.phase).toBe('finished');
  });

  it('removes a guest between rounds without touching their past awards', () => {
    let r = started(4);
    for (const v of ['p1', 'p2', 'p3', 'p4']) r = castVote(r, v, 'p4', now());
    expect(code(() => removePlayer(startGame(lobby(4), 'p1', now(), rng), 'p1', 'p4', now()))).toBe('mid_round');
    r = removePlayer(r, 'p1', 'p4', now());
    r = nextCard(r, 'p1', now());
    expect(r.round!.eligible).not.toContain('p4');
    expect(r.round!.candidates).not.toContain('p4');
    expect(buildView(r, 1, 'p1', now()).awards[0].playerId).toBe('p4');
  });

  it('ends when the round target is reached, with skipped cards counted separately', () => {
    let r = started(3, { rounds: 12 });
    r = skipCard(r, 'p1', now());
    for (let i = 0; i < 12; i++) {
      for (const v of ['p1', 'p2', 'p3']) r = markSeen(r, v, now(), 0) ?? r; // clients keep polling
      for (const v of ['p1', 'p2', 'p3']) r = castVote(r, v, 'p1', now());
      r = nextCard(r, 'p1', now());
    }
    expect(r.phase).toBe('finished');
    const v = buildView(r, 1, 'p2', now());
    expect(v.progress).toMatchObject({ awarded: 12, skipped: 1 });
    const ids = r.history.map(h => h.cardId);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('what a player can see', () => {
  it('never exposes ballots, the deck order, or a card’s meaning before reveal', () => {
    let r = started(4);
    r = castVote(r, 'p2', 'p3', now());
    for (const viewer of ['p1', 'p2', 'p3']) {
      const json = JSON.stringify(buildView(r, 3, viewer, now()));
      const card = cardById(r.round!.cardId)!;
      expect(json).toContain(card.prompt);
      expect(json).not.toContain(card.trait);
      expect(json).not.toContain('"sign"');
      expect(json).not.toContain('ballots');
      expect(json).not.toContain('tokenHash');
      expect(json).not.toContain(r.order[1]); // no future card IDs
    }
    const v = buildView(r, 3, 'p2', now());
    expect(v.live).toMatchObject({ votesCast: 1, iHaveVoted: true });
    expect(buildView(r, 3, 'p1', now()).live!.iHaveVoted).toBe(false); // host sees the count only
  });
});
