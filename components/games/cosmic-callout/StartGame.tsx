'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { RoomView } from '@/lib/games/cosmic-callout/room/view';
import { NAME_MAX, type DeckChoice, type RoundsChoice } from '@/lib/games/cosmic-callout/types';
import { api, saveToken } from './roomClient';
import { DeckField, DeckModeField, RoundsField } from './Settings';
import type { DeckMode, PersonalSize } from '@/lib/games/cosmic-callout/personal/types';

// The two ways in: one shared device, or a private room on everyone's phones.

export default function StartGame({ multiplayer, personal = false }: { multiplayer: boolean; personal?: boolean }) {
  return (
    <div>
      <section className="cc-section" style={{ borderTop: '1px solid var(--line)' }}>
        <h2 className="cc-h2">Everyone on their own phone</h2>
        <p className="cc-lede" style={{ fontSize: 18 }}>A private room. Each person votes in secret and the most votes wins the card.</p>
        {multiplayer ? (
          <div style={{ display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', marginTop: 20 }}>
            <CreateRoom personal={personal} />
            <JoinByCode />
          </div>
        ) : (
          <p className="cc-error" style={{ marginTop: 14 }}>Rooms aren&rsquo;t available right now. The one-device game below works without them.</p>
        )}
      </section>
      <section className="cc-section" style={{ borderTop: '1px solid var(--line)' }}>
        <h2 className="cc-h2">One device for the whole group</h2>
        <p className="cc-lede" style={{ fontSize: 18 }}>Talk it over or point, and one scorekeeper taps the name. Votes aren&rsquo;t secret in this version.</p>
        <div className="cc-actions">
          <Link href="/games/cosmic-callout/scorekeeper" className="nm-cast" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Keep score on this device</Link>
        </div>
      </section>
    </div>
  );
}

function CreateRoom({ personal }: { personal: boolean }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [mode, setMode] = useState<DeckMode>(personal ? 'personal' : 'classic');
  const [size, setSize] = useState<PersonalSize>(24);
  const [deck, setDeck] = useState<DeckChoice>('full');
  const [rounds, setRounds] = useState<RoundsChoice>(24);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await api<{ code: string; token: string; view: RoomView }>('', { method: 'POST', body: JSON.stringify({ name, settings: mode === 'personal' ? { mode, personalSize: size } : { mode, deck, rounds } }) });
    if (!r.ok) { setError(r.error); setBusy(false); return; }
    saveToken(r.data.code, r.data.token);
    router.push(`/games/cosmic-callout/room/${r.data.code}`);
  }

  return (
    <form onSubmit={create} style={{ display: 'grid', gap: 16, alignContent: 'start' }} aria-label="Create a room">
      <h3 className="cc-label" style={{ fontWeight: 400, margin: 0, fontSize: 18 }}>Host a game</h3>
      <label style={{ display: 'grid', gap: 2 }}>
        <span className="cc-label" style={{ marginBottom: 0 }}>Your nickname</span>
        <input className="nm-fill" style={{ fontSize: 20 }} value={name} maxLength={NAME_MAX} autoComplete="nickname" onChange={e => setName(e.target.value)} />
      </label>
      {personal && (
        <DeckModeField mode={mode} size={size} onChange={v => { if (v.mode) setMode(v.mode); if (v.personalSize) setSize(v.personalSize); }} />
      )}
      {mode === 'personal'
        ? <p className="nm-gloss" style={{ margin: 0 }}>Everyone adds their birth date after joining (time and place if they know them), and the cards are written from the group&rsquo;s charts. Anyone can skip it and still play.</p>
        : <>
            <DeckField value={deck} onChange={setDeck} />
            <RoundsField value={rounds} onChange={setRounds} />
          </>}
      <p className="nm-gloss" style={{ margin: 0 }}>Voting rules and your own role can be set in the room before you start.</p>
      {error && <p className="cc-error" role="alert">{error}</p>}
      <div className="cc-actions" style={{ marginTop: 0 }}>
        <button type="submit" className="nm-cast" disabled={busy || !name.trim()}>{busy ? 'Creating the room…' : 'Create a room'}</button>
      </div>
    </form>
  );
}

function JoinByCode() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return (
    <form onSubmit={e => { e.preventDefault(); if (clean.length === 6) router.push(`/games/cosmic-callout/room/${clean}`); }}
      style={{ display: 'grid', gap: 16, alignContent: 'start' }} aria-label="Join a room">
      <h3 className="cc-label" style={{ fontWeight: 400, margin: 0, fontSize: 18 }}>Join a game</h3>
      <label style={{ display: 'grid', gap: 2 }}>
        <span className="cc-label" style={{ marginBottom: 0 }}>Room code from the host</span>
        <input className="nm-fill" value={clean} onChange={e => setCode(e.target.value)} inputMode="text" autoCapitalize="characters"
          autoComplete="off" spellCheck={false} maxLength={8} style={{ fontFamily: 'var(--font-mono)', fontSize: 24, letterSpacing: '0.18em' }} />
      </label>
      <p className="nm-gloss" style={{ margin: 0 }}>Six letters and numbers. You&rsquo;ll pick a nickname next.</p>
      <div className="cc-actions" style={{ marginTop: 0 }}>
        <button type="submit" className="nm-cast" disabled={clean.length !== 6}>Find the room</button>
      </div>
    </form>
  );
}
