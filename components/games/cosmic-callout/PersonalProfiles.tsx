'use client';

import { useMemo, useState } from 'react';
import type { PersonalAward, RoomView } from '@/lib/games/cosmic-callout/room/view';

// The Social Zodiac Profile for a personalized game: for each player, the
// traits the group gave them, set beside their own chart's themes and (on
// their own tab only) the cards where they voted for themselves. A card drawn
// from several placements stays a combination; nothing is folded into a
// single sign. Exploratory, not a verdict.

type Player = { id: string; name: string };

export default function PersonalProfiles({ view, players }: { view: RoomView; players: Player[] }) {
  const [openId, setOpenId] = useState<string>(view.me.id && players.some(p => p.id === view.me.id) ? view.me.id : players[0]?.id ?? '');
  const byPlayer = useMemo(() => {
    const m = new Map<string, PersonalAward[]>();
    for (const a of view.personalAwards) m.set(a.playerId, [...(m.get(a.playerId) ?? []), a]);
    return m;
  }, [view.personalAwards]);
  const open = players.find(p => p.id === openId) ?? players[0];

  const group = view.fit?.group;
  return (
    <div>
      {group && group.total > 0 && (
        <section aria-label="How well the group read the charts" style={{ padding: '4px 0 22px' }}>
          <h3 className="cc-label" style={{ fontWeight: 400, margin: '0 0 6px' }}>Did the group read the charts?</h3>
          <p style={{ margin: 0, fontSize: 20, lineHeight: 1.5 }}>
            <span className="cc-figure" style={{ fontSize: 18 }}>{group.matched}</span> of <span className="cc-figure" style={{ fontSize: 18 }}>{group.total}</span> cards
            went to the person whose chart inspired them.
          </p>
          <p className="nm-gloss" style={{ margin: '4px 0 0' }}>
            Picking at random would land about <span className="cc-figure" style={{ fontSize: 13 }}>{formatCount(group.expected)}</span>.{' '}
            {group.matched >= group.expected * 1.5 + 1 ? 'The group saw what the charts saw.'
              : group.matched > group.expected ? 'A little better than chance.'
                : 'The group saw each other in its own way.'}
          </p>
        </section>
      )}
      {view.fit?.matrix && <ChartGrid view={view} />}
      {view.fit && view.fit.voters.length > 0 && <VoterScores view={view} />}
      {view.fit?.matrixWithheld && (
        <p className="nm-gloss" style={{ margin: '0 0 22px' }}>
          The grid of whose chart went to whom is hidden: one player keeps their chart private, and with everyone else&rsquo;s
          shown it could be worked out.
        </p>
      )}
      <div role="tablist" aria-label="Choose a player" style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 20px', borderBottom: '1px solid var(--line)' }}>
        {players.map(p => (
          <button key={p.id} role="tab" aria-selected={p.id === open?.id} className="nm-tab" style={{ minHeight: 44 }} onClick={() => setOpenId(p.id)}>
            {p.name}{p.id === view.me.id ? ' (you)' : ''}{' '}
            <span className="cc-figure" style={{ fontSize: 13, color: 'var(--fg-dim)' }}>{byPlayer.get(p.id)?.length ?? 0}</span>
          </button>
        ))}
      </div>
      {open && <Profile key={open.id} view={view} player={open} received={byPlayer.get(open.id) ?? []} />}
      <p className="nm-gloss" style={{ margin: '28px 0 0' }}>
        Matches compare each card&rsquo;s placements with a player&rsquo;s chart, leaving out the slow outer-planet signs that
        people of a similar age share. One game is a small sample.
        These are one game&rsquo;s nominations set beside symbolic chart themes: a mirror for conversation, not a measurement.
        Astrology here is for entertainment and reflection, not a validated personality assessment.
      </p>
    </div>
  );
}

