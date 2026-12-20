'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { cardById } from '@/lib/games/cosmic-callout/deck';
import {
  initialLocalState, LOCAL_STORAGE_KEY, localAwards, localProgress, localReducer, parseSavedLocal, validateRoster,
  type LocalAction, type LocalState,
} from '@/lib/games/cosmic-callout/local';
import { cryptoRng } from '@/lib/games/cosmic-callout/rules';
import { MAX_PLAYERS, MIN_PLAYERS, NAME_MAX } from '@/lib/games/cosmic-callout/types';
import CalloutCard from './CalloutCard';
import Confirm from './Confirm';
import PlayerChoices from './PlayerChoices';
import SocialProfiles from './SocialProfiles';
import { DeckField, RoundsField } from './Settings';
import Disclosure from './Disclosure';

// Scorekeeper mode: one device, passed around or held by one person. Every
// change is saved to this browser, so a refresh picks up where play stopped.

export default function ScorekeeperGame() {
  const [state, setState] = useState<LocalState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rng = useMemo(() => cryptoRng(), []);

  useEffect(() => {
    let saved: LocalState | null = null;
    try { saved = parseSavedLocal(localStorage.getItem(LOCAL_STORAGE_KEY)); } catch { /* storage blocked */ }
    // Reading storage must wait for the browser; the first render is the server's.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(saved ?? initialLocalState());
  }, []);

  useEffect(() => {
    if (!state) return;
    try { localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state)); } catch { /* private mode: play continues unsaved */ }
  }, [state]);

  function dispatch(a: LocalAction) {
    if (!state) return;
    const r = localReducer(state, a, rng);
    setError(r.error ?? null);
    if (r.state !== state) setState(r.state);
  }

  function reset() {
    try { localStorage.removeItem(LOCAL_STORAGE_KEY); } catch { /* ignore */ }
    setError(null);
    setState(initialLocalState());
  }

  /** A new game with the same players and settings, back at setup so the roster can be changed. */
  function playAgain() {
    if (!state) return;
    setError(null);
    setState({ ...initialLocalState(), players: state.players, settings: state.settings, nextId: state.nextId });
  }

  if (!state) return <p className="cc-status" role="status">Loading the game…</p>;

  return (
    <>
      {state.phase === 'setup' && <Setup state={state} dispatch={dispatch} error={error} />}
      {(state.phase === 'prompt' || state.phase === 'reveal') && <Play state={state} dispatch={dispatch} error={error} />}
      {state.phase === 'finished' && <Finished state={state} onAgain={playAgain} onReset={reset} />}
      {state.phase !== 'setup' && state.phase !== 'finished' && (
        <div className="cc-actions" style={{ marginTop: 40, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
          <Confirm label="End the game" question="End now and show results?" confirmLabel="End and show results" onConfirm={() => dispatch({ type: 'end' })} />
          <Confirm label="Start over" question="Discard this game and its scores?" confirmLabel="Discard" onConfirm={reset} />
        </div>
      )}
    </>
  );
}

function Setup({ state, dispatch, error }: { state: LocalState; dispatch: (a: LocalAction) => void; error: string | null }) {
  const [name, setName] = useState('');
  const rosterError = validateRoster(state.players);
  return (
    <div>
      <section className="cc-section">
        <h2 className="cc-h2">Who is playing?</h2>
        <p className="nm-gloss" style={{ margin: '6px 0 14px' }}>{MIN_PLAYERS} to {MAX_PLAYERS} players. Names can be corrected at any time.</p>
        {state.players.length > 0 && (
          <ul className="cc-roster">
            {state.players.map(p => (
              <li key={p.id}>
                <input aria-label={`Name for ${p.name}`} className="nm-fill" style={{ fontSize: 20 }} defaultValue={p.name} maxLength={NAME_MAX}
                  onBlur={e => { if (e.target.value.trim() !== p.name) dispatch({ type: 'renamePlayer', id: p.id, name: e.target.value }); }} />
                <button type="button" className="nm-link cc-link-btn" onClick={() => dispatch({ type: 'removePlayer', id: p.id })} aria-label={`Remove ${p.name}`}>Remove</button>
              </li>
            ))}
          </ul>
        )}
        {state.players.length < MAX_PLAYERS && (
          <form onSubmit={e => { e.preventDefault(); if (name.trim()) { dispatch({ type: 'addPlayer', name }); setName(''); } }}
            style={{ display: 'flex', gap: 14, alignItems: 'flex-end', marginTop: 14 }}>
            <label style={{ flex: 1, display: 'grid', gap: 2 }}>
              <span className="cc-label">Add a player</span>
              <input className="nm-fill" style={{ fontSize: 20 }} value={name} maxLength={NAME_MAX} autoComplete="off"
                placeholder="nickname" onChange={e => setName(e.target.value)} />
            </label>
            <button type="submit" className="nm-link cc-link-btn" disabled={!name.trim()}>Add</button>
          </form>
        )}
        {error && <p className="cc-error" role="alert" style={{ marginTop: 10 }}>{error}</p>}
      </section>
      <section className="cc-section" style={{ display: 'grid', gap: 18 }}>
        <DeckField value={state.settings.deck} onChange={deck => dispatch({ type: 'settings', deck })} />
        <RoundsField value={state.settings.rounds} onChange={rounds => dispatch({ type: 'settings', rounds })} />
      </section>
      <div className="cc-actions">
        <button type="button" className="nm-cast" disabled={!!rosterError} onClick={() => dispatch({ type: 'start' })}>Deal the first card</button>
        {rosterError && <span className="cc-status" aria-live="polite">{rosterError}</span>}
      </div>
    </div>
  );
}

function Play({ state, dispatch, error }: { state: LocalState; dispatch: (a: LocalAction) => void; error: string | null }) {
  const [selected, setSelected] = useState<string | null>(null);
  const progress = localProgress(state);
  const cardId = state.phase === 'reveal' && state.pending ? state.pending.cardId : state.order[state.cursor];
  const card = cardById(cardId)!;
  const counts = new Map<string, number>();
  for (const a of state.awards) counts.set(a.playerId, (counts.get(a.playerId) ?? 0) + 1);

  const status = (
    <>Round <span className="cc-figure">{progress.round}</span> of <span className="cc-figure">{progress.target}</span>
      {progress.skipped > 0 && <> · skipped <span className="cc-figure">{progress.skipped}</span></>}</>
  );

  if (state.phase === 'reveal' && state.pending) {
    const recipient = state.players.find(p => p.id === state.pending!.playerId)!;
    return (
      <div style={{ display: 'grid', gap: 18 }}>
        <p className="cc-status">{status}</p>
        <CalloutCard face="reveal" card={card} recipient={recipient.name} />
        <div className="cc-actions" style={{ marginTop: 0 }}>
          <button type="button" className="nm-cast" autoFocus onClick={() => { setSelected(null); dispatch({ type: 'next' }); }}>
            {progress.round >= progress.target || progress.remaining <= 1 ? 'Finish and see results' : 'Next card'}
          </button>
          <Confirm label="Undo this award" question={`Take the card back from ${recipient.name}?`} confirmLabel="Undo"
            onConfirm={() => { setSelected(recipient.id); dispatch({ type: 'undo' }); }} />
        </div>
      </div>
    );
  }

  const chosen = state.players.find(p => p.id === selected);
  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <CalloutCard face="prompt" prompt={card.prompt} status={status} />
      <PlayerChoices label="Who gets this card?" selected={selected} onSelect={setSelected}
        players={state.players.map(p => ({ id: p.id, name: p.name }))} />
      {error && <p className="cc-error" role="alert">{error}</p>}
      <div className="cc-actions" style={{ marginTop: 0 }}>
        <button type="button" className="nm-cast" disabled={!chosen} onClick={() => chosen && dispatch({ type: 'award', playerId: chosen.id })}>
          {chosen ? `Give the card to ${chosen.name}` : 'Choose who gets the card'}
        </button>
        <button type="button" className="nm-link cc-link-btn" onClick={() => { setSelected(null); dispatch({ type: 'skip' }); }}>Skip this card</button>
      </div>
      <Disclosure label="Cards given so far">
        <p style={{ margin: 0 }}>
          {state.players.map((p, i) => (
            <span key={p.id}>{i > 0 && '  ·  '}{p.name} <span className="cc-figure">{counts.get(p.id) ?? 0}</span></span>
          ))}
        </p>
      </Disclosure>
    </div>
  );
}

function Finished({ state, onAgain, onReset }: { state: LocalState; onAgain: () => void; onReset: () => void }) {
  const awards = useMemo(() => localAwards(state), [state]);
  const progress = localProgress(state);
  return (
    <div>
      <h2 className="cc-h2">The game is over</h2>
      <p className="cc-lede" style={{ fontSize: 18 }}>
        <span className="cc-figure">{awards.length}</span> card{awards.length === 1 ? '' : 's'} given
        {progress.skipped > 0 && <>, <span className="cc-figure">{progress.skipped}</span> skipped</>}.
      </p>
      <div style={{ marginTop: 22 }}>
        <SocialProfiles players={state.players} awards={awards} />
      </div>
      <div className="cc-actions">
        <button type="button" className="nm-cast" onClick={onAgain}>Play again with these players</button>
        <button type="button" className="nm-link cc-link-btn" onClick={onReset}>New group</button>
        <Link href="/games/cosmic-callout" className="nm-link cc-link-btn">Back to Cosmic Callout</Link>
      </div>
    </div>
  );
}
