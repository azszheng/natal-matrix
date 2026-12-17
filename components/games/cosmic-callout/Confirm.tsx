'use client';

import { useState } from 'react';

// An inline two-step confirmation instead of a browser dialog: the first press
// asks, the second acts.
export default function Confirm({ label, question, confirmLabel, onConfirm, className = 'nm-link cc-link-btn' }: {
  label: string; question: string; confirmLabel: string; onConfirm: () => void; className?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className={className} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span role="group" aria-label={question} style={{ display: 'inline-flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
      <span className="cc-status">{question}</span>
      <button type="button" className="nm-link cc-link-btn" style={{ color: 'var(--rubric)' }} onClick={() => { setAsking(false); onConfirm(); }}>{confirmLabel}</button>
      <button type="button" className="nm-link cc-link-btn" onClick={() => setAsking(false)}>Cancel</button>
    </span>
  );
}
