import { describe, expect, it } from 'vitest';
import {
  beginGeneration, castVote, createRoom, finishGeneration, GameError, joinRoom, MAX_ATTEMPTS, nextCard,
  endGame, playAgain, removeChart, removePlayer, reuseChart, setChart, setRevealConsent, startGame, updateSettings, type Room,
} from '../room/engine';
import { buildView } from '../room/view';
import { memoryStore } from '../room/store';
import type { PersonalCard, StableChart } from '../personal/types';

let t = 5_000_000;
const now = () => (t += 1000);
const rng = (() => { let s = 3; return () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32); })();
const code = (f: () => unknown) => { try { f(); } catch (e) { return (e as GameError).code; } return 'ok'; };

const chart = (sun: string): StableChart => ({
  completeness: 'date', placements: [`Sun in ${sun}`], aspects: [], patterns: [], angles: [], houses: [], excluded: [],
});
const card = (i: number, sources: string[], polarity: 'light' | 'shadow' = i % 2 ? 'light' : 'shadow'): PersonalCard => ({
  id: `ai${String(i).padStart(2, '0')}`, prompt: `Who is most likely to do thing ${i}?`, trait: `Trait ${i}`, polarity,
  inspiration: ['Sun in Leo'], explanation: 'Because.', sources,
});

function lobby(): Room {
  let r = createRoom({ code: 'ABCDEF', hostName: 'Host', hostTokenHash: 'h1', settings: { mode: 'personal', personalSize: 24 }, now: now() });
  r = joinRoom(r, 'Bea', 'h2', now()).room;
  r = joinRoom(r, 'Cy', 'h3', now()).room;
  r = setChart(r, 'p1', chart('Leo'), true, now());
  r = setChart(r, 'p2', chart('Pisces'), false, now());
  return r;
}

function ready(): Room {
  const r = beginGeneration(lobby(), 'p1', '2026-12-18', now());
  const cards = [card(1, ['p1']), card(2, ['p2']), card(3, ['p1', 'p2']), card(4, ['p2'])];
  return finishGeneration(r, r.personal!.startedAt!, { cards }, now())!;
}

