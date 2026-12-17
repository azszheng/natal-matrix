'use client';

import { friendlyInterpretError } from '@/lib/ai/friendlyError';

import { useState, useEffect, useRef } from 'react';
import type { NatalChart } from '@/lib/astro/types';
import type { InterpretSection, InterpretMode } from '@/lib/ai/prompts';
import type { InterpretationProvider } from '@/lib/ai/interpretationInput';

const MODE_LABEL: Record<InterpretMode, string> = {
  essence:    'Essence',
  deepdive:   'Deep Dive',
  astrologer: 'Astrologer Mode',
};

type Props = {
  chart: NatalChart;
  section: InterpretSection;
  onClose: () => void;
  mode?: InterpretMode;
  provider?: InterpretationProvider;
  cachedText?: string;
  onCached?: (text: string) => void;
};

function SimpleMarkdown({ text }: { text: string }) {
  return (
    <div style={{ lineHeight: 1.75, color: 'var(--fg)', fontSize: 13 }}>
      {text.split('\n\n').filter(Boolean).map((para, i) => (
        <p key={i} style={{ margin: '0 0 14px' }}>
          {para.split('\n').map((line, j, arr) => (
            <span key={j}>{line}{j < arr.length - 1 && <br />}</span>
          ))}
        </p>
      ))}
    </div>
  );
}

export default function InterpretationPanel({ chart, section, onClose, mode = 'deepdive', provider = 'claude', cachedText, onCached }: Props) {
  const [text,    setText]    = useState('');
  const [loading, setLoading] = useState(true);
  const [done,    setDone]    = useState(false);
  const [error,   setError]   = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (cachedText) {
      setText(cachedText);
      setLoading(false);
      setDone(true);
      return;
    }

    setText('');
    setLoading(true);
    setDone(false);
    setError(null);

    const controller = new AbortController();
    abortRef.current = controller;

    (async () => {
      try {
        const res = await fetch('/api/interpret', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chart, section, mode, provider }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
          setError(friendlyInterpretError(err.error, res.status));
          setLoading(false);
          return;
        }

        const reader = res.body!.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';

        setLoading(false);

        while (true) {
          const { done: streamDone, value } = await reader.read();
          if (streamDone) break;

          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const payload = line.slice(6).trim();
            if (payload === '[DONE]') {
              setDone(true);
              onCached?.(accumulated);
              return;
            }
            try {
              const { token, error: e } = JSON.parse(payload);
              if (e) { setError(friendlyInterpretError(e)); return; }
              if (token) { accumulated += token; setText(prev => prev + token); }
            } catch { /* ignore malformed line */ }
          }
        }
        setDone(true);
        onCached?.(accumulated);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError(friendlyInterpretError((err as Error).message));
        }
      } finally {
        setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [chart, section]);

  function handleStop() {
    abortRef.current?.abort();
    setDone(true);
    setLoading(false);
  }

  const [copied, setCopied] = useState(false);
  async function handleCopy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 60 }}
      />

      {/* Panel */}
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0,
        width: 'min(max(55vw, 320px), 500px)',
        background: 'var(--bg-raised)',
        borderLeft: '1px solid var(--gold)',
        zIndex: 70,
        display: 'flex', flexDirection: 'column',
      }}>
        {/* Header */}
        <div style={{ padding: '18px 24px 14px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            {section.frontTitle ? (
              <>
                <h3 style={{ margin: '0 0 4px', fontSize: 22, fontWeight: 400, color: 'var(--fg)', fontFamily: 'var(--font-display)', lineHeight: 1.2 }}>
                  {section.frontTitle}
                </h3>
                {section.anchor && (
                  <p style={{ margin: '0 0 2px', fontSize: 10.5, fontFamily: 'var(--font-mono)', color: 'var(--fg-muted)', letterSpacing: '0.03em', lineHeight: 1.4 }}>
                    {section.anchor}
                  </p>
                )}
              </>
            ) : (
              <>
                <h3 style={{ margin: 0, fontSize: 22, fontWeight: 400, color: 'var(--fg)', fontFamily: 'var(--font-display)' }}>
                  {section.label}
                </h3>
              </>
            )}
          </div>
          <button onClick={onClose} aria-label="Close interpretation" className="nm-link" style={{ flexShrink: 0 }}>Close</button>
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
          {loading && (
            <p className="nm-gloss" style={{ fontSize: 17 }}>
              Reading {section.label}…
            </p>
          )}
          {error && (
            <p role="status" style={{ color: 'var(--rubric)', fontFamily: 'var(--font-display)', fontStyle: 'italic', fontSize: 18, lineHeight: 1.5 }}>
              {error}
            </p>
          )}
          {text && (() => {
            const newline = text.indexOf('\n');
            const hasTitle = newline > 0;
            const title = hasTitle ? text.slice(0, newline).trim() : '';
            const body   = hasTitle ? text.slice(newline + 1).trimStart() : text;
            return (
              <>
                {title && (
                  <p style={{
                    margin: '0 0 16px',
                    fontSize: 24,
                    fontWeight: 400,
                    color: 'var(--fg)',
                    fontFamily: 'var(--font-display)',
                    lineHeight: 1.2,
                  }}>
                    {title}
                  </p>
                )}
                {body && <SimpleMarkdown text={body} />}
              </>
            );
          })()}
        </div>

        {/* Footer */}
        <div style={{ borderTop: '1px solid var(--line)', padding: '10px 24px', display: 'flex', gap: 8, alignItems: 'center' }}>
          {!done && !error && (
            <button
              onClick={handleStop}
              style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--fg-muted)', background: 'none', border: '1px solid var(--line)', borderRadius: 2, padding: '4px 12px', cursor: 'pointer' }}
            >
              Stop
            </button>
          )}
          {text && (
            <button
              onClick={handleCopy}
              style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--fg-muted)', background: 'none', border: '1px solid var(--line)', borderRadius: 2, padding: '4px 12px', cursor: 'pointer' }}
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          )}
          <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--fg-dim)', fontFamily: 'var(--font-mono)' }}>
            {provider !== 'claude' && <>{provider.toUpperCase()} · </>}{MODE_LABEL[mode]} · {done ? `${text.split(/\s+/).filter(Boolean).length} words` : loading ? '…' : 'streaming'}
          </span>
        </div>
      </div>
    </>
  );
}
