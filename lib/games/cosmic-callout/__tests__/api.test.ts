import { describe, it, expect, beforeEach } from 'vitest';
import { POST as createRoute } from '@/app/api/games/cosmic-callout/rooms/route';
import { GET as getRoute } from '@/app/api/games/cosmic-callout/rooms/[code]/route';
import { POST as joinRoute } from '@/app/api/games/cosmic-callout/rooms/[code]/join/route';
import { POST as actionRoute } from '@/app/api/games/cosmic-callout/rooms/[code]/actions/route';

// Drives the real route handlers against the in-memory store, as several
// separate browsers would.

const BASE = 'http://localhost:3000/api/games/cosmic-callout/rooms';
let ip = 0;
const headers = (token?: string, extra: Record<string, string> = {}) => ({
  'content-type': 'application/json', host: 'localhost:3000', origin: 'http://localhost:3000',
  'x-forwarded-for': `10.0.0.${ip}`, ...(token ? { 'x-cc-token': token } : {}), ...extra,
});
const p = (code: string) => ({ params: Promise.resolve({ code }) });

async function create(name = 'Host', settings = {}) {
  const res = await createRoute(new Request(BASE, { method: 'POST', headers: headers(), body: JSON.stringify({ name, settings }) }));
  return { status: res.status, body: await res.json() };
}
async function join(code: string, name: string) {
  const res = await joinRoute(new Request(`${BASE}/${code}/join`, { method: 'POST', headers: headers(), body: JSON.stringify({ name }) }), p(code));
  return { status: res.status, body: await res.json() };
}
async function act(code: string, token: string, body: object, extra?: Record<string, string>) {
  const res = await actionRoute(new Request(`${BASE}/${code}/actions`, { method: 'POST', headers: headers(token, extra), body: JSON.stringify(body) }), p(code));
  return { status: res.status, body: await res.json() };
}
async function view(code: string, token?: string) {
  const res = await getRoute(new Request(`${BASE}/${code}`, { headers: headers(token) }), p(code));
  return { status: res.status, body: await res.json() };
}

beforeEach(() => { ip += 1; (globalThis as { __ccRooms?: Map<string, unknown> }).__ccRooms?.clear(); });

describe('multiplayer API', () => {
  it('plays a full anonymous round across four devices', async () => {
    const host = await create('Host');
    expect(host.status).toBe(201);
    const code = host.body.code as string;
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);

    const guests = [];
    for (const n of ['Ana', 'Ben', 'Cy']) guests.push((await join(code, n)).body.token as string);
    expect((await join(code, 'ANA')).status).toBe(409);

    expect((await act(code, guests[0], { type: 'start' })).status).toBe(403);
    const started = await act(code, host.body.token, { type: 'start' });
    expect(started.body.view.phase).toBe('voting');
    // A late joiner is let in but only votes from the next card.
    const late = await join(code, 'Late');
    expect(late.status).toBe(201);
    expect(late.body.view.live.iCanVote).toBe(false);

    const ids = started.body.view.players.map((x: { id: string }) => x.id);
    const votes = await Promise.all([host.body.token, ...guests].map(tok => act(code, tok, { type: 'vote', candidateId: ids[1] })));
    expect(votes.every(v => v.status === 200)).toBe(true);

    const after = await view(code, guests[2]);
    expect(after.body.view.phase).toBe('reveal');
    expect(after.body.view.reveal).toMatchObject({ recipientId: ids[1], validVotes: 4 });
    expect(after.body.view.reveal.card.sign).toBeTruthy();
    expect(JSON.stringify(after.body)).not.toContain('ballots');

    // a duplicate vote after the tally is refused, and the award stands once
    expect((await act(code, guests[0], { type: 'vote', candidateId: ids[2] })).status).toBe(409);
    expect((await view(code, host.body.token)).body.view.awards).toHaveLength(1);
  });

  it('rejects unknown codes, foreign sessions, other origins and bad input', async () => {
    const host = await create('Host');
    const code = host.body.code as string;
    expect((await view('ZZZZZZ')).status).toBe(404);
    expect((await view('nope')).status).toBe(400);
    expect((await view(code, 'x'.repeat(43))).status).toBe(401);
    expect((await act(code, 'x'.repeat(43), { type: 'start' })).status).toBe(401);
    expect((await act(code, host.body.token, { type: 'start' }, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await act(code, host.body.token, { type: 'teleport' })).status).toBe(400);
    expect((await create('')).status).toBe(400);

    const peek = await view(code);
    expect(peek.body).toEqual({ peek: expect.objectContaining({ joinable: true, playerCount: 1 }) });
    expect(JSON.stringify(peek.body)).not.toContain('Host');
  });

  it('answers an unchanged poll with a tiny body and reconnects by token', async () => {
    const host = await create('Host');
    const code = host.body.code as string;
    const first = await view(code, host.body.token);
    const v = first.body.view.version;
    const res = await getRoute(new Request(`${BASE}/${code}?v=${v}`, { headers: headers(host.body.token) }), p(code));
    expect(await res.json()).toEqual({ unchanged: true, version: v });
    expect(first.body.view.me.isHost).toBe(true);
  });

  it('slows down rapid room-code guessing', async () => {
    let last = 0;
    for (let i = 0; i < 35; i++) last = (await view('ZZZZZZ')).status;
    expect(last).toBe(429);
  });
});
