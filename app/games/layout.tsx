import type { Metadata } from 'next';
import Link from 'next/link';
import './games.css';

export const metadata: Metadata = {
  title: { default: 'Games', template: '%s · Natal Matrix' },
};

// The games pages share the site's masthead and ground; sign-in plays no part
// in them, so the account link is left out.
export default function GamesLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-col min-h-screen" style={{ backgroundColor: 'var(--bg)', color: 'var(--fg)' }}>
      <header>
        <div className="am-masthead" style={{ maxWidth: 1240, margin: '0 auto', width: '100%', padding: '18px 40px 16px', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 14 }}>
          <Link href="/" style={{ fontFamily: 'var(--font-display)', fontSize: 25, fontWeight: 500, color: 'var(--fg)', textDecoration: 'none', whiteSpace: 'nowrap' }}>
            Natal Matrix
          </Link>
          <Link href="/games" className="nm-link">Games</Link>
        </div>
      </header>
      {children}
    </main>
  );
}
