'use client';

import { useEffect, useRef, useState } from 'react';
import { leaveBirthHandoff, type BirthHandoff } from '@/lib/birthHandoff';
import type { RoomView } from '@/lib/games/cosmic-callout/room/view';
import type { GeoResult } from '@/lib/astro/types';
import { COMPLETENESS_LABEL } from '@/lib/games/cosmic-callout/personal/types';
import Confirm from './Confirm';
import Disclosure from './Disclosure';

// The lobby for a personalized deck: each player may add their birth details
// (only the date is needed), and the host has the deck written once everyone
// who wants to is in. Birth details go to this site's server only, are used
// once to find the placements that hold across the possible birth window,
// and are not kept.

export type Send = (path: '/chart' | '/deck', method: 'POST' | 'PATCH' | 'DELETE', body?: Record<string, unknown>) => Promise<string | null>;

export default function PersonalLobby({ view, send, setClassic }: { view: RoomView; send: Send; setClassic: () => void }) {
  const p = view.personal;
  if (!p) return null;
  const voters = view.players.filter(x => x.active && x.role === 'player');
  return (
    <section className="cc-section" style={{ display: 'grid', gap: 18, borderTop: '1px solid var(--line)' }}>
      <div>
        <h2 className="cc-h2" style={{ fontSize: 22 }}>A deck written from your charts</h2>
        <p className="cc-lede" style={{ fontSize: 17, marginTop: 6 }}>
          Add your birth date and the cards will be written around the group&rsquo;s placements. It&rsquo;s optional:
          everyone votes and can receive cards either way.
        </p>
      </div>
      {view.me.role === 'player' ? <MyChart view={view} send={send} /> : <p className="nm-gloss" style={{ margin: 0 }}>You&rsquo;re running the game without playing, so your chart isn&rsquo;t used.</p>}
      <ChartRoster players={voters} meId={view.me.id} />
      {view.me.isHost ? <HostDeck view={view} send={send} setClassic={setClassic} /> : <GuestDeckStatus view={view} />}
      <Disclosure label="What happens to my birth details?">
        <p style={{ margin: 0 }}>
          Your birth date (and time and place, if you add them) are sent to the Natal Matrix server once, to work out which
          placements are certain for you. Then they are discarded: they aren&rsquo;t saved, shown to anyone, or sent to the AI.
          Without a birth time, only what holds for the whole day is used, so the rising sign, houses and a Moon that changes sign
          that day are left out. The AI that writes the cards (OpenAI) receives only those placements and aspects, under a random
          letter, never your nickname. No one sees which chart inspired a card until after the vote, and you are named as its
          source only if you allow it. Removing your chart before the game starts deletes it and every card written from it.
          This is astrology as symbolism and entertainment, not a personality assessment.
        </p>
      </Disclosure>
    </section>
  );
}

// ── The player's own chart ──────────────────────────────────────────────────

// The details you last entered, kept only in this page's memory (gone on reload)
// so they can fill in the main chart form. They are never sent anywhere else.
let lastEntered: BirthHandoff | null = null;

