'use client';

import { useId, useState } from 'react';

// The games' own expandable section, so the game keeps its look without
// changing the site-wide Disclosure used by the chart pages.
export default function Disclosure({ label, children, defaultOpen = false }: { label: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();
  return (
    <div style={{ margin: '0 0 4px' }}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={contentId} className="cc-disclosure">
        <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.25}
          strokeLinecap="round" strokeLinejoin="round" className="cc-chevron" style={{ transform: open ? 'rotate(90deg)' : 'none' }}>
          <path d="M4.5 2.5 8 6l-3.5 3.5" />
        </svg>
        {label}
      </button>
      {/* inert while closed: hidden content is neither focusable nor read out. */}
      <div id={contentId} className="cc-disclosure-panel" style={{ gridTemplateRows: open ? '1fr' : '0fr' }} inert={!open}>
        <div style={{ overflow: 'hidden' }}>
          <div className="cc-disclosure-body">{children}</div>
        </div>
      </div>
    </div>
  );
}
