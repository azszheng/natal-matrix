import { GameError, joinRoom } from '@/lib/games/cosmic-callout/room/engine';
import { fail, guardWrite, ok, readJson } from '@/lib/games/cosmic-callout/room/http';
import { newGuestToken, normalizeCode } from '@/lib/games/cosmic-callout/room/security';
import { getStore, mutateRoom } from '@/lib/games/cosmic-callout/room/store';
import { buildView } from '@/lib/games/cosmic-callout/room/view';

// POST { name }: join a lobby as a guest. No account, email or birth data.
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    guardWrite(req, 'cc-join', 20, 10 * 60_000);
    const code = normalizeCode((await params).code);
    if (!code) throw new GameError(400, 'bad_code', 'Room codes are six letters and numbers.');
    const body = await readJson(req);
    const { token, hash } = newGuestToken();
    const now = Date.now();
    const { result: playerId, room, version } = await mutateRoom(getStore(), code, ({ room }) => {
      const j = joinRoom(room, body.name, hash, now);
      return { room: j.room, result: j.playerId };
    });
    return ok({ code, token, view: buildView(room, version, playerId, now) }, 201);
  } catch (e) {
    return fail(e);
  }
}
