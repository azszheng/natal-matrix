import { GameError, removeChart, reuseChart, setChart, setRevealConsent } from '@/lib/games/cosmic-callout/room/engine';
import { fail, guardWrite, ok, readJson, requirePlayer, TOKEN_HEADER } from '@/lib/games/cosmic-callout/room/http';
import { normalizeCode } from '@/lib/games/cosmic-callout/room/security';
import { getStore, mutateRoom } from '@/lib/games/cosmic-callout/room/store';
import { buildView } from '@/lib/games/cosmic-callout/room/view';
import { BirthError, stableChart, type BirthDetails } from '@/lib/games/cosmic-callout/personal/stability';

// A player's own chart for a personalized deck.
//
// POST  { birth: { date, time?, place?: { lat, lng } }, consent: true, revealSource }
//       Works out the placements that hold for every possible birth moment and
//       stores only those. The birth date, time and place are used for this
//       calculation and then dropped: they are never stored, logged or sent on.
// PATCH { revealSource }   change whether you may be named as a card's source
// DELETE                    withdraw: the chart and its cards are deleted

type Ctx = { params: Promise<{ code: string }> };

async function roomCode(ctx: Ctx) {
  const code = normalizeCode((await ctx.params).code);
  if (!code) throw new GameError(400, 'bad_code', 'Room codes are six letters and numbers.');
  return code;
}

function birthFrom(b: unknown): BirthDetails {
  const x = (b ?? {}) as Record<string, unknown>;
  const place = x.place as { lat?: unknown; lng?: unknown } | undefined;
  return {
    date: typeof x.date === 'string' ? x.date : '',
    ...(typeof x.time === 'string' && x.time ? { time: x.time } : {}),
    ...(place && typeof place.lat === 'number' && typeof place.lng === 'number' ? { place: { lat: place.lat, lng: place.lng } } : {}),
  };
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    guardWrite(req, 'cc-chart', 20, 60_000);
    const code = await roomCode(ctx);
    const body = await readJson(req);
    if (body.consent !== true) throw new GameError(400, 'no_consent', 'Agree to let your chart shape the deck first.');
    if (body.reuse === true) {
      // The chart from this room's previous game, with fresh consent.
      const token = req.headers.get(TOKEN_HEADER);
      const now = Date.now();
      const { result: meId, room, version } = await mutateRoom(getStore(), code, ({ room }) => {
        const me = requirePlayer(room, token);
        return { room: reuseChart(room, me.id, body.revealSource === true, now), result: me.id };
      });
      return ok({ view: buildView(room, version, meId, now) });
    }
    let chart;
    try {
      chart = stableChart(birthFrom(body.birth));
    } catch (e) {
      if (e instanceof BirthError) throw new GameError(400, 'bad_birth', e.message);
      throw new GameError(500, 'chart_failed', 'Your chart couldn’t be worked out. Check the date and try again.');
    }
    const token = req.headers.get(TOKEN_HEADER);
    const now = Date.now();
    const { result: meId, room, version } = await mutateRoom(getStore(), code, ({ room }) => {
      const me = requirePlayer(room, token);
      return { room: setChart(room, me.id, chart, body.revealSource === true, now), result: me.id };
    });
    return ok({ view: buildView(room, version, meId, now) });
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    guardWrite(req, 'cc-chart', 20, 60_000);
    const code = await roomCode(ctx);
    const body = await readJson(req);
    const token = req.headers.get(TOKEN_HEADER);
    const now = Date.now();
    const { result: meId, room, version } = await mutateRoom(getStore(), code, ({ room }) => {
      const me = requirePlayer(room, token);
      return { room: setRevealConsent(room, me.id, body.revealSource === true, now), result: me.id };
    });
    return ok({ view: buildView(room, version, meId, now) });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    guardWrite(req, 'cc-chart', 20, 60_000);
    const code = await roomCode(ctx);
    const token = req.headers.get(TOKEN_HEADER);
    const now = Date.now();
    const { result: meId, room, version } = await mutateRoom(getStore(), code, ({ room }) => {
      const me = requirePlayer(room, token);
      return { room: removeChart(room, me.id, now), result: me.id };
    });
    return ok({ view: buildView(room, version, meId, now) });
  } catch (e) {
    return fail(e);
  }
}
