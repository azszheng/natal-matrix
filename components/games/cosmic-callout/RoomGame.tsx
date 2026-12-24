'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { RoomView } from '@/lib/games/cosmic-callout/room/view';
import type { RoomSettings } from '@/lib/games/cosmic-callout/room/engine';
import { MIN_PLAYERS, NAME_MAX, type DeckChoice, type RoundsChoice } from '@/lib/games/cosmic-callout/types';
import Disclosure from './Disclosure';
import CalloutCard from './CalloutCard';
import Confirm from './Confirm';
import InviteQr from './InviteQr';
import PlayerChoices from './PlayerChoices';
import SocialProfiles from './SocialProfiles';
import { DeckField, DeckModeField, RoundsField } from './Settings';
import PersonalLobby, { type Send } from './PersonalLobby';
import PersonalProfiles from './PersonalProfiles';
import { clearToken, useRoom, type Peek } from './roomClient';

// A private multiplayer room. This component never decides anything: it shows
// the server's view for this device and sends requests. Votes, tallies,
// awards and phase changes all happen on the server.

type Act = (body: Record<string, unknown>) => Promise<string | null>;

export default function RoomGame({ code, personalEnabled }: { code: string; personalEnabled: boolean }) {
  const { conn, act, join, send } = useRoom(code);

  if (conn.state === 'loading') return <p className="cc-status" role="status">Connecting to room <span className="cc-figure">{code}</span>…</p>;
  if (conn.state === 'gone') return <Gone message={conn.message} />;
  if (conn.state === 'join') return <JoinRoom code={code} peek={conn.peek} initialError={conn.error} join={join} />;
  return <Live view={conn.view} offline={conn.offline} act={act} send={send} personalEnabled={personalEnabled} />;
}

function Gone({ message }: { message: string }) {
  return (
    <div>
      <h1 className="cc-h1" style={{ fontSize: 34 }}>This room isn&rsquo;t available</h1>
      <p className="cc-lede" style={{ fontSize: 18 }}>{message}</p>
      <div className="cc-actions"><Link href="/games/cosmic-callout" className="nm-cast" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Start or join another game</Link></div>
    </div>
  );
}

function JoinRoom({ code, peek, initialError, join }: { code: string; peek: Peek | null; initialError?: string; join: (n: string) => Promise<string | null> }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [busy, setBusy] = useState(false);
  const closed = peek && !peek.joinable;
  return (
    <div>
      <h1 className="cc-h1" style={{ fontSize: 'clamp(30px, 7vw, 42px)' }}>Join Cosmic Callout</h1>
      <p className="cc-lede" style={{ fontSize: 18 }}>
        Room <span className="cc-figure" style={{ fontSize: 17 }}>{code}</span>
        {peek && <> · <span className="cc-figure" style={{ fontSize: 15 }}>{peek.playerCount}</span> of <span className="cc-figure" style={{ fontSize: 15 }}>{peek.maxPlayers}</span> players here</>}
      </p>
      {closed ? (
        <>
          <p className="cc-error" style={{ marginTop: 18 }}>
            {peek.finished ? 'This game has ended. The host can start another one in this room, and then you can join.' : 'This room is full.'}
          </p>
          <div className="cc-actions">
            <Link href="/games/cosmic-callout" className="nm-link cc-link-btn">Start your own game</Link>
          </div>
        </>
      ) : (
        <form style={{ marginTop: 24, display: 'grid', gap: 16, maxWidth: 420 }} onSubmit={async e => {
          e.preventDefault();
          setBusy(true);
          setError(await join(name));
          setBusy(false);
        }}>
          <label style={{ display: 'grid', gap: 2 }}>
            <span className="cc-label">Your nickname</span>
            <input className="nm-fill" style={{ fontSize: 22 }} value={name} maxLength={NAME_MAX} autoComplete="nickname" autoFocus
              onChange={e => setName(e.target.value)} />
          </label>
          <p className="nm-gloss" style={{ margin: 0 }}>No account or email. The nickname is only seen by this room.</p>
          {peek?.started && (
            <p style={{ margin: 0, fontSize: 17, color: 'var(--fg-muted)' }}>The game is already under way. You&rsquo;ll start voting from the next card.</p>
          )}
          {peek?.personal && !peek.started && (
            <p style={{ margin: 0, fontSize: 17, lineHeight: 1.55, color: 'var(--fg-muted)' }}>
              This game&rsquo;s cards are written from the players&rsquo; charts. After joining you can add your birth date (optional).
            </p>
          )}
          {error && <p className="cc-error" role="alert">{error}</p>}
          <div className="cc-actions" style={{ marginTop: 0 }}>
            <button type="submit" className="nm-cast" disabled={busy || !name.trim()}>{busy ? 'Joining…' : 'Join the game'}</button>
          </div>
        </form>
      )}
    </div>
  );
}

