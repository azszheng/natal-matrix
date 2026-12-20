'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomView } from '@/lib/games/cosmic-callout/room/view';

// Client side of a multiplayer room. The guest token lives in this browser's
// storage, one per room, and is sent as a header; it is the only proof of who
// this device is. Room state arrives by polling (no extra real-time service).

const API = '/api/games/cosmic-callout/rooms';
const key = (code: string) => `natalmatrix:cosmic-callout:room:${code}`;

export function saveToken(code: string, token: string) {
  try { localStorage.setItem(key(code), token); } catch { /* storage blocked */ }
}
export function loadToken(code: string): string | null {
  try { return localStorage.getItem(key(code)); } catch { return null; }
}
export function clearToken(code: string) {
  try { localStorage.removeItem(key(code)); } catch { /* ignore */ }
}

type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; code?: string };

export async function api<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<ApiResult<T>> {
  const { token, ...rest } = init;
  try {
    const res = await fetch(`${API}${path}`, {
      ...rest,
      cache: 'no-store',
      headers: { 'content-type': 'application/json', ...(token ? { 'x-cc-token': token } : {}), ...(rest.headers ?? {}) },
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data: body as T };
    return { ok: false, status: res.status, error: body.error ?? 'Something went wrong. Try again.', code: body.code };
  } catch {
    return { ok: false, status: 0, error: 'You seem to be offline. Check the connection; the game will catch up when it’s back.' };
  }
}

export type Peek = { code: string; joinable: boolean; started: boolean; finished?: boolean; playerCount: number; maxPlayers: number; personal?: boolean };

export type RoomConn =
  | { state: 'loading' }
  | { state: 'join'; peek: Peek | null; error?: string }
  | { state: 'gone'; message: string }
  | { state: 'live'; view: RoomView; offline: boolean };

export function useRoom(code: string) {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [conn, setConn] = useState<RoomConn>({ state: 'loading' });
  const version = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // The token is in browser storage, so it can only be read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(loadToken(code));
  }, [code]);

  const poll = useCallback(async () => {
    if (!token) return;
    const r = await api<{ view?: RoomView; unchanged?: boolean; version?: number }>(`/${code}?v=${version.current}`, { token });
    if (r.ok) {
      if (r.data.view) {
        version.current = r.data.view.version;
        setConn({ state: 'live', view: r.data.view, offline: false });
      } else {
        setConn(c => (c.state === 'live' && c.offline ? { ...c, offline: false } : c));
      }
    } else if (r.status === 401) {
      clearToken(code);
      setToken(null);
    } else if (r.status === 404) {
      setConn({ state: 'gone', message: r.error });
    } else if (r.status === 403) {
      setConn({ state: 'gone', message: r.error });
    } else {
      setConn(c => (c.state === 'live' ? { ...c, offline: true } : c));
    }
  }, [code, token]);

  useEffect(() => {
    if (token === undefined) return;
    if (token === null) {
      api<{ peek: Peek }>(`/${code}`).then(r => {
        if (r.ok) setConn({ state: 'join', peek: r.data.peek });
        else if (r.status === 404) setConn({ state: 'gone', message: r.error });
        else setConn({ state: 'join', peek: null, error: r.error });
      });
      return;
    }
    let stopped = false;
    const loop = async () => {
      await poll();
      if (stopped) return;
      timer.current = setTimeout(loop, document.visibilityState === 'visible' ? 1500 : 6000);
    };
    loop();
    const wake = () => { if (document.visibilityState === 'visible') { if (timer.current) clearTimeout(timer.current); loop(); } };
    document.addEventListener('visibilitychange', wake);
    return () => { stopped = true; if (timer.current) clearTimeout(timer.current); document.removeEventListener('visibilitychange', wake); };
  }, [code, token, poll]);

  const act = useCallback(async (body: Record<string, unknown>): Promise<string | null> => {
    const r = await api<{ view: RoomView }>(`/${code}/actions`, { method: 'POST', token, body: JSON.stringify(body) });
    if (r.ok) {
      version.current = r.data.view.version;
      setConn({ state: 'live', view: r.data.view, offline: false });
      return null;
    }
    if (r.status === 401) { clearToken(code); setToken(null); }
    poll();
    return r.error;
  }, [code, token, poll]);

  /** Requests to the room's other routes (chart, deck) that answer with a fresh view. */
  const send = useCallback(async (path: '/chart' | '/deck', method: 'POST' | 'PATCH' | 'DELETE', body?: Record<string, unknown>): Promise<string | null> => {
    const r = await api<{ view: RoomView }>(`/${code}${path}`, { method, token, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (r.ok) {
      version.current = r.data.view.version;
      setConn({ state: 'live', view: r.data.view, offline: false });
      return null;
    }
    if (r.status === 401) { clearToken(code); setToken(null); }
    poll();
    return r.error;
  }, [code, token, poll]);

  const join = useCallback(async (name: string): Promise<string | null> => {
    const r = await api<{ token: string; view: RoomView }>(`/${code}/join`, { method: 'POST', body: JSON.stringify({ name }) });
    if (!r.ok) return r.error;
    saveToken(code, r.data.token);
    version.current = r.data.view.version;
    setConn({ state: 'live', view: r.data.view, offline: false });
    setToken(r.data.token);
    return null;
  }, [code]);

  return { conn, act, join, send };
}
