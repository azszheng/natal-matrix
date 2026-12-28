'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import type { BirthInput, GeoResult, ResolvedBirth, NatalChart } from '@/lib/astro/types';
import { birthWithoutPlace } from '@/lib/astro/timeUnknown';
import type { BirthHandoff } from '@/lib/birthHandoff';

type Props = {
  onResolved: (birth: ResolvedBirth, chart: NatalChart) => void;
  /** Details carried over from a game, to fill the form in. */
  initial?: BirthHandoff | null;
  /** Whose birth details these are, for the "I don't know … birth time" option. */
  whose?: 'my' | 'their';
};

const EMPTY_FORM: BirthInput = {
  name: '',
  date: '',
  time: '',
  city: '',
  region: '',
  country: '',
};

export default function BirthForm({ onResolved, initial, whose = 'my' }: Props) {
  const [form, setForm] = useState<BirthInput>(() => initial ? {
    ...EMPTY_FORM, name: initial.name ?? '', date: initial.date, time: initial.time ?? '',
    city: initial.place?.city ?? '', region: initial.place?.region ?? '', country: initial.place?.country ?? '',
  } : EMPTY_FORM);
  const [cityQuery, setCityQuery] = useState(() => initial?.place ? (initial.place.city || initial.place.displayName.split(',')[0]) : '');
  const [suggestions, setSuggestions] = useState<GeoResult[]>([]);
  const [selectedGeo, setSelectedGeo] = useState<GeoResult | null>(initial?.place ?? null);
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
  const [timeUnknown, setTimeUnknown] = useState(false);
  const time = timeUnknown ? '12:00' : form.time;
  // What still has to be filled in, in form order. The button stays active and says so when pressed.
  const missing = [
    !form.date && 'enter a birth date',
    !time && `enter a birth time, or tick “I don’t know ${whose} birth time”`,
    // Without a birth time there are no houses or rising sign, so the place is optional.
    !selectedGeo && (cityQuery.trim()
      ? `pick the city from the list that appears as you type${timeUnknown ? ', or clear it' : ''}`
      : !timeUnknown && 'enter a birth city and pick it from the list'),
    selectedGeo && !form.country.trim() && 'enter a country',
  ].filter((m): m is string => !!m);
  const [showMissing, setShowMissing] = useState(false);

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

  // A carried-over place is already chosen; don't search for it again.
  const skipLookupRef = useRef(!!initial?.place);
  useEffect(() => {
    if (skipLookupRef.current) { skipLookupRef.current = false; return; }
    fetchSuggestions(cityQuery);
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

  /** Works out the time zone and exact moment for the chosen city. */
  async function resolveAt(geo: GeoResult): Promise<ResolvedBirth> {
    const res = await fetch('/api/timezone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: geo.lat, lng: geo.lng, date: form.date, time }),
    });
    if (!res.ok) {
      const { error: msg } = await res.json();
      throw new Error(msg ?? 'Timezone resolution failed');
    }
    const { timezone, utc, julianDayUT } = await res.json();
    return {
      ...form, lat: geo.lat, lng: geo.lng, time,
      ...(timeUnknown ? { timeUnknown: true } : {}),
      timezone, utc, julianDayUT,
    };
  }

  async function handleCast(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (missing.length) {
      setError(null);
      setShowMissing(true);
      if (!selectedGeo && suggestions.length > 0) setShowSuggestions(true);
      return;
    }
    setShowMissing(false);
    setSubmitting(true);
    setError(null);

    try {
      const resolved = selectedGeo ? await resolveAt(selectedGeo) : birthWithoutPlace(form);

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

  const inputClass = `
    w-full bg-transparent border px-3 py-2 text-sm outline-none
    transition-colors placeholder:text-[var(--fg-dim)]
    focus:border-[var(--accent)]
  `;
  const labelClass = 'block text-xs uppercase tracking-widest text-[var(--fg-muted)] mb-1';

  return (
    <form onSubmit={handleCast} noValidate>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">

        {/* Name */}
        <div>
          <label className={labelClass}>Name <span className="normal-case text-[var(--fg-dim)]">(optional)</span></label>
          <input
            type="text"
            placeholder="Full name"
            value={form.name ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            autoComplete="off"
            className={inputClass}
            style={{ borderColor: 'var(--line)', borderRadius: 'var(--radius)', color: 'var(--fg)' }}
          />
        </div>

        {/* Date */}
        <div>
          <label className={labelClass}>Birth Date <span className="text-[var(--aspect-dynamic)]">*</span></label>
          <input
            type="date"
            required
            value={form.date}
            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            className={inputClass}
            style={{ borderColor: 'var(--line)', borderRadius: 'var(--radius)', color: 'var(--fg)', colorScheme: 'dark' }}
          />
        </div>

        {/* Time */}
        <div>
          <label className={labelClass}>
            Birth Time {!timeUnknown && <span className="text-[var(--aspect-dynamic)]">*</span>}
            <span
              className="ml-2 normal-case text-[var(--fg-dim)] cursor-help"
              title={"Even a 10-minute difference can change the Ascendant by 2.5°. Without a time, the chart leaves out the rising sign, houses and anything else that depends on it."}
            >(?)</span>
          </label>
          <input
            type="time"
            required={!timeUnknown}
            disabled={timeUnknown}
            value={timeUnknown ? '' : form.time}
            onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
            className={`${inputClass} disabled:opacity-40`}
            style={{ borderColor: 'var(--line)', borderRadius: 'var(--radius)', color: 'var(--fg)', colorScheme: 'dark' }}
          />
          <label className="mt-2 flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--fg-muted)' }}>
            <input type="checkbox" checked={timeUnknown} onChange={e => setTimeUnknown(e.target.checked)}
              style={{ accentColor: 'var(--accent)', width: 15, height: 15 }} />
            I don&apos;t know {whose} birth time
          </label>
        </div>

        {/* Birth Location — city, state/region, country grouped under one label */}
        <div className="sm:col-span-2 lg:col-span-3">
          <label className={labelClass}>Birth Location {timeUnknown
            ? <span className="normal-case text-[var(--fg-dim)]">(optional, but makes the Moon sign more certain)</span>
            : <span className="text-[var(--aspect-dynamic)]">*</span>}</label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">

            {/* City autocomplete */}
            <div className="relative">
              <label className="block text-[10px] normal-case text-[var(--fg-dim)] mb-1">City</label>
              <input
                type="text"
                placeholder="e.g. Santa Monica"
                value={cityQuery}
                onChange={(e) => {
                  setCityQuery(e.target.value);
                  setSelectedGeo(null);
                }}
                onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                autoComplete="off"
                className={inputClass}
                style={{ borderColor: 'var(--line)', borderRadius: 'var(--radius)', color: 'var(--fg)' }}
              />
              {loadingSuggestions && (
                <div className="absolute right-3 top-8 text-[var(--fg-dim)] text-xs">…</div>
              )}
              {showSuggestions && suggestions.length > 0 && (
                <ul
                  ref={suggestionsRef}
                  className="absolute z-50 w-full mt-1 border overflow-hidden"
                  style={{
                    backgroundColor: 'var(--bg-raised)',
                    borderColor: 'var(--line)',
                    borderRadius: 'var(--radius)',
                  }}
                >
                  {suggestions.map((geo, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        className="w-full text-left px-3 py-2 text-sm hover:bg-[var(--line)] transition-colors"
                        style={{ color: 'var(--fg)' }}
                        onClick={() => selectGeo(geo)}
                      >
                        <span>{geo.city || geo.displayName.split(',')[0]}</span>
                        {(geo.region || geo.country) && (
                          <span className="ml-2 text-xs" style={{ color: 'var(--fg-muted)' }}>
                            {[geo.region, geo.country].filter(Boolean).join(', ')}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Region */}
            <div>
              <label className="block text-[10px] normal-case text-[var(--fg-dim)] mb-1">State / Region</label>
              <input
                type="text"
                placeholder="e.g. California"
                value={form.region}
                onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                autoComplete="off"
                className={inputClass}
                style={{ borderColor: 'var(--line)', borderRadius: 'var(--radius)', color: 'var(--fg)' }}
              />
            </div>

            {/* Country */}
            <div>
              <label className="block text-[10px] normal-case text-[var(--fg-dim)] mb-1">Country</label>
              <input
                type="text"
                placeholder="e.g. United States"
                value={form.country}
                onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
                autoComplete="off"
                className={inputClass}
                style={{ borderColor: 'var(--line)', borderRadius: 'var(--radius)', color: 'var(--fg)' }}
              />
            </div>

          </div>
        </div>
      </div>

      {error && (
        <p className="mt-3 text-sm" style={{ color: 'var(--aspect-dynamic)' }}>{error}</p>
      )}

      {showMissing && missing.length > 0 && (
        <p role="alert" className="mt-3 text-sm" style={{ color: 'var(--aspect-dynamic)' }}>
          To cast the chart, please {missing.join('; ')}.
        </p>
      )}

      <div className="mt-5 flex items-center gap-4">
        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-2 text-sm uppercase tracking-widest transition-opacity disabled:opacity-30"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--bg)',
            borderRadius: 'var(--radius)',
            fontFamily: 'var(--font-mono)',
          }}
        >
          {submitting ? 'Casting…' : 'Cast Chart'}
        </button>
        {!time && (
          <span className="text-xs" style={{ color: 'var(--fg-dim)' }}>
            Enter a birth time, or tick “I don’t know {whose} birth time”
          </span>
        )}
        {timeUnknown && (
          <span className="text-xs" style={{ color: 'var(--fg-dim)' }}>
            Without a time, the chart is set for noon and leaves out the rising sign and houses
          </span>
        )}
        {time && !selectedGeo && cityQuery && (
          <span className="text-xs" style={{ color: 'var(--fg-dim)' }}>
            Select a city from the dropdown
          </span>
        )}
      </div>
    </form>
  );
}