describe('personalized deck in a room', () => {
  it('only the host generates, in the lobby, in personal mode, with a chart added', () => {
    expect(code(() => beginGeneration(lobby(), 'p2', 'd', now()))).toBe('not_host');
    expect(code(() => beginGeneration(updateSettings(lobby(), 'p1', { mode: 'classic' }, now()), 'p1', 'd', now()))).toBe('classic_mode');
    let bare = createRoom({ code: 'ABCDEF', hostName: 'Host', hostTokenHash: 'h1', settings: { mode: 'personal' }, now: now() });
    bare = joinRoom(bare, 'Bea', 'h2', now()).room;
    expect(code(() => beginGeneration(bare, 'p1', 'd', now()))).toBe('no_charts');
  });

  it('allows one generation at a time and a limited number per room', () => {
    let r = beginGeneration(lobby(), 'p1', 'd', now());
    expect(code(() => beginGeneration(r, 'p1', 'd', now()))).toBe('generating');
    r = finishGeneration(r, r.personal!.startedAt!, { error: 'x' }, now())!;
    expect(r.personal!.status).toBe('failed');
    for (let i = 1; i < MAX_ATTEMPTS; i++) {
      r = beginGeneration(r, 'p1', 'd', now());
      r = finishGeneration(r, r.personal!.startedAt!, { error: 'x' }, now())!;
    }
    expect(code(() => beginGeneration(r, 'p1', 'd', now()))).toBe('attempts_used');
  });

  it('ignores a finished generation that a newer one replaced', () => {
    const r = beginGeneration(lobby(), 'p1', 'd', now());
    expect(finishGeneration(r, r.personal!.startedAt! - 1, { cards: [card(1, ['p1'])] }, now())).toBeNull();
  });

  it('cannot start a personal game without a ready deck', () => {
    expect(code(() => startGame(lobby(), 'p1', now(), rng))).toBe('no_personal_deck');
  });

  it('withdrawing consent deletes the chart and every card written from it', () => {
    const r = removeChart(ready(), 'p2', now());
    expect(r.players.find(p => p.id === 'p2')!.personal).toBeUndefined();
    expect(r.personal!.cards.map(c => c.id)).toEqual(['ai01']);
    expect(r.personal!.stale).toBe(true);
    // Removing a player in the lobby does the same.
    const gone = removePlayer(ready(), 'p1', 'p2', now());
    expect(gone.personal!.cards.every(c => !c.sources.includes('p2'))).toBe(true);
  });

  it('drops cards from a player who withdrew while the deck was being written', () => {
    let r = beginGeneration(lobby(), 'p1', 'd', now());
    r = removeChart(r, 'p2', now());
    r = finishGeneration(r, r.personal!.startedAt!, { cards: [card(1, ['p1']), card(2, ['p2'])] }, now())!;
    expect(r.personal!.cards.map(c => c.id)).toEqual(['ai01']);
  });

  it('flags a chart added while the deck was being written, until the deck is rewritten', () => {
    let r = beginGeneration(lobby(), 'p1', 'd', now());
    r = setChart(r, 'p3', chart('Aries'), false, now()); // Cy adds a chart mid-generation
    r = finishGeneration(r, r.personal!.startedAt!, { cards: [card(1, ['p1']), card(2, ['p2'])] }, now())!;
    expect(r.personal).toMatchObject({ status: 'ready', stale: true });
    expect(buildView(r, 1, 'p1', now()).personal!.notInDeck).toEqual(['p3']);
    expect(buildView(r, 1, 'p1', now()).players.find(p => p.id === 'p3')!.hasChart).toBe(true);
    r = beginGeneration(r, 'p1', 'd', now());
    r = finishGeneration(r, r.personal!.startedAt!, { cards: [card(1, ['p1']), card(2, ['p2']), card(3, ['p3'])] }, now())!;
    expect(r.personal).toMatchObject({ status: 'ready', stale: false });
    expect(buildView(r, 1, 'p1', now()).personal!.notInDeck).toEqual([]);
  });

  it('never shows card content, sources or charts of others before the reveal', () => {
    const r = ready();
    const lobbyView = buildView(r, 1, 'p3', now());
    const json = JSON.stringify(lobbyView);
    expect(json).not.toMatch(/Who is most likely|Pisces|Leo|Trait/);
    expect(lobbyView.personal).toMatchObject({ status: 'ready', cardCount: 4, chartCount: 2 });
    expect(lobbyView.myChart).toBeNull();
    expect(buildView(r, 1, 'p2', now()).myChart?.chart.placements).toEqual(['Sun in Pisces']);

    const s = startGame(r, 'p1', now(), rng);
    const voting = JSON.stringify(buildView(s, 2, 'p3', now()));
    expect(voting).toMatch(/Who is most likely/);
    expect(voting).not.toMatch(/Trait|Because|Sun in|sources|fromMyChart/);
  });

  it('reveals the trait and inspiration, names only consenting sources, and tells the source privately', () => {
    let s = startGame(ready(), 'p1', now(), rng);
    // Play until the shared card (p1 + p2) comes up.
    while (s.round!.cardId !== 'ai03') {
      s = castVote(castVote(castVote(s, 'p1', 'p3', now()), 'p2', 'p3', now()), 'p3', 'p3', now());
      s = nextCard(s, 'p1', now());
    }
    s = castVote(castVote(castVote(s, 'p1', 'p3', now()), 'p2', 'p3', now()), 'p3', 'p1', now());
    const forCy = buildView(s, 3, 'p3', now()).reveal!.card;
    expect(forCy).toMatchObject({ kind: 'personal', trait: 'Trait 3', namedSources: ['p1'], unnamedSources: 1 });
    expect('fromMyChart' in forCy).toBe(false);
    expect(buildView(s, 3, 'p2', now()).reveal!.card).toMatchObject({ fromMyChart: true });

    // Consent to be named can change at any time, and applies from then on.
    const s2 = setRevealConsent(s, 'p2', true, now());
    expect(buildView(s2, 4, 'p3', now()).reveal!.card).toMatchObject({ namedSources: ['p1', 'p2'], unnamedSources: 0 });
  });

  it('remembers self-votes, but shows each player only their own, and only at the end', () => {
    let s = startGame(ready(), 'p1', now(), rng);
    s = castVote(castVote(castVote(s, 'p1', 'p1', now()), 'p2', 'p1', now()), 'p3', 'p3', now());
    const roundId = s.history[0].id;
    expect(buildView(s, 1, 'p1', now()).mySelfVotes).toEqual([]);
    while (s.phase !== 'finished') {
      s = nextCard(s, 'p1', now());
      if (s.phase === 'finished') break;
      s = castVote(castVote(castVote(s, 'p1', 'p2', now()), 'p2', 'p3', now()), 'p3', 'p2', now());
    }
    expect(buildView(s, 9, 'p1', now()).mySelfVotes).toEqual([roundId]);
    expect(buildView(s, 9, 'p3', now()).mySelfVotes).toEqual([roundId]);
    expect(buildView(s, 9, 'p2', now()).mySelfVotes).toEqual([]);
    // Shared chart themes only for players who agreed.
    expect(Object.keys(buildView(s, 9, 'p3', now()).sharedCharts)).toEqual(['p1']);
    // The whole personalized deck is played.
    expect(s.history.filter(h => h.outcome === 'awarded')).toHaveLength(4);
  });

  it('scores who voted for the chart owner, counting only cards whose owners share the source', () => {
    const play = (r: Room) => {
      let g = startGame(r, 'p1', now(), rng);
      while (g.phase !== 'finished') {
        g = castVote(castVote(castVote(g, 'p1', 'p1', now()), 'p2', 'p1', now()), 'p3', 'p2', now());
        expect(buildView(g, 9, 'p2', t).fit).toBeNull(); // nothing before the end
        expect(JSON.stringify(buildView(g, 9, 'p2', t))).not.toContain('accuracy');
        // Votes are kept on the server with the room, but never sent to anyone.
        expect(g.history.at(-1)!.ballots).toEqual({ p1: 'p1', p2: 'p1', p3: 'p2' });
        for (const id of ['p1', 'p2', 'p3']) expect(JSON.stringify(buildView(g, 9, id, t))).not.toMatch(/ballots|"p2":"p1"|"p3":"p2"/);
        g = nextCard(g, 'p1', now());
      }
      for (const id of ['p1', 'p2', 'p3']) expect(JSON.stringify(buildView(g, 9, id, t))).not.toMatch(/ballots|"p2":"p1"|"p3":"p2"/);
      return buildView(g, 9, 'p2', now()).fit!.voters;
    };
    // Bea (p2) keeps her source private: only the card from Host's chart alone counts.
    let v = play(ready());
    expect(v).toEqual([
      { id: 'p1', right: 1, votes: 1, chance: 0.3 },
      { id: 'p2', right: 1, votes: 1, chance: 0.3 },
      { id: 'p3', right: 0, votes: 1, chance: 0.3 },
    ]);
    // Everyone shares: all four cards count. Voting for Host finds cards 1 and 3; voting for Bea finds 2, 3 and 4.
    v = play(setRevealConsent(ready(), 'p2', true, now()));
    expect(v.map(x => [x.id, x.right, x.votes])).toEqual([['p3', 3, 4], ['p1', 2, 4], ['p2', 2, 4]]);
    expect(v[0].chance).toBeCloseTo(1.7, 5);
  });

  it('builds the chart-vs-recipient grid without exposing a single private chart', () => {
    const finish = (r: Room) => {
      let s = startGame(r, 'p1', now(), rng);
      while (s.phase !== 'finished') {
        if (s.phase === 'voting') s = castVote(castVote(castVote(s, 'p1', 'p2', now()), 'p2', 'p2', now()), 'p3', 'p2', now());
        s = nextCard(s, 'p1', now());
      }
      return s;
    };
    // Amy (p1) shares her chart, Bea (p2) keeps hers private, Cy (p3) has none.
    const s = finish(ready());
    for (const viewer of ['p1', 'p3']) {
      const f = buildView(s, 9, viewer, now()).fit!;
      expect(f.matrix).toBeNull();
      expect(f.matrixWithheld).toBe(true);
    }
    // Bea sees the whole grid: her own row and Amy's shared one. Every card went to Bea.
    const asBea = buildView(s, 9, 'p2', now()).fit!.matrix!;
    expect(asBea.columns).toEqual(['p1', 'p2', 'p3']);
    expect(asBea.rows).toEqual([
      { source: 'p1', counts: [0, 2, 0], total: 2, hits: 0, expected: 0.7, received: 0, receivedOwn: 0 },
      // Every one of Bea's 3 cards went to her: a 100% hit rate where chance was 1 in 3 per card.
      { source: 'p2', counts: [0, 3, 0], total: 3, hits: 3, expected: 1, received: 4, receivedOwn: 3 },
    ]);
    expect(asBea.blended).toBe(1);

    // Two private charts are merged into one unnamed row.
    let r = setChart(lobby(), 'p3', chart('Aries'), false, now());
    r = beginGeneration(r, 'p1', 'd', now());
    r = finishGeneration(r, r.personal!.startedAt!, { cards: [card(1, ['p1']), card(2, ['p2']), card(3, ['p3']), card(4, ['p3'])] }, now())!;
    const asAmy = buildView(finish(r), 9, 'p1', now()).fit!;
    expect(asAmy.matrixWithheld).toBe(false);
    expect(asAmy.matrix!.rows).toEqual([
      { source: 'p1', counts: [0, 1, 0], total: 1, hits: 0, expected: 0.3, received: 0, receivedOwn: 0 },
      { source: null, players: 2, counts: [0, 3, 0], total: 3 },
    ]);
    expect(asAmy.matrix!.rows.map(x => x.source)).toEqual(['p1', null]);
  });

  it('sets charts aside when playing again, and reuses one only with fresh consent', () => {
    let s = startGame(ready(), 'p1', now(), rng);
    s = endGame(s, 'p1', now());
    const again = playAgain(s, 'p1', now());
    expect(again.players.every(p => !p.personal)).toBe(true);
    expect(again.personal).toMatchObject({ status: 'idle', cards: [], attempts: 1, base: 1 });
    expect(buildView(again, 1, 'p1', now()).personal!.attemptsLeft).toBe(MAX_ATTEMPTS);
    expect(buildView(again, 1, 'p1', now()).me.lastChartAvailable).toBe(true);
    expect(buildView(again, 1, 'p3', now()).me.lastChartAvailable).toBe(false);
    expect(code(() => beginGeneration(again, 'p1', 'd', now()))).toBe('no_charts');
    const reused = reuseChart(again, 'p2', true, now());
    expect(reused.players.find(p => p.id === 'p2')).toMatchObject({ personal: { revealSource: true } });
    expect(reused.players.find(p => p.id === 'p2')!.lastChart).toBeUndefined();
    expect(beginGeneration(reused, 'p1', 'd', now()).personal!.attempts).toBe(2);
  });

  it('names who shares a placement only with their consent', () => {
    let r = beginGeneration(lobby(), 'p1', 'd', now());
    r = finishGeneration(r, r.personal!.startedAt!, { cards: [{ ...card(1, ['p1', 'p2']), shared: 'Moon in Cancer' }] }, now())!;
    let s = startGame(r, 'p1', now(), rng);
    s = castVote(castVote(castVote(s, 'p1', 'p3', now()), 'p2', 'p3', now()), 'p3', 'p3', now());
    // Host allows being named; Bea doesn't.
    expect(buildView(s, 1, 'p3', now()).reveal!.card).toMatchObject({ sharedLine: 'Host and another player both have Moon in Cancer.' });
    expect(buildView(s, 1, 'p2', now()).reveal!.card).toMatchObject({ sharedLine: 'You and Host both have Moon in Cancer.' });
    expect(buildView(s, 1, 'p1', now()).reveal!.card).toMatchObject({ sharedLine: 'You and another player both have Moon in Cancer.' });
  });

  it('counts generation attempts per UTC day across rooms', async () => {
    const store = memoryStore();
    const a = beginGeneration(lobby(), 'p1', '2026-12-18', now());
    await store.create({ ...a, code: 'QQQQQ2' });
    await store.create({ ...beginGeneration(lobby(), 'p1', '2026-12-17', now()), code: 'QQQQQ3' });
    expect(await store.personalAttemptsOn('2026-12-18')).toBeGreaterThanOrEqual(1);
    expect(await store.personalAttemptsOn('2026-12-19')).toBe(0);
  });
});