function MyChart({ view, send }: { view: RoomView; send: Send }) {
  const mine = view.myChart;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (mine && !editing) {
    const c = mine.chart;
    const run = async (f: () => Promise<string | null>) => { setBusy(true); setError(await f()); setBusy(false); };
    return (
      <div style={{ display: 'grid', gap: 10, paddingTop: 4 }}>
        <p style={{ margin: 0, fontSize: 18, lineHeight: 1.55 }}>
          <span style={{ color: 'var(--gold)' }}>Chart added</span> from your {COMPLETENESS_LABEL[c.completeness]}:{' '}
          <span style={{ color: 'var(--fg-muted)' }}>{summary(c.placements)}</span>
        </p>
        {view.personal?.notInDeck.includes(view.me.id) && (
          <p className="cc-error" role="status" style={{ margin: 0 }}>
            {view.personal.status === 'generating'
              ? 'The deck was already being written when you added this, so it won’t include your chart. The host can rewrite it once it’s done.'
              : 'Your chart was added after the deck was written, so it isn’t in it yet. The host can rewrite the deck to include you.'}
          </p>
        )}
        {lastEntered && (
          <p style={{ margin: 0 }}>
            <a className="nm-link" href="/" target="_blank" rel="noopener" onClick={() => leaveBirthHandoff(lastEntered!)}>
              See your full chart on Natal Matrix
            </a>
            <span className="nm-gloss">{lastEntered.time && lastEntered.place ? ' · opens in a new tab' : ' · opens in a new tab; add your birth time and place there'}</span>
          </p>
        )}
        <Disclosure label="See what’s used">
          <div style={{ display: 'grid', gap: 8 }}>
            <p style={{ margin: 0 }}>{[...c.placements, ...c.angles].join(' · ')}</p>
            {c.aspects.length + c.patterns.length > 0 && <p className="nm-gloss" style={{ margin: 0 }}>{[...c.aspects, ...c.patterns].join(' · ')}</p>}
            {c.excluded.length > 0 && (
              <p className="nm-gloss" style={{ margin: 0 }}>
                Left out: {c.excluded.map(e => { const [what, why] = e.split(': '); return why ? `${what} (${why.replace(/^these /, '')})` : what; }).join('; ')}.
                {c.excluded.some(e => e.startsWith('Moon:')) && c.aspects.some(a => a.includes('Moon')) && ' Your Moon’s sign is uncertain, but the Moon aspects listed hold all day.'}
              </p>
            )}
          </div>
        </Disclosure>
        <label className="cc-option" style={{ fontSize: 17 }}>
          <input type="checkbox" checked={mine.revealSource} disabled={busy}
            onChange={e => run(() => send('/chart', 'PATCH', { revealSource: e.target.checked }))} />
          After each vote, the group may see that a card came from my chart
        </label>
        <div className="cc-actions" style={{ marginTop: 0 }}>
          {view.phase === 'lobby' && <button type="button" className="nm-link cc-link-btn" disabled={busy} onClick={() => setEditing(true)}>Change my birth details</button>}
          {view.phase === 'lobby' && <button type="button" className="nm-link cc-link-btn" disabled={busy} onClick={() => run(() => send('/chart', 'DELETE'))}>Remove my chart</button>}
        </div>
        {error && <p className="cc-error" role="alert">{error}</p>}
      </div>
    );
  }
  if (view.me.lastChartAvailable && !editing) return <ReuseChart send={send} onEnterNew={() => setEditing(true)} />;
  return <BirthForm name={view.me.name} send={send} onDone={() => setEditing(false)} onCancel={mine || view.me.lastChartAvailable ? () => setEditing(false) : undefined} />;
}

/** After "play again": the chart from the last game, reused only if the player agrees again. */
function ReuseChart({ send, onEnterNew }: { send: Send; onEnterNew: () => void }) {
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <p style={{ margin: 0, fontSize: 18 }}>Your chart from the last game is still here. Use it for this game too?</p>
      <label className="cc-option" style={{ fontSize: 17, alignItems: 'flex-start' }}>
        <input type="checkbox" checked={reveal} onChange={e => setReveal(e.target.checked)} style={{ marginTop: 4 }} />
        <span>After each vote, the group may see that a card came from my chart, and my chart themes in the results <span className="nm-gloss">(optional)</span></span>
      </label>
      {error && <p className="cc-error" role="alert">{error}</p>}
      <div className="cc-actions" style={{ marginTop: 0 }}>
        <button type="button" className="nm-cast" disabled={busy}
          onClick={async () => { setBusy(true); setError(await send('/chart', 'POST', { reuse: true, consent: true, revealSource: reveal })); setBusy(false); }}>
          {busy ? 'Adding…' : 'Use my chart again'}
        </button>
        <button type="button" className="nm-link cc-link-btn" disabled={busy} onClick={onEnterNew}>Enter different details</button>
      </div>
    </div>
  );
}

