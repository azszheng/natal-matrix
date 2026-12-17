import { GameError, markSeen } from '@/lib/games/cosmic-callout/room/engine';
import { fail, ok, playerForToken, TOKEN_HEADER } from '@/lib/games/cosmic-callout/room/http';
import { clientKey, normalizeCode, rateLimited } from '@/lib/games/cosmic-callout/room/security';
import { getStore, mutateRoom } from '@/lib/games/cosmic-callout/room/store';
import { buildLobbyPeek, buildView } from '@/lib/games/cosmic-callout/room/view';

// GET: the room as this device may see it. Clients poll this every couple of
// seconds; `?v=` lets an unchanged room answer with a tiny body.
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const code = normalizeCode((await params).code);
    if (!code) throw new GameError(400, 'bad_code', 'Room codes are six letters and numbers.');
    const store = getStore();
    const token = req.headers.get(TOKEN_HEADER);
    const known = Number(new URL(req.url).searchParams.get('v') ?? 0);

    if (!token) {
      // Code lookups without a session are what a guesser would make.
      if (rateLimited(`cc-peek:${clientKey(req)}`, 30, 60_000)) throw new GameError(429, 'rate_limited', 'Too many attempts. Wait a minute and try again.');
      const s = await store.get(code);
      if (!s) throw new GameError(404, 'no_room', 'No active game uses that code. Check it with the host; rooms close 24 hours after their last activity.');
      return ok({ peek: buildLobbyPeek(s.room) });
    }

    const now = Date.now();
    const { result, room, version } = await mutateRoom(store, code, ({ room }) => {
      const me = playerForToken(room, token);
      if (!me) throw new GameError(401, 'no_session', 'This device is not part of that game. Join with the room code.');
      return { room: me.status === 'active' ? markSeen(room, me.id, now) : null, result: me.id };
    });
    if (known && known === version) return ok({ unchanged: true, version });
    return ok({ view: buildView(room, version, result, now) });
  } catch (e) {
    return fail(e);
  }
}
