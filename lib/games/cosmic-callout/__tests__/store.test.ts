import { describe, it, expect } from 'vitest';
import { castVote, createRoom, joinRoom, startGame, type Room } from '../room/engine';
import { memoryStore, mutateRoom } from '../room/store';

describe('room store', () => {
  it('lets only one of two writers with the same version win', async () => {
    const store = memoryStore();
    const room = createRoom({ code: 'QWERTY', hostName: 'Host', hostTokenHash: 'h', now: Date.now() });
    expect(await store.create(room)).toBe(true);
    expect(await store.create(room)).toBe(false);
    const a = await store.get('QWERTY');
    const [w1, w2] = await Promise.all([store.save({ ...a!.room, nextId: 50 }, a!.version), store.save({ ...a!.room, nextId: 60 }, a!.version)]);
    expect([w1, w2].sort()).toEqual([false, true]);
  });

  it('applies simultaneous votes exactly once each, and awards once', async () => {
    const store = memoryStore();
    const now = Date.now();
    let r: Room = createRoom({ code: 'ZXCVBN', hostName: 'Host', hostTokenHash: 'h', now });
    for (const n of ['A', 'B', 'C', 'D', 'E']) r = joinRoom(r, n, n, now).room;
    r = startGame(r, 'p1', now, Math.random);
    await store.create(r);
    const voters = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
    await Promise.all(voters.map(v => mutateRoom(store, 'ZXCVBN', ({ room }) => ({ room: castVote(room, v, 'p2', Date.now()), result: v }))));
    const final = (await store.get('ZXCVBN'))!.room;
    expect(final.phase).toBe('reveal');
    expect(final.history).toHaveLength(1);
    expect(final.history[0]).toMatchObject({ recipientId: 'p2', validVotes: 6, recipientVotes: 6 });
  });
});
