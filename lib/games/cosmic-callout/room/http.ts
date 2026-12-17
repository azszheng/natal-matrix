import { GameError, type Room, type RoomPlayer } from './engine';
import { clientKey, rateLimited, sameOrigin, tokenMatches } from './security';

// Shared request handling for the Cosmic Callout API routes.

export const TOKEN_HEADER = 'x-cc-token';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };

export function ok(body: unknown, status = 200) {
  return Response.json(body, { status, headers: NO_STORE });
}

export function fail(e: unknown) {
  if (e instanceof GameError) return ok({ error: e.message, code: e.code }, e.status);
  console.error('[cosmic-callout] unexpected error:', e instanceof Error ? e.message : 'unknown');
  return ok({ error: 'Something went wrong on our side. Try again.', code: 'server_error' }, 500);
}

export function guardWrite(req: Request, bucket: string, limit: number, windowMs: number) {
  if (!sameOrigin(req)) throw new GameError(403, 'bad_origin', 'That request came from another site.');
  if (rateLimited(`${bucket}:${clientKey(req)}`, limit, windowMs)) {
    throw new GameError(429, 'rate_limited', 'Too many attempts. Wait a minute and try again.');
  }
}

export async function readJson(req: Request, maxBytes = 4096): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > maxBytes) throw new GameError(413, 'too_large', 'That request is too large.');
  if (!text) return {};
  try {
    const v = JSON.parse(text);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch { /* fall through */ }
  throw new GameError(400, 'bad_json', 'That request could not be read.');
}

/** The player this request's guest token belongs to, if any. */
export function playerForToken(room: Room, token: string | null): RoomPlayer | null {
  if (!token) return null;
  return room.players.find(p => p.tokenHash && tokenMatches(token, p.tokenHash)) ?? null;
}

export function requirePlayer(room: Room, token: string | null): RoomPlayer {
  const p = playerForToken(room, token);
  if (!p) throw new GameError(401, 'no_session', 'This device is not part of that game. Join with the room code.');
  if (p.status !== 'active') throw new GameError(403, 'removed', 'The host removed you from this game.');
  return p;
}
