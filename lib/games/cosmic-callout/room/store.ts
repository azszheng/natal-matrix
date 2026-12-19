import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { GameError, isExpired, ROOM_TTL_MS, type Room } from './engine';

// Room persistence. One row per room holds the whole room as JSON plus a
// version number; every write is a compare-and-set on that version, so two
// simultaneous requests can never both apply (one retries on fresh state).
//
// Production uses the existing Supabase project with the server-only service
// role key; the table has row-level security on and no policies, so browsers
// (which only hold the public anon key) cannot read rooms or ballots at all.
// Local development without that key falls back to an in-process store.

export type Stored = { room: Room; version: number };

export interface RoomStore {
  kind: 'supabase' | 'memory';
  /** Inserts a new room; false if the code is already taken. */
  create(room: Room): Promise<boolean>;
  get(code: string): Promise<Stored | null>;
  /** Writes only if the stored version still equals `version`. */
  save(room: Room, version: number): Promise<boolean>;
  purgeExpired(now: number): Promise<void>;
  /**
   * Personalized-deck generation requests made on a UTC day, across all
   * rooms. Rooms live at least 24 hours after their last change, so every room
   * that generated today is still stored; no separate counter table is needed.
   */
  personalAttemptsOn(day: string): Promise<number>;
}

const attemptsOf = (room: Room, day: string) => (room.personal?.day === day ? room.personal.attempts : 0);

// ── In-memory (development and tests) ─────────────────────────────────────

export function memoryStore(): RoomStore {
  const g = globalThis as unknown as { __ccRooms?: Map<string, Stored> };
  const rooms = (g.__ccRooms ??= new Map());
  return {
    kind: 'memory',
    async create(room) {
      if (rooms.has(room.code)) return false;
      rooms.set(room.code, { room: structuredClone(room), version: 1 });
      return true;
    },
    async get(code) {
      const s = rooms.get(code);
      if (!s || isExpired(s.room, Date.now())) return null;
      return structuredClone(s);
    },
    async save(room, version) {
      const s = rooms.get(room.code);
      if (!s || s.version !== version) return false;
      rooms.set(room.code, { room: structuredClone(room), version: version + 1 });
      return true;
    },
    async purgeExpired(now) {
      for (const [code, s] of rooms) if (isExpired(s.room, now)) rooms.delete(code);
    },
    async personalAttemptsOn(day) {
      let n = 0;
      for (const s of rooms.values()) n += attemptsOf(s.room, day);
      return n;
    },
  };
}

// ── Supabase ───────────────────────────────────────────────────────────────

const TABLE = 'cosmic_callout_rooms';

export function supabaseStore(url: string, serviceKey: string): RoomStore {
  const db: SupabaseClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const expiry = (room: Room) => new Date(room.updatedAt + ROOM_TTL_MS).toISOString();
  return {
    kind: 'supabase',
    async create(room) {
      const { error } = await db.from(TABLE).insert({
        code: room.code, state: room, version: 1, expires_at: expiry(room),
      });
      if (!error) return true;
      if (error.code === '23505') return false; // unique violation: code taken
      throw storeError(error.message);
    },
    async get(code) {
      const { data, error } = await db.from(TABLE).select('state, version')
        .eq('code', code).gt('expires_at', new Date().toISOString()).maybeSingle();
      if (error) throw storeError(error.message);
      return data ? { room: data.state as Room, version: data.version as number } : null;
    },
    async save(room, version) {
      const { data, error } = await db.from(TABLE)
        .update({ state: room, version: version + 1, updated_at: new Date(room.updatedAt).toISOString(), expires_at: expiry(room) })
        .eq('code', room.code).eq('version', version).select('code');
      if (error) throw storeError(error.message);
      return (data?.length ?? 0) === 1;
    },
    async purgeExpired(now) {
      await db.from(TABLE).delete().lt('expires_at', new Date(now).toISOString());
    },
    async personalAttemptsOn(day) {
      // Expired rows are included on purpose: a room deleted early must still count.
      const { data, error } = await db.from(TABLE).select('attempts:state->personal->attempts')
        .eq('state->personal->>day', day).limit(1000);
      if (error) throw storeError(error.message);
      return (data ?? []).reduce((n, row) => n + (Number((row as { attempts: unknown }).attempts) || 0), 0);
    },
  };
}

function storeError(detail: string) {
  // The detail goes to server logs only; it never contains ballots because
  // errors are raised before or after, never with, room contents.
  console.error('[cosmic-callout] store error:', detail);
  return new GameError(503, 'store_unavailable', 'The game server could not be reached. Try again in a moment.');
}

// ── Selection ──────────────────────────────────────────────────────────────

let cached: RoomStore | null = null;

export function getStore(): RoomStore {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return (cached = supabaseStore(url, key));
  if (process.env.NODE_ENV !== 'production') return (cached = memoryStore());
  // In production a per-instance memory store would split rooms across
  // servers, so multiplayer stays off until the database is configured.
  throw new GameError(503, 'multiplayer_unconfigured', 'Multiplayer rooms are not available right now. The scorekeeper mode works on one device.');
}

export function multiplayerAvailable(): boolean {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) || process.env.NODE_ENV !== 'production';
}

/** Read-modify-write with optimistic concurrency, retried on conflict. */
export async function mutateRoom<T>(
  store: RoomStore,
  code: string,
  fn: (s: Stored) => { room: Room | null; result: T },
): Promise<{ result: T; room: Room; version: number }> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const s = await store.get(code);
    if (!s) throw new GameError(404, 'no_room', 'No active game uses that code. Check it with the host; rooms close 24 hours after their last activity.');
    const { room, result } = fn(s);
    if (!room) return { result, room: s.room, version: s.version };
    if (await store.save(room, s.version)) return { result, room, version: s.version + 1 };
  }
  throw new GameError(409, 'busy', 'Lots happened at once. Please try that again.');
}
