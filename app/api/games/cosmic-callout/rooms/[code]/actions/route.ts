import {
  castVote, claimHost, closeVoting, endGame, GameError, hostTiebreak, leaveRoom, makeHost, nextCard, playAgain, removePlayer, resetVotes,
  setPaused, skipCard, startGame, updateSettings, type Room, type RoomSettings,
} from '@/lib/games/cosmic-callout/room/engine';
import { fail, guardWrite, ok, readJson, requirePlayer, TOKEN_HEADER } from '@/lib/games/cosmic-callout/room/http';
import { normalizeCode } from '@/lib/games/cosmic-callout/room/security';
import { cryptoRng } from '@/lib/games/cosmic-callout/rules';
import { getStore, mutateRoom } from '@/lib/games/cosmic-callout/room/store';
import { buildView } from '@/lib/games/cosmic-callout/room/view';

// POST { type, … }: every change to a room goes through here. The engine
// checks membership, host rights and the current phase; the store's version
// check makes each change apply exactly once.
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    guardWrite(req, 'cc-action', 240, 60_000);
    const code = normalizeCode((await params).code);
    if (!code) throw new GameError(400, 'bad_code', 'Room codes are six letters and numbers.');
    const body = await readJson(req);
    const token = req.headers.get(TOKEN_HEADER);
    const now = Date.now();
    const rng = cryptoRng();

    const { result: meId, room, version } = await mutateRoom(getStore(), code, ({ room }) => {
      const me = requirePlayer(room, token);
      return { room: apply(room, me.id, body, now, rng), result: me.id };
    });
    return ok({ view: buildView(room, version, meId, now) });
  } catch (e) {
    return fail(e);
  }
}

function apply(r: Room, me: string, b: Record<string, unknown>, now: number, rng: () => number): Room {
  switch (b.type) {
    case 'settings': return updateSettings(r, me, (b.settings ?? {}) as Partial<RoomSettings>, now);
    case 'start':    return startGame(r, me, now, rng);
    case 'vote':     return castVote(r, me, b.candidateId, now);
    case 'close':    return closeVoting(r, me, now);
    case 'tiebreak': return hostTiebreak(r, me, b.candidateId, now);
    case 'skip':     return skipCard(r, me, now);
    case 'next':     return nextCard(r, me, now);
    case 'reset':    return resetVotes(r, me, now);
    case 'pause':    return setPaused(r, me, true, now);
    case 'resume':   return setPaused(r, me, false, now);
    case 'remove':   return removePlayer(r, me, b.playerId, now);
    case 'end':      return endGame(r, me, now);
    case 'again':    return playAgain(r, me, now);
    case 'leave':    return leaveRoom(r, me, now);
    case 'makeHost': return makeHost(r, me, b.playerId, now);
    case 'claimHost': return claimHost(r, me, now);
    default: throw new GameError(400, 'bad_action', 'Unknown action.');
  }
}
