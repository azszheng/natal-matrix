'use client';

import { useMemo, useState } from 'react';
import {
  buildProfiles, formatPercent, HIGH_AGREEMENT_MIN_VOTES, HIGH_AGREEMENT_SHARE, profileSummaryText, type PlayerProfile,
} from '@/lib/games/cosmic-callout/profile';
import { SIGN_GLYPH, type Award } from '@/lib/games/cosmic-callout/types';

// "How your group sees you": one profile per player, built only from the cards
// they actually received. Players are listed in roster order, never ranked.

export default function SocialProfiles({ players, awards, meId, showAgreement }: {
  players: { id: string; name: string }[];
  awards: Award[];
  meId?: string;
  showAgreement?: boolean;
}) {
  const profiles = useMemo(() => buildProfiles(players, awards), [players, awards]);
  const [openId, setOpenId] = useState<string>(meId ?? players[0]?.id ?? '');
  const open = profiles.find(p => p.playerId === openId) ?? profiles[0];

  return (
    <div>
      <div role="tablist" aria-label="Choose a player" style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 20px', borderBottom: '1px solid var(--line)' }}>
        {profiles.map(p => (
          <button key={p.playerId} role="tab" aria-selected={p.playerId === open?.playerId} className="nm-tab"
            style={{ minHeight: 44 }} onClick={() => setOpenId(p.playerId)}>
            {p.name}{p.playerId === meId ? ' (you)' : ''}{' '}
            <span className="cc-figure" style={{ fontSize: 13, color: 'var(--fg-dim)' }}>{p.total}</span>
          </button>
        ))}
      </div>
      {open && <Profile key={open.playerId} p={open} isMe={open.playerId === meId} showAgreement={!!showAgreement} />}
      <p className="nm-gloss" style={{ margin: '28px 0 0' }}>
        These are the group&rsquo;s nominations during one game, not measured traits.
        For entertainment and reflection. Zodiac associations are archetypal, not a validated personality assessment.
      </p>
    </div>
  );
}

function Profile({ p, isMe, showAgreement }: { p: PlayerProfile; isMe: boolean; showAgreement: boolean }) {
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');

  async function copy() {
    try {
      await navigator.clipboard.writeText(profileSummaryText(p));
      setCopied('done');
    } catch {
      setCopied('failed');
    }
  }

  if (p.total === 0) {
    return (
      <div role="tabpanel" style={{ padding: '22px 0' }}>
        <h3 className="cc-h2">{p.name}</h3>
        <p className="cc-lede" style={{ fontSize: 18 }}>No cards received yet.</p>
      </div>
    );
  }

  const maxSign = Math.max(...p.signs.map(s => s.count));
  return (
    <div role="tabpanel" style={{ padding: '22px 0' }}>
      <h3 className="cc-h2">How the group sees {isMe ? 'you' : p.name}</h3>
      <p className="cc-lede" style={{ fontSize: 18 }}>
        {p.total} card{p.total === 1 ? '' : 's'} received. The group most often saw{' '}
        {p.dominant.map((s, i) => (
          <span key={s}>{i > 0 && (i === p.dominant.length - 1 ? ' and ' : ', ')}<span style={{ color: 'var(--fg)' }}>{s}</span></span>
        ))}
        {p.dominant.length > 1 ? ', which are tied.' : '.'}
      </p>

      <div style={{ display: 'grid', gap: 26, marginTop: 22 }}>
        <section aria-label="Signs">
          <h4 className="cc-label" style={{ fontWeight: 400, margin: '0 0 8px' }}>Signs</h4>
          <ul className="cc-bars">
            {p.signs.map(s => (
              <li key={s.sign} className="cc-bar" data-zero={s.count === 0}>
                <span aria-hidden="true" style={{ color: 'var(--fg-glyph)' }}>{SIGN_GLYPH[s.sign]}</span>
                <span>{s.sign}</span>
                <span className="cc-bar-track" aria-hidden="true">
                  {s.count > 0 && <span className="cc-bar-fill" style={{ width: `${(s.count / maxSign) * 100}%` }} />}
                </span>
                <span className="cc-figure" style={{ textAlign: 'right' }} aria-label={`${s.count} cards, ${formatPercent(s.percent)}`}>
                  {s.count ? `${s.count} · ${formatPercent(s.percent)}` : '—'}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Light and shadow, and elements" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 22 }}>
          <div>
            <h4 className="cc-label" style={{ fontWeight: 400, margin: '0 0 8px' }}>Light and shadow</h4>
            <p style={{ margin: 0, fontSize: 18, color: 'var(--fg-muted)' }}>
              Light <span className="cc-figure">{p.light.count}</span> <span className="nm-gloss">({formatPercent(p.light.percent)})</span>
              {'  ·  '}
              Shadow <span className="cc-figure">{p.shadow.count}</span> <span className="nm-gloss">({formatPercent(p.shadow.percent)})</span>
            </p>
          </div>
          <div>
            <h4 className="cc-label" style={{ fontWeight: 400, margin: '0 0 8px' }}>Elements</h4>
            <p style={{ margin: 0, fontSize: 18, color: 'var(--fg-muted)' }}>
              {p.elements.map((e, i) => (
                <span key={e.element}>{i > 0 && '  ·  '}{e.element} <span className="cc-figure">{e.count}</span></span>
              ))}
            </p>
          </div>
        </section>

        <section aria-label="Cards received">
          <h4 className="cc-label" style={{ fontWeight: 400, margin: '0 0 8px' }}>Cards received</h4>
          <ul className="cc-received">
            {p.received.map(r => (
              <li key={r.roundId}>
                <p style={{ margin: 0, fontSize: 18, color: 'var(--fg)' }}>{r.card.prompt}</p>
                <p className="nm-gloss" style={{ margin: '4px 0 0' }}>
                  <span style={{ fontStyle: 'normal', color: 'var(--fg-glyph)' }}>{SIGN_GLYPH[r.card.sign]}</span> {r.card.sign}, {r.card.trait}, {r.card.polarity === 'light' ? 'light side' : 'shadow side'}
                  {showAgreement && r.highAgreement && r.agreement && (
                    <> · strong agreement (<span className="cc-figure" style={{ fontSize: 13 }}>{r.agreement.recipientVotes}/{r.agreement.validVotes}</span> votes)</>
                  )}
                </p>
              </li>
            ))}
          </ul>
          {showAgreement && (
            <p className="nm-gloss" style={{ margin: '8px 0 0' }}>
              Strong agreement means at least {Math.round(HIGH_AGREEMENT_SHARE * 100)}% of the valid votes in the deciding vote, with at least {HIGH_AGREEMENT_MIN_VOTES} votes cast. Who voted for whom is never recorded.
            </p>
          )}
        </section>
      </div>

      <div className="cc-actions">
        <button type="button" className="nm-link cc-link-btn" onClick={copy}>
          {copied === 'done' ? 'Copied' : isMe ? 'Copy my results' : `Copy ${p.name}’s results`}
        </button>
        {copied === 'failed' && <span className="cc-status">Copying isn’t available in this browser.</span>}
      </div>
    </div>
  );
}
