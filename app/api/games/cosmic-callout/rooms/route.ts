import { createRoom, type RoomSettings } from '@/lib/games/cosmic-callout/room/engine';
import { fail, guardWrite, ok, readJson } from '@/lib/games/cosmic-callout/room/http';
import { newGuestToken, newRoomCode } from '@/lib/games/cosmic-callout/room/security';
import { getStore } from '@/lib/games/cosmic-callout/room/store';
import { buildView } from '@/lib/games/cosmic-callout/room/view';
import { personalAvailable } from '@/lib/games/cosmic-callout/personal/generate';

// POST: create a private room. The creator becomes the host and receives the
// only copy of their guest token.
export async function POST(req: Request) {
  try {
    guardWrite(req, 'cc-create', 10, 10 * 60_000);
    const body = await readJson(req);
    const store = getStore();
    const now = Date.now();
    await store.purgeExpired(now).catch(() => {});
    const { token, hash } = newGuestToken();
    for (let i = 0; i < 8; i++) {
      const settings = { ...(body.settings as Partial<RoomSettings> | undefined) };
      if (settings.mode === 'personal' && !personalAvailable()) settings.mode = 'classic';
      const room = createRoom({ code: newRoomCode(), hostName: body.name, hostTokenHash: hash, settings, now });
      if (await store.create(room)) {
        return ok({ code: room.code, token, view: buildView(room, 1, room.hostId, now) }, 201);
      }
    }
    return ok({ error: 'Could not find a free room code. Try again.', code: 'busy' }, 503);
  } catch (e) {
    return fail(e);
  }
}
