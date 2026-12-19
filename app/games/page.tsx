import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Games',
  description: 'Astrology party games from Natal Matrix, played in the browser with friends.',
};

export default function GamesPage() {
  return (
    <div className="cc-page">
      <h1 className="cc-h1">Games</h1>
      <p className="cc-lede">Played in the browser with the people in the room. No accounts. Birth dates are optional, only for the deck written from your charts.</p>
      <ul style={{ listStyle: 'none', margin: '32px 0 0', padding: 0, borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
        <li style={{ padding: '22px 0' }}>
          <h2 className="cc-h2"><Link href="/games/cosmic-callout" style={{ color: 'var(--fg)', textDecoration: 'underline', textDecorationColor: 'var(--gold)', textDecorationThickness: 1, textUnderlineOffset: 5 }}>Cosmic Callout</Link></h2>
          <p className="cc-lede" style={{ marginTop: 6, fontSize: 18 }}>
            Vote on who in your group is most likely to do something, then see which zodiac archetype the group sees in each other.
          </p>
          <div className="cc-actions">
            <Link href="/games/cosmic-callout" className="nm-cast" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
              Play Cosmic Callout
            </Link>
          </div>
        </li>
      </ul>
    </div>
  );
}