const listNames = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0] ?? '');

/** "Sun in Leo, Venus in Leo, Mars in Aries and 7 more" */
function summary(placements: string[]) {
  const shown = placements.slice(0, 3).map(x => x.replace(/ \(retrograde\)$/, ''));
  const more = placements.length - shown.length;
  return more > 0 ? `${shown.join(', ')} and ${more} more.` : `${shown.join(', ')}.`;
}

/** Who has added a chart, by name, so the host knows who to wait for. */
function ChartRoster({ players, meId }: { players: RoomView['players']; meId: string }) {
  const name = (p: RoomView['players'][number]) => (p.id === meId ? 'you' : p.name);
  const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0]);
  const done = players.filter(p => p.hasChart).map(name);
  const waiting = players.filter(p => !p.hasChart).map(name);
  return (
    <p className="cc-status" aria-live="polite" style={{ fontStyle: 'normal', color: 'var(--fg-muted)' }}>
      {done.length === 0 ? 'No charts added yet.' : <>Charts from <span style={{ color: 'var(--fg)' }}>{list(done)}</span>.</>}
      {waiting.length > 0 && <> Not yet: {list(waiting)} <span className="nm-gloss">(optional)</span>.</>}
    </p>
  );
}

function BirthForm({ name, send, onDone, onCancel }: { name: string; send: Send; onDone: () => void; onCancel?: () => void }) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [placeQuery, setPlaceQuery] = useState('');
  const [place, setPlace] = useState<GeoResult | null>(null);
  const [suggestions, setSuggestions] = useState<GeoResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (place || placeQuery.trim().length < 2) return;
    const mine = ++seq.current;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/geocode?kind=settlement&q=${encodeURIComponent(placeQuery)}`);
        const data: GeoResult[] = res.ok ? await res.json() : [];
        if (mine === seq.current) setSuggestions(Array.isArray(data) ? data.slice(0, 5) : []);
      } catch {
        if (mine === seq.current) setSuggestions([]);
      } finally {
        if (mine === seq.current) setSearching(false);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [placeQuery, place]);

  const today = new Date().toISOString().slice(0, 10);

  return (
    <form style={{ display: 'grid', gap: 14, maxWidth: 460 }} onSubmit={async e => {
      e.preventDefault();
      setBusy(true);
      const err = await send('/chart', 'POST', {
        birth: { date, ...(time ? { time } : {}), ...(place ? { place: { lat: place.lat, lng: place.lng } } : {}) },
        consent: true, revealSource: reveal,
      });
      setBusy(false);
      setError(err);
      if (!err) { lastEntered = { name, date, ...(time ? { time } : {}), ...(place ? { place } : {}) }; onDone(); }
    }}>
      <div>
        <h3 className="cc-h2" style={{ fontSize: 20 }}>Your chart, {name}</h3>
        <p className="nm-gloss" style={{ margin: '4px 0 0' }}>Everyone adds their own, on their own phone. Only the date is needed.</p>
      </div>
      <label style={{ display: 'grid', gap: 2 }}>
        <span className="cc-label">Birth date</span>
        <input className="nm-fill" type="date" required min="1900-01-01" max={today} value={date} onChange={e => setDate(e.target.value)} style={{ fontSize: 19 }} />
      </label>
      <label style={{ display: 'grid', gap: 2 }}>
        <span className="cc-label">Birth time <span style={{ fontSize: 14 }}>(optional)</span></span>
        <input className="nm-fill" type="time" value={time} onChange={e => setTime(e.target.value)} style={{ fontSize: 19 }} />
      </label>
      <div style={{ display: 'grid', gap: 2 }}>
        <label htmlFor="cc-birthplace" className="cc-label">Birthplace <span style={{ fontSize: 14 }}>(optional)</span></label>
        <input id="cc-birthplace" className="nm-fill" value={placeQuery} autoComplete="off" placeholder="City" style={{ fontSize: 19 }}
          onChange={e => { setPlaceQuery(e.target.value); setPlace(null); if (e.target.value.trim().length < 2) setSuggestions([]); }} />
        {suggestions.length > 0 && (
          <ul className="cc-choices" style={{ marginTop: 4 }}>
            {suggestions.map(g => (
              <li key={`${g.lat},${g.lng}`}>
                <button type="button" className="cc-choice" style={{ fontSize: 16 }}
                  onClick={() => { setPlace(g); setPlaceQuery(placeLabel(g)); setSuggestions([]); }}>
                  {placeLabel(g)}
                </button>
              </li>
            ))}
          </ul>
        )}
        {placeQuery && !place && suggestions.length === 0 && placeQuery.trim().length >= 2 && (
          <span className="nm-gloss" aria-live="polite">
            {searching ? 'Searching…' : 'No town or city found yet. Type the full name, or clear this to skip it.'}
          </span>
        )}
        {placeQuery && !place && suggestions.length > 0 && <span className="nm-gloss">Choose your birthplace from the list.</span>}
      </div>
      <p className="nm-gloss" style={{ margin: 0 }}>
        The more you add, the more of your chart can be used. With only a date, cards draw on what&rsquo;s true all day.
      </p>
      <label className="cc-option" style={{ fontSize: 17, alignItems: 'flex-start' }}>
        <input type="checkbox" checked={reveal} onChange={e => setReveal(e.target.checked)} style={{ marginTop: 4 }} />
        <span>After each vote, the group may see that a card came from my chart, and my chart themes in the results <span className="nm-gloss">(optional)</span></span>
      </label>
      {error && <p className="cc-error" role="alert">{error}</p>}
      <div className="cc-actions" style={{ marginTop: 0 }}>
        <button type="submit" className="nm-cast" disabled={busy || !date || (!!placeQuery && !place)}>
          {busy ? 'Working out your chart…' : 'Use my chart for this game'}
        </button>
        {onCancel && <button type="button" className="nm-link cc-link-btn" onClick={onCancel}>Cancel</button>}
      </div>
      <p className="nm-gloss" style={{ margin: 0 }}>
        {!date ? 'Add your birth date to continue.' : placeQuery && !place ? 'Choose a birthplace from the list, or clear it.' : 'Pressing the button agrees to your chart’s placements being used to write this game’s cards.'}
      </p>
    </form>
  );
}

function placeLabel(g: GeoResult) {
  const parts = [g.city, g.region, g.country].filter(Boolean);
  return parts.length >= 2 ? [...new Set(parts)].join(', ') : g.displayName;
}

// ── The deck ────────────────────────────────────────────────────────────────

function HostDeck({ view, send, setClassic }: { view: RoomView; send: Send; setClassic: () => void }) {
  const p = view.personal!;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generating = busy || p.status === 'generating';
  const write = async () => { setBusy(true); setError(await send('/deck', 'POST')); setBusy(false); };

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {p.status === 'ready' && !generating && (
        <p style={{ margin: 0, fontSize: 18 }}>
          <span className="cc-figure" style={{ fontSize: 16 }}>{p.cardCount}</span>{' '}cards are written and sealed until they&rsquo;re dealt.
          {p.stale && p.notInDeck.length === 0 && <span className="nm-gloss"> Charts changed since; cards from removed charts were taken out.</span>}
        </p>
      )}
      {p.status === 'ready' && !generating && p.notInDeck.length > 0 && (
        <p className="cc-error" role="alert" style={{ margin: 0 }}>
          {notInDeckNames(view)} {p.notInDeck.length > 1 ? 'were' : 'was'} added after the deck was written, so {p.notInDeck.length > 1 ? 'they aren’t' : 'it isn’t'} in it.{' '}
          {p.attemptsLeft > 0 ? 'Rewrite the deck to include everyone.' : 'This room has used both deck writes, so it can’t be added.'}
        </p>
      )}
      {generating && (
        <p className="cc-status" role="status" style={{ fontStyle: 'normal', color: 'var(--fg)' }}>
          Writing <span className="cc-figure">{p.size}</span> cards from <span className="cc-figure">{p.chartCount}</span> chart{p.chartCount === 1 ? '' : 's'}. This takes about half a minute.
        </p>
      )}
      {p.status === 'failed' && !generating && (
        <p className="cc-error" role="alert">{p.error ?? 'The deck couldn’t be written.'} {p.attemptsLeft > 0 ? 'You can try once more, or play the classic deck.' : 'Play the classic deck instead.'}</p>
      )}
      {error && <p className="cc-error" role="alert">{error}</p>}
      <div className="cc-actions" style={{ marginTop: 0 }}>
        {!generating && p.attemptsLeft > 0 && (p.status !== 'ready' || p.stale) && p.chartCount > 0 && (() => {
          const label = p.status === 'ready' ? 'Rewrite the deck with the new charts' : p.status === 'failed' ? 'Try writing it again' : `Write the ${p.size}-card deck`;
          const cls = p.status === 'ready' && p.notInDeck.length === 0 ? 'nm-link cc-link-btn' : 'nm-cast';
          // Each write is limited, so check before leaving anyone out.
          const missing = view.players.filter(x => x.active && x.role === 'player' && !x.hasChart);
          const meMissing = missing.some(x => x.id === view.me.id);
          const others = missing.filter(x => x.id !== view.me.id).map(x => x.name);
          if (!missing.length) return <button type="button" className={cls} onClick={write}>{label}</button>;
          const question = meMissing && !others.length ? 'You haven’t added your own chart. Write the deck without it?'
            : `${listNames(meMissing ? ['You', ...others] : others)} ${missing.length > 1 ? 'haven’t' : others.length ? 'hasn’t' : 'haven’t'} added a chart yet. Charts added once writing starts won’t be in the deck. Write it now?`;
          return <Confirm label={label} className={cls} question={question} confirmLabel="Write it now" onConfirm={write} />;
        })()}
        {(p.status === 'failed' || error) && !generating && (
          <button type="button" className="nm-link cc-link-btn" onClick={setClassic}>Play the classic deck instead</button>
        )}
      </div>
      {p.chartCount === 0 && <p className="nm-gloss" style={{ margin: 0 }}>The deck can be written once at least one player has added a chart.</p>}
      {p.status !== 'ready' && p.chartCount > 0 && !generating && (
        <p className="nm-gloss" style={{ margin: 0 }}>Wait until everyone who wants to has added a chart: a room can have its deck written {p.attemptsLeft === 1 ? 'only once more' : 'twice'}.</p>
      )}
    </div>
  );
}

function notInDeckNames(view: RoomView) {
  // "Cal’s chart", "Bea’s and Cal’s charts", "Your chart"
  const ids = view.personal!.notInDeck;
  const owners = listNames(ids.map(id => (id === view.me.id ? 'your' : `${view.players.find(x => x.id === id)?.name ?? 'a player'}’s`)));
  return `${owners.charAt(0).toUpperCase()}${owners.slice(1)} chart${ids.length > 1 ? 's' : ''}`;
}

function GuestDeckStatus({ view }: { view: RoomView }) {
  const p = view.personal!;
  const text = p.status === 'generating' ? 'The host is having the deck written…'
    : p.status === 'ready' ? `The deck is ready: ${p.cardCount} cards.`
      : p.status === 'failed' ? 'The deck couldn’t be written. The host can try again or switch to the classic deck.'
        : 'The host will have the deck written once everyone who wants to has added a chart.';
  return <p className="cc-status" role="status">{text}</p>;
}