/** Who voted for the player whose chart the card came from most often. */
function VoterScores({ view }: { view: RoomView }) {
  const voters = view.fit!.voters;
  const name = (id: string) => (id === view.me.id ? 'You' : view.players.find(p => p.id === id)?.name ?? 'Left');
  const rate = (v: (typeof voters)[number]) => v.right / v.votes;
  // "Best reader" only when someone actually did better than someone else.
  const best = voters.some(v => rate(v) < rate(voters[0])) ? rate(voters[0]) : 0;
  return (
    <section aria-label="Who read the charts best" style={{ padding: '0 0 24px' }}>
      <h3 className="cc-label" style={{ fontWeight: 400, margin: '0 0 4px' }}>Who read the charts best</h3>
      <p className="nm-gloss" style={{ margin: '0 0 4px' }}>
        How often each person voted for the player whose chart the card was written from. Only cards whose chart owner shares
        their source count.
      </p>
      <ul className="cc-hits">
        {voters.map(v => {
          const pct = Math.round((100 * v.right) / v.votes);
          return (
            <li key={v.id}>
              <span className="cc-hits-name">
                {name(v.id)}{best > 0 && rate(v) === best ? <span className="nm-gloss" style={{ fontSize: 15 }}> · best reader</span> : null}
              </span>
              <span>
                <span className="cc-figure">{v.right}</span> of <span className="cc-figure">{v.votes}</span> votes found the chart&rsquo;s owner{' '}
                <span className="cc-figure">({pct}%)</span>; voting at random would find about <span className="cc-figure">{formatCount(v.chance)}</span>.
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * A confusion matrix: rows are the charts behind the cards, columns who the
 * group gave them to. The diagonal is the group reading someone right.
 */
function ChartGrid({ view }: { view: RoomView }) {
  const m = view.fit!.matrix!;
  const name = (id: string) => (id === view.me.id ? 'You' : view.players.find(p => p.id === id)?.name ?? 'Left');
  const rowName = (r: (typeof m.rows)[number]) => (r.source === null ? `${r.players} private charts` : r.source === view.me.id ? 'Your chart' : `${name(r.source)}’s`);
  const max = Math.max(1, ...m.rows.flatMap(r => r.counts));
  return (
    <section aria-label="Whose chart went to whom" style={{ padding: '0 0 24px' }}>
      <h3 className="cc-label" style={{ fontWeight: 400, margin: '0 0 4px' }}>Whose chart went to whom</h3>
      <p className="nm-gloss" style={{ margin: '0 0 12px' }}>
        Each row is the chart a card was written from; each column is who the group gave it to. The outlined squares are cards
        that went back to their own chart.
      </p>
      <div className="cc-grid-scroll">
        <table className="cc-grid">
          <thead>
            <tr>
              <th scope="col"><span className="cc-visually-hidden">Chart</span></th>
              {m.columns.map(id => <th key={id} scope="col">{name(id)}</th>)}
            </tr>
          </thead>
          <tbody>
            {m.rows.map(r => (
              <tr key={r.source ?? 'private'}>
                <th scope="row">{rowName(r)} <span className="cc-figure">{r.total}</span></th>
                {r.counts.map((n, i) => {
                  const own = r.source !== null && m.columns[i] === r.source;
                  return (
                    <td key={m.columns[i]} className={own ? 'cc-grid-own' : undefined}
                      style={{ background: n ? `rgba(201, 161, 74, ${0.08 + 0.32 * (n / max)})` : undefined }}
                      aria-label={`${rowName(r)} ${r.source === null ? '' : 'chart '}to ${name(m.columns[i])}: ${n}${own ? ', its own chart' : ''}`}>
                      {n || <span aria-hidden="true">·</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="cc-hits" aria-label="Hit rate per player">
        {m.rows.filter(r => r.source !== null && r.total > 0).map(r => {
          const who = r.source === view.me.id ? 'you' : name(r.source!);
          const pct = Math.round((100 * r.hits!) / r.total);
          return (
            <li key={r.source}>
              <span className="cc-hits-name">{r.source === view.me.id ? 'You' : name(r.source!)}</span>
              <span>
                <span className="cc-figure">{r.hits}</span> of <span className="cc-figure">{r.total}</span> cards from {r.source === view.me.id ? 'your' : 'their'} chart
                went to {who} <span className="cc-figure">({pct}%)</span>; chance about <span className="cc-figure">{formatCount(r.expected!)}</span>.
                {r.received! > 0 && <> Of the <span className="cc-figure">{r.received}</span> cards {who} received, <span className="cc-figure">{r.receivedOwn}</span> came from {r.source === view.me.id ? 'your' : `${name(r.source!)}’s`} own chart.</>}
              </span>
            </li>
          );
        })}
      </ul>
      {(m.blended > 0 || m.shared > 0) && (
        <p className="nm-gloss" style={{ margin: '8px 0 0' }}>
          {m.blended > 0 && <>{m.blended} card{m.blended === 1 ? ' was' : 's were'} written from two charts and count in both rows. </>}
          {m.shared > 0 && <>{m.shared} tied card{m.shared === 1 ? ' was' : 's were'} shared and count in each column.</>}
        </p>
      )}
    </section>
  );
}

function Profile({ view, player, received }: { view: RoomView; player: Player; received: PersonalAward[] }) {
  const isMe = player.id === view.me.id;
  const themes = isMe ? (view.myChart ? [...view.myChart.chart.placements, ...view.myChart.chart.angles, ...view.myChart.chart.aspects, ...view.myChart.chart.patterns] : null)
    : view.sharedCharts[player.id] ?? null;
  // Whether a card came from this player's own chart is known only to them, or to everyone if they allowed it.
  const ownKnown = (a: PersonalAward) => (isMe ? !!a.card.fromMyChart : a.card.namedSources.includes(player.id));
  const fromOwn = received.filter(ownKnown);
  const light = received.filter(a => a.card.polarity === 'light').length;

  const fit = view.fit?.players[player.id];
  const selfRounds = new Set(isMe ? view.mySelfVotes : []);
  // One entry per card (a shared card has an award for each recipient); "agreed" if it came to me.
  const selfCards = isMe
    ? [...new Map(view.personalAwards.filter(a => selfRounds.has(a.roundId))
        .map(a => [a.roundId, view.personalAwards.find(x => x.roundId === a.roundId && x.playerId === player.id) ?? a])).values()]
    : [];
  const selfAgreed = selfCards.filter(a => a.playerId === player.id).length;

  return (
    <div role="tabpanel" style={{ padding: '22px 0', display: 'grid', gap: 26 }}>
      <div>
        <h3 className="cc-h2">{isMe ? 'Your Social Zodiac Profile' : `${player.name}’s Social Zodiac Profile`}</h3>
        <p className="cc-lede" style={{ fontSize: 18 }}>
          {received.length === 0
            ? 'No cards received this game.'
            : <>The group gave {isMe ? 'you' : player.name} <span className="cc-figure">{received.length}</span> card{received.length === 1 ? '' : 's'}:{' '}
                <span className="cc-figure">{light}</span> light, <span className="cc-figure">{received.length - light}</span> shadow.</>}
        </p>
      </div>

      {received.length > 0 && (
        <section aria-label="Traits the group saw">
          <h4 className="cc-label" style={{ fontWeight: 400, margin: '0 0 8px' }}>How the group saw {isMe ? 'you' : player.name}</h4>
          <ul className="cc-received">
            {received.map(a => (
              <li key={a.roundId}>
                <p style={{ margin: 0, fontSize: 19, color: 'var(--fg)' }}>{a.card.trait} <span className="nm-gloss">· {a.card.polarity === 'light' ? 'light side' : 'shadow side'}</span></p>
                <p style={{ margin: '2px 0 0', fontSize: 16, color: 'var(--fg-muted)' }}>{a.card.prompt}</p>
                <p className="nm-gloss" style={{ margin: '4px 0 0' }}>
                  {a.card.inspiration.join(' + ')}
                  {' · '}{sourceText(a, isMe, ownKnown(a), view)}
                  {a.fit && <> · <span style={{ fontStyle: 'normal', color: a.fit === 'strong' ? 'var(--fg-glyph)' : undefined }}>{fitText(a.fit, isMe ? 'your' : `${player.name}’s`)}</span></>}
                  {a.agreement && a.agreement.validVotes >= 3 && a.agreement.recipientVotes / a.agreement.validVotes >= 0.75 && (
                    <> · strong agreement (<span className="cc-figure" style={{ fontSize: 13 }}>{a.agreement.recipientVotes}/{a.agreement.validVotes}</span>)</>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Chart and group compared">
        <h4 className="cc-label" style={{ fontWeight: 400, margin: '0 0 8px' }}>Chart and group, side by side</h4>
        {themes ? (
          <div style={{ display: 'grid', gap: 10 }}>
            {fit && fit.scored > 0 && (
              <p style={{ margin: 0, fontSize: 19, lineHeight: 1.55 }}>
                {fit.strong + fit.partial === 0
                  ? <>None of the <span className="cc-figure" style={{ fontSize: 17 }}>{fit.scored}</span> cards fit {isMe ? 'your' : `${player.name}’s`} chart.</>
                  : <><span className="cc-figure" style={{ fontSize: 17 }}>{fit.strong + fit.partial}</span> of <span className="cc-figure" style={{ fontSize: 17 }}>{fit.scored}</span> cards
                    {fit.strong === 0 ? ' partly' : ''} fit {isMe ? 'your' : `${player.name}’s`} chart
                    {fit.strong > 0 && fit.partial > 0 && <> (<span className="cc-figure" style={{ fontSize: 15 }}>{fit.strong}</span> closely)</>}
                    {fit.strong > 0 && fit.partial === 0 && ' closely'}.</>}{' '}
                <span className="nm-gloss">Cards handed out at random would fit about <span className="cc-figure" style={{ fontSize: 13 }}>{formatCount(fit.expected)}</span>.</span>
              </p>
            )}
            {received.length > 0 && (
              <p style={{ margin: 0, fontSize: 18, lineHeight: 1.6 }}>
                {fromOwn.length === 0
                  ? `None of the cards the group gave ${isMe ? 'you' : player.name} were written from ${isMe ? 'your' : 'their'} own chart: the group picked up on sides of ${isMe ? 'you' : 'them'} that ${isMe ? 'your' : 'their'} placements didn’t point to.`
                  : fromOwn.length === received.length
                    ? `Every card the group gave ${isMe ? 'you' : player.name} was written from ${isMe ? 'your' : 'their'} own chart: the group recognised ${isMe ? 'you' : 'them'} in ${isMe ? 'your' : 'their'} placements.`
                    : `${fromOwn.length} of ${received.length} cards came from ${isMe ? 'your' : 'their'} own chart (${fromOwn.map(a => a.card.trait.toLowerCase()).join(', ')}); the rest were inspired by other charts, sides of ${isMe ? 'you' : 'them'} the group saw anyway.`}
              </p>
            )}
            <div style={{ marginTop: 6 }}>
              <span className="cc-label" style={{ display: 'block', marginBottom: 2 }}>{isMe ? 'Your' : `${player.name}’s`} chart themes</span>
              <p className="nm-gloss" style={{ margin: 0, lineHeight: 1.6 }}>{themes.join(' · ')}</p>
            </div>
          </div>
        ) : (
          <p className="nm-gloss" style={{ margin: 0 }}>
            {isMe ? 'You didn’t add a chart, so this profile shows only how the group saw you.' : `${player.name}’s chart isn’t shared, so only the group’s view is shown.`}
          </p>
        )}
      </section>

      {isMe && selfCards.length > 0 && (
        <section aria-label="How you saw yourself">
          <h4 className="cc-label" style={{ fontWeight: 400, margin: '0 0 8px' }}>How you saw yourself <span style={{ fontSize: 14 }}>(only you see this)</span></h4>
          <p style={{ margin: '0 0 8px', fontSize: 18, lineHeight: 1.6 }}>
            You voted for yourself on <span className="cc-figure">{selfCards.length}</span> card{selfCards.length === 1 ? '' : 's'}
            {' '}and the group agreed on <span className="cc-figure">{selfAgreed}</span>.
          </p>
          <ul className="cc-received">
            {selfCards.map(a => (
              <li key={a.roundId}>
                <p style={{ margin: 0, fontSize: 17, color: 'var(--fg)' }}>{a.card.trait}</p>
                <p className="nm-gloss" style={{ margin: '2px 0 0' }}>{a.playerId === player.id ? 'The group saw it too.' : 'The group gave this one to someone else.'}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Whose chart a received card's placements came from (named only with consent). */
function sourceText(a: PersonalAward, isMe: boolean, own: boolean, view: RoomView) {
  const total = a.card.namedSources.length + a.card.unnamedSources;
  if (own) return `${total > 1 ? 'partly ' : ''}from ${isMe ? 'your' : 'their'} own chart`;
  const named = a.card.namedSources.filter(id => id !== a.playerId).map(id => view.players.find(p => p.id === id)?.name).filter(Boolean);
  if (named.length) return `from ${named.join(' and ')}’s chart${a.card.unnamedSources ? ' and another' : ''}`;
  return total > 1 ? 'from other players’ charts' : 'from another player’s chart';
}

/** How the card's placements compare with the recipient's own chart. */
const fitText = (fit: 'strong' | 'partial' | 'none', whose: string) =>
  fit === 'strong' ? `also in ${whose} chart` : fit === 'partial' ? `partly echoes ${whose} chart` : `not in ${whose} chart`;

function formatCount(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
