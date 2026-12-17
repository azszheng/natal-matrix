'use client';

import { useEffect, useState, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { User } from '@supabase/supabase-js';
import SavedChartsDropdown from './SavedChartsDropdown';

export default function AuthHeader({ initialUser }: { initialUser: User | null }) {
  const supabase = useMemo(() => createClient(), []);
  const [user, setUser] = useState<User | null>(initialUser);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, [supabase]);

  async function signOut() {
    await supabase.auth.signOut();
  }

  const linkStyle: React.CSSProperties = {
    fontSize: 16, fontFamily: 'var(--font-display)', color: 'var(--fg-muted)',
    background: 'none', border: 'none', padding: '4px 0', cursor: 'pointer',
    textDecoration: 'underline', textDecorationColor: 'var(--line-chart)', textUnderlineOffset: '0.22em',
  };

  if (!user) {
    return (
      <a href="/auth" style={linkStyle} title="Optional: sign in to save charts">
        Sign in to save charts
      </a>
    );
  }

  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
      <SavedChartsDropdown />
      <span style={{ fontSize: 14, fontFamily: 'var(--font-display)', fontStyle: 'italic', color: 'var(--fg-dim)', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {user.email}
      </span>
      <button onClick={signOut} style={linkStyle}>
        Sign out
      </button>
    </div>
  );
}
