import type { Metadata } from 'next';
import Link from 'next/link';
import './games.css';

export const metadata: Metadata = {
  title: { default: 'Games', template: '%s · Natal Matrix' },
};

// The games pages carry their own look (see games.css, scoped to .cc-scope),
// so the rest of the site is unaffected. Sign-in plays no part here.
export default function GamesLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="cc-scope flex flex-col min-h-screen" style={{ backgroundColor: 'var(--bg)', color: 'var(--fg)' }}>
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
