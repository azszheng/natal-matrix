'use client';

import { useId, useState } from 'react';
import { ChevronIcon } from './Icon';

export default function Disclosure({
  label, children, defaultOpen = false,
}: {
  label: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();

  return (
    <div style={{ margin: '0 0 4px' }}>
      <button
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-controls={contentId}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 7,
          background: 'none', border: 'none', cursor: 'pointer',
          fontSize: 17, fontFamily: 'var(--font-display)', fontStyle: 'italic',
          color: 'var(--rubric)', padding: '4px 0',
        }}
      >
        <ChevronIcon open={open} />
        {label}
      </button>
      <div
        id={contentId}
        className="am-disclosure-panel"
        style={{ display: 'grid', gridTemplateRows: open ? '1fr' : '0fr', transition: 'grid-template-rows .22s ease' }}
      >
        <div style={{ overflow: 'hidden' }}>
          <div style={{ marginTop: 10, fontSize: 17, lineHeight: 1.7, color: 'var(--fg-muted)', maxWidth: 680 }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
