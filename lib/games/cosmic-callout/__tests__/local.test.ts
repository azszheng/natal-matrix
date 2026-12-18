import { MIN_PLAYERS } from '../types';
import { describe, it, expect } from 'vitest';
import { initialLocalState, localAwards, localProgress, localReducer, parseSavedLocal, type LocalAction, type LocalState } from '../local';

const rng = (() => { let s = 3; return () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32); })();
const run = (s: LocalState, ...actions: LocalAction[]) => actions.reduce((acc, a) => localReducer(acc, a, rng).state, s);
const withPlayers = () => run(initialLocalState(), { type: 'addPlayer', name: 'Ana' }, { type: 'addPlayer', name: 'Ben' }, { type: 'addPlayer', name: 'Cy' });

describe('scorekeeper mode', () => {
  it('validates names and needs the minimum players', () => {
    let s = run(initialLocalState(), { type: 'addPlayer', name: 'Ana' });
    expect(localReducer(s, { type: 'addPlayer', name: ' ana ' }, rng).error).toMatch(/already playing/);
    expect(localReducer(s, { type: 'addPlayer', name: '<b>' }, rng).error).toMatch(/letters/);
    expect(localReducer(s, { type: 'start' }, rng).error).toMatch(new RegExp(`at least ${MIN_PLAYERS}`));
    s = run(s, { type: 'addPlayer', name: 'Ben' }, { type: 'addPlayer', name: 'Cy' }, { type: 'renamePlayer', id: 'p3', name: 'Cyd' });
    expect(s.players.map(p => p.name)).toEqual(['Ana', 'Ben', 'Cyd']);
    expect(run(s, { type: 'removePlayer', id: 'p2' }).players).toHaveLength(2);
  });

  it('awards, reveals, undoes and advances without repeating cards', () => {
    let s = run(withPlayers(), { type: 'start' });
    const first = s.order[0];
    s = run(s, { type: 'award', playerId: 'p1' });
    expect(s.phase).toBe('reveal');
    s = run(s, { type: 'undo' });
    expect(s.phase).toBe('prompt');
    expect(s.order[s.cursor]).toBe(first);
    expect(s.awards).toHaveLength(0);
    s = run(s, { type: 'award', playerId: 'p2' }, { type: 'next' });
    expect(s.awards).toEqual([expect.objectContaining({ cardId: first, playerId: 'p2' })]);
    s = run(s, { type: 'skip' });
    expect(s.skipped).toHaveLength(1);
    expect(localProgress(s)).toMatchObject({ round: 2, skipped: 1 });
    const seen = [...s.awards.map(a => a.cardId), ...s.skipped];
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('finishes at the round target, counting awards only', () => {
    let s = run(withPlayers(), { type: 'settings', rounds: 12 }, { type: 'start' }, { type: 'skip' });
    for (let i = 0; i < 12; i++) s = run(s, { type: 'award', playerId: `p${(i % 3) + 1}` }, { type: 'next' });
    expect(s.phase).toBe('finished');
    expect(s.awards).toHaveLength(12);
    expect(s.skipped).toHaveLength(1);
    expect(localAwards(s)).toHaveLength(12);
  });

  it('keeps an on-screen award when the game is ended', () => {
    const s = run(withPlayers(), { type: 'start' }, { type: 'award', playerId: 'p1' }, { type: 'end' });
    expect(s.phase).toBe('finished');
    expect(s.awards).toHaveLength(1);
  });

  it('resumes from saved JSON and rejects anything malformed', () => {
    const s = run(withPlayers(), { type: 'start' }, { type: 'award', playerId: 'p1' });
    expect(parseSavedLocal(JSON.stringify(s))).toEqual(s);
    expect(parseSavedLocal('{bad')).toBeNull();
    expect(parseSavedLocal(JSON.stringify({ ...s, order: ['999'] }))).toBeNull();
  });
});
