'use client';

import { useState, useEffect, useRef, useCallback, useId } from 'react';
import type { BirthInput, GeoResult, ResolvedBirth, NatalChart } from '@/lib/astro/types';

type Props = {
  onResolved: (birth: ResolvedBirth, chart: NatalChart) => void;
  /** Prefill from an already-cast chart so Edit never wipes what was entered. */
  initial?: ResolvedBirth | null;
  onCancel?: () => void;
};

const EMPTY_FORM: BirthInput = {
  name: '',
  date: '',
  time: '',
  city: '',
  region: '',
  country: '',
};

export default function BirthForm({ onResolved, initial, onCancel }: Props) {
  const uid = useId();
  const [form, setForm] = useState<BirthInput>(() => initial
    ? { name: initial.name ?? '', date: initial.date, time: initial.time, city: initial.city, region: initial.region, country: initial.country }
    : EMPTY_FORM);
  const [cityQuery, setCityQuery] = useState(initial?.city ?? '');
  const [suggestions, setSuggestions] = useState<GeoResult[]>([]);
  const [selectedGeo, setSelectedGeo] = useState<GeoResult | null>(() => initial
    ? { displayName: [initial.city, initial.region, initial.country].filter(Boolean).join(', '), lat: initial.lat, lng: initial.lng,
        city: initial.city, region: initial.region, country: initial.country, countryCode: '' }
    : null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suggestionsRef = useRef<HTMLUListElement>(null);
  const requestSeqRef = useRef(0);

  // Region (state/province) is informational only — chart calculation uses
  // selectedGeo's lat/lng, not the region text — and some cities genuinely
  // have no region (e.g. Beijing, Singapore), so it isn't required here.
  const canCast = form.date && form.time && selectedGeo && form.country.trim();

  // Debounced geocode lookup
  const fetchSuggestions = useCallback((q: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (q.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      const seq = ++requestSeqRef.current;
      setLoadingSuggestions(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
        const data: GeoResult[] = await res.json();
        // Ignore this response if a newer query has been fired since --
        // otherwise a slower response for an earlier keystroke can arrive
        // after and overwrite the results of a more recent, faster one.
        if (seq !== requestSeqRef.current) return;
        setSuggestions(data);
        setShowSuggestions(true);
      } catch {
        if (seq !== requestSeqRef.current) return;
        setSuggestions([]);
      } finally {
        if (seq === requestSeqRef.current) setLoadingSuggestions(false);
      }
    }, 400);
  }, []);

  useEffect(() => {
    // A place already chosen (or prefilled) needs no lookup for its own name.
    if (selectedGeo && cityQuery === (selectedGeo.city || selectedGeo.displayName.split(',')[0])) return;
    fetchSuggestions(cityQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityQuery, fetchSuggestions]);

  // Close suggestions when clicking outside
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (suggestionsRef.current && !suggestionsRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  function selectGeo(geo: GeoResult) {
    setSelectedGeo(geo);
    setCityQuery(geo.city || geo.displayName.split(',')[0]);
    setForm((f) => ({ ...f, city: geo.city, region: geo.region, country: geo.country }));
    setSuggestions([]);
    setShowSuggestions(false);
  }

  async function handleCast(e: React.FormEvent) {
    e.preventDefault();
    if (!canCast) return;
    setSubmitting(true);
    setError(null);

    try {
      const tzRes = await fetch('/api/timezone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: selectedGeo!.lat,
          lng: selectedGeo!.lng,
          date: form.date,
          time: form.time,
        }),
      });

      if (!tzRes.ok) {
        const { error: msg } = await tzRes.json();
        throw new Error(msg ?? 'Timezone resolution failed');
      }

      const { timezone, utc, julianDayUT } = await tzRes.json();

      const resolved: ResolvedBirth = {
        ...form,
        lat: selectedGeo!.lat,
        lng: selectedGeo!.lng,
        timezone,
        utc,
        julianDayUT,
      };

      const chartRes = await fetch('/api/chart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(resolved),
      });

      if (!chartRes.ok) {
        const { error: msg } = await chartRes.json();
        throw new Error(msg ?? 'Chart calculation failed');
      }

      const chart: NatalChart = await chartRes.json();
      onResolved(resolved, chart);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  }

  const missing = [
    !form.date && 'birth date',
    !form.time && 'birth time',
    !selectedGeo && (cityQuery ? 'a birthplace chosen from the list' : 'birthplace'),
    selectedGeo && !form.country.trim() && 'country',
  ].filter(Boolean) as string[];

  const lineStyle: React.CSSProperties = {
    display: 'grid', gridTemplateColumns: '76px minmax(0, 1fr)', alignItems: 'baseline', columnGap: 10,
    fontFamily: 'var(--font-display)', fontSize: 22, color: 'var(--fg-muted)', lineHeight: 1.4,
  };
  const smallLabel: React.CSSProperties = { fontFamily: 'var(--font-display)', fontStyle: 'italic', fontSize: 15, color: 'var(--fg-dim)' };

  return (
    <form onSubmit={handleCast} noValidate className="nm-form" style={{ display: 'flex', flexDirection: 'column' }}>

      <div style={lineStyle}>
        <label htmlFor={`${uid}-date`} >Born on</label>
        <span style={{ position: 'relative', display: 'block' }}>
          <input id={`${uid}-date`} type="date" required value={form.date} data-empty={!form.date}
            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            className="nm-fill nm-fill-dt" />
          {!form.date && <span className="nm-fill-hint" aria-hidden="true">day, month, year</span>}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={lineStyle}>
          <label htmlFor={`${uid}-time`} >at</label>
          <span style={{ position: 'relative', display: 'block' }}>
            <input id={`${uid}-time`} type="time" required value={form.time} data-empty={!form.time}
              aria-describedby={`${uid}-time-help`}
              onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
              className="nm-fill nm-fill-dt" />
            {!form.time && <span className="nm-fill-hint" aria-hidden="true">hour and minute</span>}
          </span>
        </div>
        <p id={`${uid}-time-help`} style={{ ...smallLabel, margin: '0 0 0 86px' }}>
          Local clock time. Ten minutes moves the Ascendant about 2.5°.
        </p>
      </div>

      <div style={{ position: 'relative' }}>
        <div style={lineStyle}>
          <label htmlFor={`${uid}-city`} >in</label>
          <input id={`${uid}-city`} type="text" placeholder="town or city" value={cityQuery}
            role="combobox" aria-autocomplete="list" aria-expanded={showSuggestions && suggestions.length > 0}
            aria-controls={`${uid}-places`}
            onChange={(e) => { setCityQuery(e.target.value); setSelectedGeo(null); }}
            onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
            autoComplete="off" className="nm-fill" />
        </div>
        {loadingSuggestions && (
          <p aria-live="polite" style={{ ...smallLabel, margin: '4px 0 0 86px' }}>Looking up places…</p>
        )}
        {showSuggestions && suggestions.length > 0 && (
          <ul id={`${uid}-places`} role="listbox" ref={suggestionsRef}
            style={{ position: 'absolute', zIndex: 50, left: 86, right: 0, marginTop: 6, padding: 0, listStyle: 'none',
              background: 'var(--bg-raised)', border: '1px solid var(--gold)', boxShadow: '0 12px 28px rgba(0,0,0,0.45)' }}>
            {suggestions.map((geo, i) => (
              <li key={i} role="option" aria-selected={false}>
                <button type="button" onClick={() => selectGeo(geo)} className="am-planet-row"
                  style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none',
                    borderTop: i ? '1px solid var(--line)' : 'none', cursor: 'pointer', color: 'var(--fg)', fontFamily: 'var(--font-display)', fontSize: 18 }}>
                  {geo.city || geo.displayName.split(',')[0]}
                  {(geo.region || geo.country) && (
                    <span style={{ ...smallLabel, marginLeft: 10 }}>{[geo.region, geo.country].filter(Boolean).join(', ')}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {selectedGeo && (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginLeft: 86 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={smallLabel}>Region</span>
          <input type="text" value={form.region} autoComplete="off"
            onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
            className="nm-fill" style={{ fontSize: 17 }} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={smallLabel}>Country</span>
          <input type="text" value={form.country} autoComplete="off"
            onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
            className="nm-fill" style={{ fontSize: 17 }} />
        </label>
      </div>
      )}

      <div style={{ ...lineStyle, fontSize: 17 }}>
        <label htmlFor={`${uid}-name`} style={smallLabel}>Name</label>
        <input id={`${uid}-name`} type="text" placeholder="optional" value={form.name ?? ''} autoComplete="off"
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          className="nm-fill" style={{ fontSize: 17 }} />
      </div>

      {error && (
        <p role="alert" style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 17, color: 'var(--rubric)' }}>
          The chart could not be cast: {error}. Check the date, time and place, then try again.
        </p>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap', marginTop: 8 }}>
        <button type="submit" disabled={!canCast || submitting} className="nm-cast">
          {submitting ? 'Casting the chart…' : 'Cast the chart'}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="nm-link">Keep the current chart</button>
        )}
        {missing.length > 0 && !submitting && (
          <span aria-live="polite" style={smallLabel}>Still needed: {missing.join(', ')}.</span>
        )}
      </div>
    </form>
  );
}
