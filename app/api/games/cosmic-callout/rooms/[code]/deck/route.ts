import { beginGeneration, chartPlayers, finishGeneration, GameError, type Room } from '@/lib/games/cosmic-callout/room/engine';
import { fail, guardWrite, ok, requirePlayer, TOKEN_HEADER } from '@/lib/games/cosmic-callout/room/http';
import { normalizeCode } from '@/lib/games/cosmic-callout/room/security';
import { getStore, mutateRoom } from '@/lib/games/cosmic-callout/room/store';
import { buildView } from '@/lib/games/cosmic-callout/room/view';
import { cryptoRng } from '@/lib/games/cosmic-callout/rules';
import { DeckError, generateDeck, modelForToday, openAiCaller, personalAvailable } from '@/lib/games/cosmic-callout/personal/generate';

// POST: the host asks for the personalized deck to be written.
//
// The room is first marked "generating" (one at a time, MAX_ATTEMPTS per room,
// daily tiers across the site: see deckTiers), then the model writes the cards from anonymous
// chart features only, and the checked deck is stored privately in the room.
// Other devices see the progress by polling. On any failure the room shows an
// error and the host can retry once or play the classic deck.

export const maxDuration = 180;

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    guardWrite(req, 'cc-deck', 6, 60_000);
    const code = normalizeCode((await params).code);
    if (!code) throw new GameError(400, 'bad_code', 'Room codes are six letters and numbers.');
    if (!personalAvailable()) throw new GameError(503, 'personal_off', 'Personalized decks aren’t available right now. The classic deck is ready to play.');
    const token = req.headers.get(TOKEN_HEADER);
    const store = getStore();
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);

    const model = modelForToday(await store.personalAttemptsOn(day));
    if (!model) {
      throw new GameError(429, 'daily_cap', 'Today’s personalized decks have all been written. Play the classic deck, or try again tomorrow.');
    }

    const claimed = await mutateRoom(store, code, ({ room }) => {
      const me = requirePlayer(room, token);
      return { room: beginGeneration(room, me.id, day, now), result: { meId: me.id } };
    });
    const startedAt = claimed.room.personal!.startedAt!;
    const players = chartPlayers(claimed.room);
    const size = claimed.room.settings.personalSize ?? 24;

    let outcome: { cards: NonNullable<Room['personal']>['cards'] } | { error: string };
    try {
      const { cards, problems } = await generateDeck({ players, size, rng: cryptoRng(), call: openAiCaller(model) });
      // Counts only: never card text or chart details in logs.
      console.info(`[cosmic-callout] deck written (${model}): ${cards.length}/${size} cards, ${problems.length} rejected`);
      outcome = { cards };
    } catch (e) {
      console.error('[cosmic-callout] deck generation failed:', e instanceof DeckError ? e.message : e instanceof Error ? e.name : 'unknown');
      outcome = { error: 'The deck couldn’t be written this time.' };
    }

    const done = await mutateRoom(store, code, ({ room }) => ({
      room: finishGeneration(room, startedAt, outcome, Date.now()),
      result: null,
    }));
    return ok({ view: buildView(done.room, done.version, claimed.result.meId, Date.now()) });
  } catch (e) {
    return fail(e);
  }
}