function useAction(act: Act) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(await act(body));
    setBusy(false);
  };
  return { run, error, busy, setError };
}

function Live({ view, offline, act, send, personalEnabled }: { view: RoomView; offline: boolean; act: Act; send: Send; personalEnabled: boolean }) {
  const { run, error, busy } = useAction(act);
  const names = useMemo(() => new Map(view.players.map(p => [p.id, p.name])), [view.players]);

  if (view.me.removed) return <Gone message={view.me.left ? 'You left this game.' : 'The host removed you from this game. Your earlier cards stay in the group’s results.'} />;
  const leave = async () => {
    const err = await act({ type: 'leave' });
    if (!err) { clearToken(view.code); window.location.assign('/games/cosmic-callout'); }
  };

  return (
    <div style={{ display: 'grid', gap: 22 }}>
      {offline && <p className="cc-status" role="status">Reconnecting… your place in the game is kept.</p>}
      {view.paused && view.phase !== 'finished' && (
        <p className="cc-status" role="status" style={{ color: 'var(--rubric)', fontStyle: 'normal' }}>
          The host has paused the game.
        </p>
      )}
      {view.me.canClaimHost && (
        <div className="cc-status" role="status" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'center', fontStyle: 'normal', color: 'var(--fg)' }}>
          <span>The host seems to be away.</span>
          <button type="button" className="nm-link cc-link-btn" disabled={busy} onClick={() => run({ type: 'claimHost' })}>Take over as host</button>
        </div>
      )}
      {view.phase === 'lobby' && <Lobby view={view} run={run} busy={busy} send={send} personalEnabled={personalEnabled} leave={leave} />}
      {(view.phase === 'voting' || view.phase === 'runoff') && <Voting key={`${view.live?.roundId}:${view.live?.stage}`} view={view} run={run} busy={busy} names={names} />}
      {view.phase === 'hostTiebreak' && <Tiebreak key={view.live?.roundId} view={view} run={run} busy={busy} names={names} />}
      {view.phase === 'reveal' && <Reveal key={view.reveal?.roundId} view={view} run={run} busy={busy} names={names} />}
      {view.phase === 'finished' && <Finished view={view} run={run} />}
      {error && <p className="cc-error" role="alert">{error}</p>}
      {view.phase !== 'lobby' && view.phase !== 'finished' && <InPlayExtras view={view} run={run} leave={leave} />}
    </div>
  );
}

// ── Lobby ────────────────────────────────────────────────────────────────────

function Lobby({ view, run, busy, send, personalEnabled, leave }: { view: RoomView; run: (b: Record<string, unknown>) => Promise<void>; busy: boolean; send: Send; personalEnabled: boolean; leave: () => void }) {
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setOrigin(window.location.origin), []);
  const link = origin ? `${origin}/games/cosmic-callout/room/${view.code}` : '';
  const voters = view.players.filter(p => p.active && p.role === 'player').length;
  const isHost = view.me.isHost;
  const s = view.settings;
  const set = (settings: Partial<RoomSettings>) => run({ type: 'settings', settings });
  const personal = s.mode === 'personal';
  const deckReady = !personal || view.personal?.status === 'ready';
  const chartSection = <PersonalLobby view={view} send={send} setClassic={() => set({ mode: 'classic' })} />;

  return (
    <>
      <section>
        <h1 className="cc-h1" style={{ fontSize: 'clamp(30px, 7vw, 42px)' }}>{isHost ? 'Invite your group' : 'You’re in'}</h1>
        <p className="cc-lede" style={{ fontSize: 18 }}>
          {isHost ? 'Friends join on their own phones with this code or link. No account needed.' : 'Waiting for the host to start the game.'}
        </p>
      </section>

      {personal && !isHost && chartSection}

      <section className="cc-section" style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'center', borderTop: '1px solid var(--line)' }}>
        <div style={{ display: 'grid', gap: 6, flex: '1 1 260px' }}>
          <span className="cc-label">Room code</span>
          <span className="cc-code">{view.code}</span>
          {link && (
            <div className="cc-actions" style={{ marginTop: 4 }}>
              <button type="button" className="nm-link cc-link-btn" onClick={async () => {
                try {
                  if (navigator.share) await navigator.share({ title: 'Cosmic Callout', text: `Join my Cosmic Callout game: room ${view.code}`, url: link });
                  else { await navigator.clipboard.writeText(link); setCopied(true); }
                } catch { /* share sheet dismissed */ }
              }}>{copied ? 'Link copied' : 'Share the link'}</button>
            </div>
          )}
        </div>
        {link && <InviteQr url={link} />}
      </section>

      <section className="cc-section" style={{ borderTop: '1px solid var(--line)' }}>
        <h2 className="cc-h2" style={{ fontSize: 22 }}>Players <span className="cc-figure" style={{ fontSize: 15 }}>{view.players.filter(p => p.active).length}/{s.maxPlayers}</span></h2>
        <ul className="cc-roster" style={{ marginTop: 10 }}>
          {view.players.filter(p => p.active).map(p => (
            <li key={p.id} style={{ justifyContent: 'space-between', fontSize: 19 }}>
              <span>
                {p.name}
                {p.isHost && <span className="cc-tag"> host{p.role === 'spectator' ? ', scorekeeping' : ''}</span>}
                {p.id === view.me.id && <span className="cc-tag"> you</span>}
                {personal && p.hasChart && <span className="cc-tag" style={{ color: 'var(--gold)' }}> · chart added</span>}
                {!p.connected && <span className="cc-tag"> away</span>}
              </span>
              {isHost && !p.isHost && (
                <span style={{ display: 'inline-flex', gap: 16 }}>
                  <Confirm label="Make host" question={`Make ${p.name} the host?`} confirmLabel="Make host" onConfirm={() => run({ type: 'makeHost', playerId: p.id })} />
                  <Confirm label="Remove" question={`Remove ${p.name}?`} confirmLabel="Remove" onConfirm={() => run({ type: 'remove', playerId: p.id })} />
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {isHost ? (
        <>
          <section className="cc-section" style={{ display: 'grid', gap: 18, borderTop: '1px solid var(--line)' }}>
            <h2 className="cc-h2" style={{ fontSize: 22 }}>The deck</h2>
            {(personalEnabled || personal) && (
              <DeckModeField mode={s.mode ?? 'classic'} size={s.personalSize ?? 24} onChange={v => set(v)}
                disabled={busy || view.personal?.status === 'generating'} />
            )}
            {!personal && <DeckField value={s.deck} onChange={(deck: DeckChoice) => set({ deck })} disabled={busy} />}
            {!personal && <RoundsField value={s.rounds} onChange={(rounds: RoundsChoice) => set({ rounds })} disabled={busy} />}
          </section>
          {personal && chartSection}
          <section className="cc-section" style={{ display: 'grid', gap: 10, borderTop: '1px solid var(--line)' }}>
            <h2 className="cc-h2" style={{ fontSize: 22 }}>Voting</h2>
            <p style={{ margin: 0, fontSize: 17, color: 'var(--fg-muted)' }}>{votingSummary(s)}</p>
            <Disclosure label="Change voting and your role">
              <div style={{ display: 'grid', gap: 18 }}>
                <fieldset className="cc-field" disabled={busy}>
                  <legend>Voting</legend>
                  <label className="cc-option"><input type="checkbox" checked={s.allowSelfVote} onChange={e => set({ allowSelfVote: e.target.checked })} /> Players may vote for themselves</label>
                  <label className="cc-option"><input type="checkbox" checked={s.showVoteTotals} onChange={e => set({ showVoteTotals: e.target.checked })} /> Show vote totals after each reveal</label>
                  {s.showVoteTotals && <p className="nm-gloss" style={{ margin: 0 }}>Totals never say who voted for whom, but in a small group they can hint at it.</p>}
                </fieldset>
                <fieldset className="cc-field" disabled={busy}>
                  <legend>You, the host</legend>
                  <div className="cc-options">
                    <label className="cc-option"><input type="radio" name="cc-host" checked={s.hostRole === 'player'} onChange={() => set({ hostRole: 'player' })} /> Play and vote</label>
                    <label className="cc-option"><input type="radio" name="cc-host" checked={s.hostRole === 'spectator'} onChange={() => set({ hostRole: 'spectator' })} /> Run the game only</label>
                  </div>
                </fieldset>
              </div>
            </Disclosure>
          </section>
        </>
      ) : (
        <section className="cc-section" style={{ display: 'grid', gap: 18, borderTop: '1px solid var(--line)' }}>
          <h2 className="cc-h2" style={{ fontSize: 22 }}>Settings</h2>
          <p style={{ margin: 0, fontSize: 18, color: 'var(--fg-muted)' }}>
            {personal
              ? <>A deck of <span className="cc-figure">{s.personalSize ?? 24}</span> cards written from the group&rsquo;s charts.{' '}</>
              : <>{s.deck === 'full' ? 'Full deck' : s.deck === 'light' ? 'Light cards only' : 'Shadow cards only'},{' '}
                {s.rounds === 'unlimited' ? 'until the host stops' : <><span className="cc-figure">{s.rounds}</span> rounds</>}.{' '}</>}
            {votingSummary(s)}
          </p>
        </section>
      )}

      <PrivacyNote personal={personal} />
      {!isHost && (
        <div className="cc-actions" style={{ marginTop: 0 }}>
          <Confirm label="Leave this game" question="Leave the room? Your chart and anything written from it are deleted." confirmLabel="Leave" onConfirm={leave} />
        </div>
      )}
      {isHost && (
        // Kept in reach at the bottom of the screen while the host scrolls the lobby.
        <div className="cc-startbar">
          <button type="button" className="nm-cast" disabled={busy || voters < MIN_PLAYERS || !deckReady} onClick={() => run({ type: 'start' })}>Start the game</button>
          <span className="cc-status" aria-live="polite">
            {voters < MIN_PLAYERS ? `Waiting for at least ${MIN_PLAYERS} voting players (${voters} so far).`
              : !deckReady ? (view.personal?.status === 'generating' ? 'The deck is being written…' : 'Write the deck first, or switch to classic cards.')
                : personal && view.personal?.notInDeck.length && view.personal.status === 'ready' ? 'A chart isn’t in the deck yet. Rewrite it above, or start without it.'
                  : `${voters} players ready.`}
          </span>
        </div>
      )}
    </>
  );
}

function votingSummary(s: RoomSettings) {
  return `${s.allowSelfVote ? 'Players may vote for themselves.' : 'No voting for yourself.'} ${s.showVoteTotals ? 'Vote totals are shown after each reveal.' : 'Only the winner of each card is shown.'}${s.hostRole === 'spectator' ? ' You run the game without playing.' : ''}`;
}

function PrivacyNote({ personal }: { personal?: boolean }) {
  return (
    <Disclosure label="How private are the votes?">
      <p style={{ margin: 0 }}>
        Votes are anonymous to other players: no one in the room, the host included, can see who voted for whom. Each vote is
        checked and counted on the Natal Matrix server and kept there with the room; it is never shown to anyone in the game.
        If a room shows vote totals, a small group may still be able to guess, so this is anonymity from each other, not a
        guarantee.
        {personal && ' In a personalized game, if you vote for yourself, your own results page (which only you see) says so. Each player’s count of votes that went to the card’s chart owner is shown to everyone at the end (only cards whose chart owner shares their source count), so the results can hint at how someone voted.'}
        {' '}Rooms, nicknames, votes{personal ? ', charts and cards' : ''} are deleted 24 hours after the last activity.
      </p>
    </Disclosure>
  );
}

// ── Voting ───────────────────────────────────────────────────────────────────

function roundStatus(view: RoomView) {
  return <>Round <span className="cc-figure">{view.progress.round}</span> of <span className="cc-figure">{view.progress.target}</span></>;
}

function Voting({ view, run, busy, names }: { view: RoomView; run: (b: Record<string, unknown>) => Promise<void>; busy: boolean; names: Map<string, string> }) {
  const live = view.live!;
  const [selected, setSelected] = useState<string | null>(null);
  const runoff = live.stage === 'runoff';
  const tied = live.candidates.map(id => names.get(id)).filter(Boolean).join(' and ');
  const chosen = selected ? names.get(selected) : null;
  const canClose = live.votesCast >= live.minVotes;

  return (
    <>
      {runoff && (
        <p className="cc-status" role="status" style={{ fontStyle: 'normal', color: 'var(--fg)' }}>
          A tie between {tied}. Vote again, choosing between them.
        </p>
      )}
      <CalloutCard face="prompt" prompt={live.card.prompt} status={roundStatus(view)} />
      {live.iCanVote && !live.iHaveVoted && (
        <>
          <PlayerChoices label="Your vote" selected={selected} onSelect={setSelected} disabled={busy || view.paused}
            players={live.candidates.map(id => ({
              id, name: names.get(id) ?? '', note: id === view.me.id ? '(you)' : undefined, disabled: !live.choices.includes(id),
            }))} />
          {!view.settings.allowSelfVote && <p className="nm-gloss" style={{ margin: 0 }}>Voting for yourself is turned off in this room.</p>}
          <div className="cc-actions" style={{ marginTop: 0 }}>
            <button type="button" className="nm-cast" disabled={!selected || busy || view.paused}
              onClick={() => selected && run({ type: 'vote', candidateId: selected })}>
              {busy ? 'Sending your vote…' : chosen ? `Submit my vote for ${chosen}` : 'Choose someone'}
            </button>
          </div>
          <p className="nm-gloss" style={{ margin: 0 }}>You can change your choice until you submit. After that it is final for this card.</p>
        </>
      )}
      {live.iHaveVoted && <p className="cc-status" role="status" style={{ color: 'var(--fg)', fontStyle: 'normal' }}>Your vote is in. Waiting for the others.</p>}
      {!live.iCanVote && !live.iHaveVoted && (
        <p className="cc-status">
          {view.me.role === 'spectator' ? 'You’re running the game, so you don’t vote.' : 'You joined during this card, so you’ll start voting from the next one.'}
        </p>
      )}

      <div>
        <p className="cc-status" aria-live="polite" style={{ margin: 0 }}>
          <span className="cc-figure">{live.votesCast}</span> of <span className="cc-figure">{live.eligibleCount}</span> votes in
          {live.waitingOnConnected === 0 && live.votesCast < live.eligibleCount && ' · everyone still connected has voted'}
        </p>
        {/* Who has voted, never for whom: so the room can see who it's waiting on. */}
        <ul className="cc-voted" aria-label="Who has voted">
          {live.eligibleIds.map(id => {
            const done = live.votedIds.includes(id);
            const away = !view.players.find(p => p.id === id)?.connected;
            return (
              <li key={id} className={done ? 'is-done' : undefined}>
                <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                  {done ? <path d="M2.5 6.5 5 9l4.5-6" /> : <circle cx={6} cy={6} r={1.5} fill="currentColor" stroke="none" />}
                </svg>{' '}
                {id === view.me.id ? 'You' : names.get(id)}
                <span className="cc-visually-hidden">{done ? ' has voted' : ' hasn’t voted yet'}</span>
                {!done && away && <span className="cc-tag"> away</span>}
              </li>
            );
          })}
        </ul>
      </div>

      {view.me.isHost && (
        <div className="cc-actions" style={{ marginTop: 0, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
          {canClose ? (
            <Confirm label="Close voting now" confirmLabel="Close and reveal"
              question={`${live.eligibleCount - live.votesCast} player${live.eligibleCount - live.votesCast === 1 ? '' : 's'} will count as not voting. Close now?`}
              onConfirm={() => run({ type: 'close' })} />
          ) : (
            <span className="cc-status">Voting can be closed early once <span className="cc-figure">{live.minVotes}</span> votes are in.</span>
          )}
          <Confirm label="Skip this card" question="Skip this card for everyone?" confirmLabel="Skip" onConfirm={() => run({ type: 'skip' })} />
          {live.votesCast > 0 && (
            <Confirm label="Start this vote again" question="Clear every vote on this card?" confirmLabel="Clear votes" onConfirm={() => run({ type: 'reset' })} />
          )}
        </div>
      )}
    </>
  );
}

function Tiebreak({ view, run, busy, names }: { view: RoomView; run: (b: Record<string, unknown>) => Promise<void>; busy: boolean; names: Map<string, string> }) {
  const live = view.live!;
  const [selected, setSelected] = useState<string | null>(null);
  const tied = live.candidates.map(id => names.get(id)).join(' and ');
  return (
    <>
      <CalloutCard face="prompt" prompt={live.card.prompt} status={roundStatus(view)} />
      <p className="cc-status" role="status" style={{ fontStyle: 'normal', color: 'var(--fg)' }}>
        The runoff tied too, between {tied}. {view.me.isHost ? 'As host, choose who gets the card. Everyone will see that you broke the tie.' : 'The host will choose between them, and the reveal will say so.'}
      </p>
      {view.me.isHost && (
        <>
          <PlayerChoices label="Break the tie" selected={selected} onSelect={setSelected} disabled={busy}
            players={live.candidates.map(id => ({ id, name: names.get(id) ?? '' }))} />
          <div className="cc-actions" style={{ marginTop: 0 }}>
            <button type="button" className="nm-cast" disabled={!selected || busy} onClick={() => selected && run({ type: 'tiebreak', candidateId: selected })}>
              {selected ? `Give the card to ${names.get(selected)}` : 'Choose one'}
            </button>
            <Confirm label="Skip this card" question="Skip this card for everyone?" confirmLabel="Skip" onConfirm={() => run({ type: 'skip' })} />
          </div>
        </>
      )}
    </>
  );
}

// ── Reveal ───────────────────────────────────────────────────────────────────

function Reveal({ view, run, busy, names }: { view: RoomView; run: (b: Record<string, unknown>) => Promise<void>; busy: boolean; names: Map<string, string> }) {
  const r = view.reveal;
  const ids = r ? (r.recipientIds?.length ? r.recipientIds : [r.recipientId]) : [];
  const isMe = ids.includes(view.me.id);
  // A short beat before the card turns: the moment everyone has been waiting for.
  const [beat, setBeat] = useState(true);
  useEffect(() => { const t = setTimeout(() => setBeat(false), 1400); return () => clearTimeout(t); }, []);
  useEffect(() => { if (!beat && isMe) navigator.vibrate?.([60, 50, 140]); }, [beat, isMe]);
  if (!r) return null;
  const recipients = ids.map(id => names.get(id) ?? 'Someone');
  const shared = recipients.length > 1;
  const voters = view.players.filter(p => p.active && p.role === 'player').length;
  const wholeRoom = shared && voters >= 3 && ids.length >= voters;
  const recipientText = recipients.length > 2 ? `${recipients.slice(0, -1).join(', ')} and ${recipients.at(-1)}` : recipients.join(' and ');
  const note = r.decidedBy === 'host'
    ? 'The vote and the runoff both tied, so the host broke the tie.'
    : <>{r.decidedBy === 'runoff' ? 'Decided in a runoff. ' : ''}{shared && !wholeRoom ? 'A tie, so the card is shared. ' : ''}
        <span className="cc-figure" style={{ fontSize: 13 }}>{r.validVotes}</span> of <span className="cc-figure" style={{ fontSize: 13 }}>{r.eligibleCount}</span> players voted
        {r.abstentions ? <>; <span className="cc-figure" style={{ fontSize: 13 }}>{r.abstentions}</span> did not</> : ''}.</>;
  const last = view.progress.awarded >= view.progress.target || view.progress.remaining === 0;
  if (beat) {
    return (
      <>
        <p className="cc-status">{roundStatus(view)}</p>
        <div className="cc-beat"><CalloutCard face="prompt" prompt={r.card.prompt} status="All votes are in. Turning the card…" /></div>
      </>
    );
  }
  return (
    <>
      <p className="cc-status">{roundStatus(view)}</p>
      <CalloutCard face="reveal" card={r.card} recipient={recipientText} shared={shared} isMe={isMe} wholeRoom={wholeRoom} note={note} names={names} />
      {r.totals && (
        <div>
          <span className="cc-label">Vote totals</span>
          <p style={{ margin: '4px 0 0', fontSize: 18, color: 'var(--fg-muted)' }}>
            {Object.entries(r.totals).sort((a, b) => b[1] - a[1]).map(([id, n], i) => (
              <span key={id}>{i > 0 && '  ·  '}{names.get(id)} <span className="cc-figure">{n}</span></span>
            ))}
          </p>
        </div>
      )}
      {view.me.isHost ? (
        <div className="cc-actions" style={{ marginTop: 0 }}>
          <button type="button" className="nm-cast" disabled={busy} onClick={() => run({ type: 'next' })}>{last ? 'Finish and see results' : 'Next card'}</button>
        </div>
      ) : (
        <p className="cc-status">Waiting for the host to deal the next card.</p>
      )}
    </>
  );
}

// ── During play ──────────────────────────────────────────────────────────────

function InPlayExtras({ view, run, leave }: { view: RoomView; run: (b: Record<string, unknown>) => Promise<void>; leave: () => void }) {
  const all = [...view.awards, ...view.personalAwards];
  const players = view.players.filter(p => p.role === 'player' || all.some(a => a.playerId === p.id));
  const counts = new Map<string, number>();
  for (const a of all) counts.set(a.playerId, (counts.get(a.playerId) ?? 0) + 1);
  return (
    <div style={{ display: 'grid', gap: 4, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
      <Disclosure label="Cards given so far">
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {players.map(p => (
            <li key={p.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, minHeight: 40, alignItems: 'center', borderBottom: '1px solid var(--line)' }}>
              <span>{p.name}{!p.active && <span className="cc-tag"> left</span>}{p.active && !p.connected && <span className="cc-tag"> away</span>}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 14 }}>
                <span className="cc-figure">{counts.get(p.id) ?? 0}</span>
                {view.me.isHost && !p.isHost && p.active && view.phase === 'reveal' && (
                  <Confirm label="Remove" question={`Remove ${p.name}? Their cards stay in the results.`} confirmLabel="Remove" onConfirm={() => run({ type: 'remove', playerId: p.id })} />
                )}
              </span>
            </li>
          ))}
        </ul>
        {view.progress.skipped > 0 && <p style={{ margin: '8px 0 0' }}>Skipped cards: <span className="cc-figure">{view.progress.skipped}</span></p>}
      </Disclosure>
      {view.awards.length > 0 && (
        <Disclosure label="Results so far">
          <SocialProfiles players={players} awards={view.awards} meId={view.me.id} showAgreement={view.settings.showVoteTotals} />
        </Disclosure>
      )}
      {view.personalAwards.length > 0 && (
        <Disclosure label="Results so far">
          <PersonalProfiles view={view} players={players} />
        </Disclosure>
      )}
      {view.me.isHost && (
        <div className="cc-actions" style={{ marginTop: 6 }}>
          <button type="button" className="nm-link cc-link-btn" onClick={() => run({ type: view.paused ? 'resume' : 'pause' })}>{view.paused ? 'Resume the game' : 'Pause the game'}</button>
          <Confirm label="End the game" question="End the game for everyone and show results?" confirmLabel="End the game" onConfirm={() => run({ type: 'end' })} />
        </div>
      )}
      {!view.me.isHost && (
        <div className="cc-actions" style={{ marginTop: 6 }}>
          <Confirm label="Leave the game" question="Leave for good? Your earlier cards stay in the results." confirmLabel="Leave" onConfirm={leave} />
        </div>
      )}
    </div>
  );
}

function Finished({ view, run }: { view: RoomView; run: (b: Record<string, unknown>) => Promise<void> }) {
  const personal = view.personalAwards.length > 0 || view.settings.mode === 'personal';
  const players = view.players.filter(p => p.role === 'player' || [...view.awards, ...view.personalAwards].some(a => a.playerId === p.id));
  return (
    <>
      <section>
        <h1 className="cc-h1" style={{ fontSize: 'clamp(30px, 7vw, 42px)' }}>How the group sees each other</h1>
        <p className="cc-lede" style={{ fontSize: 18 }}>
          <span className="cc-figure">{view.progress.awarded}</span> card{view.progress.awarded === 1 ? '' : 's'} given
          {view.progress.skipped > 0 && <>, <span className="cc-figure">{view.progress.skipped}</span> skipped</>}.
          These results stay here until the room closes, 24 hours after the last activity. Nothing is posted anywhere.
        </p>
      </section>
      {personal
        ? <PersonalProfiles view={view} players={players} />
        : <SocialProfiles players={players} awards={view.awards} meId={view.me.id} showAgreement={view.settings.showVoteTotals} />}
      {view.me.isHost ? (
        <div className="cc-actions" style={{ display: 'grid', gap: 10, justifyItems: 'start' }}>
          <Confirm className="nm-cast" label="Play again with everyone" confirmLabel="Play again"
            question={personal ? 'Start a new game in this room? These results are cleared, and everyone can reuse their chart with one tap.' : 'Start a new game in this room? These results are cleared.'}
            onConfirm={() => run({ type: 'again' })} />
          <span className="nm-gloss">Everyone stays in the room, so no one has to join again.</span>
          <Link href="/games/cosmic-callout" className="nm-link cc-link-btn">Start a different room</Link>
        </div>
      ) : (
        <div className="cc-actions" style={{ display: 'grid', gap: 10, justifyItems: 'start' }}>
          <p className="cc-status" style={{ margin: 0 }}>If the host starts another game, this page will take you back to the room.</p>
          <Link href="/games/cosmic-callout" className="nm-link cc-link-btn">Start your own game</Link>
        </div>
      )}
    </>
  );
}
