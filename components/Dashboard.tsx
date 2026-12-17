'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import BirthForm from '@/components/BirthForm';
import WesternWheel from '@/components/charts/WesternWheel';
import NorthIndianDiamond from '@/components/charts/NorthIndianDiamond';
import PlanetTable from '@/components/tables/PlanetTable';
import HouseTable from '@/components/tables/HouseTable';
import AspectTable from '@/components/tables/AspectTable';
import DignityTable from '@/components/tables/DignityTable';
import VedicRashiTable from '@/components/tables/VedicRashiTable';
import { PrintReportTropical, PrintReportVedic } from '@/components/PrintReport';
import PlaceholderModal from '@/components/modals/PlaceholderModal';
import TransitsDrawer from '@/components/modals/TransitsDrawer';
import ProgressionsDrawer from '@/components/modals/ProgressionsDrawer';
import DashasDrawer from '@/components/modals/DashasDrawer';
import SynastryDrawer from '@/components/modals/SynastryDrawer';
import InterpretationPanel from '@/components/interpret/InterpretationPanel';
import ComparisonPanel from '@/components/interpret/ComparisonPanel';
import ProviderSelector, { type ProviderMode } from '@/components/interpret/ProviderSelector';
import ModeSelector from '@/components/interpret/ModeSelector';
import ChartSnapshot from '@/components/interpret/ChartSnapshot';
import BirthAtmosphereHero from '@/components/BirthAtmosphere';
import TodaySky from '@/components/TodaySky';
import HumanDesignDrawer from '@/components/modals/HumanDesignDrawer';
import TopicsPanel from '@/components/TopicsPanel';
import VibrationalPanel from '@/components/VibrationalPanel';
import IPSEPanel from '@/components/IPSEPanel';
import { isMinorChart } from '@/lib/ai/childhoodImprints';
import ChildhoodImprintsSection from '@/components/childhood/ChildhoodImprintsSection';
import Disclosure from '@/components/ui/Disclosure';
import { CaretDownIcon } from '@/components/ui/Icon';
import { SIGN_GLYPH } from '@/components/charts/glyphs';
import { createClient } from '@/lib/supabase/client';
import type { ResolvedBirth, NatalChart } from '@/lib/astro/types';
import type { HdChart } from '@/lib/astro/humandesign-constants';
import type { InterpretSection, InterpretMode } from '@/lib/ai/prompts';
import { buildProviderCacheKey, PROMPT_VERSION, type InterpretationProvider } from '@/lib/ai/interpretationInput';

type SavedChart = {
  id: number;
  label: string;
  birth_date: string;
  birth_time: string;
  birth_location: string;
  chart_data: NatalChart;
};


function lsGet(key: string): string | undefined {
  try { return localStorage.getItem(key) ?? undefined; } catch { return undefined; }
}

function lsSet(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage full */ }
}

// Keep in sync with snapshotCacheKey() in ChartSnapshot.tsx -- both must
// compute the identical key.
function snapshotLsKey(c: NatalChart): string {
  const { date, time, lat, lng } = c.input;
  return `snapshot_${PROMPT_VERSION}_${date}_${time}_${lat.toFixed(4)}_${lng.toFixed(4)}`;
}

// Supabase-persisted chart_interpretations rows for the snapshot use this
// as their cache_key. Versioned the same way so a prompt-logic change
// invalidates previously-saved snapshots instead of serving stale text
// forever -- old rows under a prior version simply go unread.
const SNAPSHOT_CACHE_KEY = `__snapshot_${PROMPT_VERSION}__`;

type TableTab = 'planets' | 'houses' | 'aspects' | 'dignities';
type ModalId  = 'transits' | 'progressions' | 'dashas' | 'synastry';

const TABS: { id: TableTab; label: string }[] = [
  { id: 'planets',   label: 'Planets'     },
  { id: 'houses',    label: 'Houses'      },
  { id: 'aspects',   label: 'Aspects'     },
  { id: 'dignities', label: 'Dignities'   },
];

const TAB_DESC: Record<TableTab, string> = {
  planets:   'Where each planet sat in the sky the moment you were born. The Sun describes your conscious self-expression, the Moon your emotional patterns, Mercury how you think and communicate — the sign colors how that energy expresses, the house shows where it plays out.',
  houses:    'The birth chart is divided into 12 houses, each governing a different area of life — from your appearance (1st) to the subconscious (12th). The house a planet falls in shows where its energy is most active in your day-to-day life.',
  aspects:   'When two planets sit at a precise angle they form an aspect. Trines and sextiles flow easily; squares and oppositions create the tension that drives growth; conjunctions fuse two energies into one.',
  dignities: 'Each planet has signs where it is at home (Domicile, Exaltation) and signs where it is weakened (Detriment, Fall). Traditional astrology reads this as how readily the planet can act on its significations.',
};

// Educational copy for the Vedic tab's "Learn More" disclosure — kept as data
// so it can be edited without touching the component that renders it.
const VEDIC_LEARN_MORE = {
  heading: 'What makes Vedic astrology different?',
  intro: [
    'Vedic astrology uses a different zodiac system and interpretive framework from Western astrology. Because of this, some of your planetary signs may differ between the two charts. These differences are not necessarily contradictions; each system organizes and interprets the chart through a distinct symbolic lens.',
    'Western astrology often emphasizes personality, inner psychology, emotional patterns, identity, and personal development. Vedic astrology places greater emphasis on how different areas of life are structured, which planetary influences are stronger or more challenged, and how major life themes may unfold over time.',
  ],
  listIntro: 'Vedic astrology commonly examines:',
  items: [
    { term: 'The Ascendant and its ruler', description: 'These help describe your overall life direction, temperament, physical expression, and the way you approach the world.' },
    { term: 'House rulers', description: 'Vedic astrology closely follows where the ruler of each house is placed. This helps connect different areas of life, such as relationships, career, family, health, creativity, and finances.' },
    { term: 'Planetary strength', description: 'A planet may be strengthened or challenged by its sign, house placement, relationships with other planets, and other conditions in the chart.' },
    { term: 'Nakshatras', description: 'These lunar constellations add another layer of detail to the Moon, Ascendant, planets, motivations, instincts, and emotional patterns.' },
    { term: 'Yogas', description: 'These are meaningful planetary combinations that may reinforce talents, responsibilities, opportunities, challenges, or recurring life themes.' },
    { term: 'Planetary periods, or dashas', description: 'These long-term cycles help identify which planetary themes may become more prominent during different chapters of life.' },
    { term: 'Divisional charts', description: 'Additional charts may be used to explore specific areas such as relationships, maturity, career, family, and spiritual development in greater depth.' },
    { term: 'Dharma and life direction', description: 'Vedic astrology often explores the responsibilities, lessons, and forms of growth that may become central throughout a person’s life.' },
  ],
  outro: [
    'Rather than replacing your Western chart, Vedic astrology offers a complementary perspective. Western astrology may help you understand your psychological makeup and personal expression, while Vedic astrology may offer additional insight into life structure, timing, planetary strength, and the development of major life themes.',
    'Both systems should be approached as interpretive tools for reflection rather than fixed statements about destiny.',
  ],
};

// Educational copy for the Western tab's "Learn More" disclosure — kept as
// data so it can be edited without touching the component that renders it.
const WESTERN_LEARN_MORE = {
  heading: 'The structure of a Western natal chart',
  intro: [
    'A Western chart is built on the tropical zodiac — twelve 30° signs measured from the spring equinox — combined with the houses, twelve divisions of the sky fixed by your exact birth time and location. Together, these place each planet in both a sign (how its energy tends to express) and a house (where in life that expression tends to show up).',
    'The tradition traces to Hellenistic astrology of the 1st century BCE, was carried forward through the medieval Arabic and European schools, and was reshaped in the 20th century — by figures such as Carl Jung and Alan Leo — into the psychologically oriented astrology most commonly practiced today. Its central subject is the individual: personality, motivation, emotional patterning, and the inner architecture of the self.',
  ],
  listIntro: 'A full Western reading draws on:',
  items: [
    { term: 'The Big Three', description: 'Your Sun, Moon, and Rising sign together form the foundation of the chart — core identity, emotional inner world, and the impression you tend to make on others.' },
    { term: 'The twelve houses', description: 'Each house represents a different area of life, such as self-image, resources, communication, home, creativity, work, relationships, or transformation, and shows where a sign’s and planet’s energy tends to play out.' },
    { term: 'Planetary aspects', description: 'Geometric angles between planets — like trines, squares, and oppositions — describe how different parts of the personality support, challenge, or complicate one another.' },
    { term: 'The angles', description: 'The Ascendant, Descendant, Midheaven, and Imum Coeli mark the chart’s four cardinal points; the Ascendant and Midheaven in particular shape outward presentation and public role.' },
    { term: 'Modalities and elements', description: 'Every sign is cardinal, fixed, or mutable, and belongs to one of four elements (fire, earth, air, water), which together describe a person’s general temperament and approach to change.' },
    { term: 'Retrograde planets', description: 'When a planet appears to move backward from Earth’s point of view, its themes are often experienced as more internal, reflective, or unconventional.' },
    { term: 'The chart ruler', description: 'The planet that rules your Rising sign often acts as a guide for the rest of the chart, coloring how its themes tend to express.' },
    { term: 'Dignities', description: 'A planet is strengthened or weakened depending on the sign it occupies — at home in some signs (domicile, exaltation), challenged in others (detriment, fall).' },
  ],
  outro: [
    'Western astrology pairs naturally with the Vedic chart elsewhere in this app: one maps who you are, the other how your life’s journey may unfold over time.',
    'Both systems should be approached as interpretive tools for reflection rather than fixed statements about destiny.',
  ],
};

const MODALS: { id: ModalId; label: string; phase: number }[] = [
  { id: 'transits',     label: 'Transits',     phase: 6 },
  { id: 'progressions', label: 'Progressions', phase: 7 },
  { id: 'dashas',       label: 'Dashas',       phase: 8 },
  { id: 'synastry',     label: 'Synastry',     phase: 9 },
];

const SIGN_NAME: Record<string, string> = {
  aries: 'Aries', taurus: 'Taurus', gemini: 'Gemini', cancer: 'Cancer',
  leo: 'Leo', virgo: 'Virgo', libra: 'Libra', scorpio: 'Scorpio',
  sagittarius: 'Sagittarius', capricorn: 'Capricorn', aquarius: 'Aquarius', pisces: 'Pisces',
};

// ── Section header (almanac style) ───────────────────────────────────────────

function SectionHead({ title, note, action }: { title: string; note?: string; action?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 18, margin: '44px 0 12px', flexWrap: 'wrap', borderBottom: '1px solid var(--line)', paddingBottom: 10 }}>
      <h2 className="nm-h2">{title}</h2>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 18, marginLeft: 'auto' }}>
        {note && <span className="nm-gloss">{note}</span>}
        {action}
      </div>
    </div>
  );
}

function PdfExportButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return (
    <button onClick={onClick} disabled={busy} className="nm-link" style={{ opacity: busy ? 0.6 : 1 }}>
      {busy ? 'Preparing the PDF…' : 'Export PDF'}
    </button>
  );
}

function dms(deg: number): string {
  const d = Math.floor(deg);
  const m = Math.floor((deg - d) * 60);
  return `${d}°${String(m).padStart(2, '0')}′`;
}

function formatBirthDate(date: string, time: string): string {
  const [y, mo, d] = date.split('-').map(Number);
  const day = new Date(Date.UTC(y, mo - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return `${day}, ${time}`;
}

// ── Big Three ─────────────────────────────────────────────────────────────────

function BigThree({ chart }: { chart: NatalChart }) {
  const sun  = chart.western.bodies.sun;
  const moon = chart.western.bodies.moon;
  const asc  = chart.western.bodies.asc;
  const cards = [
    { role: 'Sun',       body: sun  },
    { role: 'Moon',      body: moon },
    { role: 'Ascendant', body: asc  },
  ];
  return (
    <div className="am-grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
      {cards.map((c, i) => (
        <div key={c.role} className={`am-big3-cell am-big3-cell-${i}`} style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '22px 24px', borderLeft: i === 0 ? 'none' : '1px solid var(--line)' }}>
          <span aria-hidden="true" style={{ fontSize: 46, color: 'var(--fg-glyph)', fontFamily: 'var(--font-display)', lineHeight: 1 }}>
            {SIGN_GLYPH[c.body.sign]}
          </span>
          <div>
            <p className="nm-gloss" style={{ margin: 0 }}>{c.role} in</p>
            <p style={{ margin: '2px 0 0', fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 26, color: 'var(--fg)', lineHeight: 1.05 }}>
              {SIGN_NAME[c.body.sign]}
            </p>
            <p style={{ margin: '6px 0 0', fontSize: 13, fontFamily: 'var(--font-mono)', color: 'var(--fg-muted)' }}>
              {dms(c.body.signDegree)}
              {c.role !== 'Ascendant' && <span style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', fontSize: 15, color: 'var(--fg-dim)' }}> in house <span style={{ fontFamily: 'var(--font-mono)', fontStyle: 'normal', fontSize: 13 }}>{c.body.house}</span></span>}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Top-level section nav ────────────────────────────────────────────────────

type PageSection = 'chart' | 'topics' | 'compare' | 'vedic' | 'vibrational' | 'humandesign' | 'childhood' | 'ipse';

const TOPICS_MENU: { id: PageSection; label: string }[] = [
  { id: 'topics',    label: 'Life Topics' },
  { id: 'childhood', label: 'Childhood'   },
];

function SectionNavButton({ label, active, onClick, expanded }: {
  label: React.ReactNode; active: boolean; onClick: () => void; expanded?: boolean;
}) {
  return (
    <button onClick={onClick} className="nm-tab" aria-current={active ? 'page' : undefined}
      aria-expanded={expanded}>{label}</button>
  );
}

function SectionNav({ section, onChange, chart, preview }: { section: PageSection; onChange: (s: PageSection) => void; chart: NatalChart; preview: boolean }) {
  const [topicsOpen, setTopicsOpen] = useState(false);
  const topicsRef = useRef<HTMLDivElement>(null);
  const topicsActive = section === 'topics' || section === 'childhood';
  const ipseLabel = isMinorChart(chart.input.date) ? 'Learning & Growth Style' : 'IPSE Profile';

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (topicsRef.current && !topicsRef.current.contains(e.target as Node)) setTopicsOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <nav aria-label="Chart sections" style={{ display: 'flex', alignItems: 'flex-end', columnGap: 26, rowGap: 0, flexWrap: 'wrap', borderBottom: '1px solid var(--gold)', marginTop: 8 }}>
      <SectionNavButton label="Western" active={section === 'chart'} onClick={() => onChange('chart')} />
      <SectionNavButton label="Vedic" active={section === 'vedic'} onClick={() => onChange('vedic')} />

      <div ref={topicsRef} style={{ position: 'relative' }}>
        <SectionNavButton label={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}>Topics <CaretDownIcon /></span>} active={topicsActive} expanded={topicsOpen} onClick={() => setTopicsOpen(o => !o)} />
        {topicsOpen && (
          <div style={{
            position: 'absolute', top: '100%', left: 0, marginTop: 4, zIndex: 10, minWidth: 160,
            display: 'flex', flexDirection: 'column',
            border: '1px solid var(--gold)', background: 'var(--bg-raised)', boxShadow: '0 12px 28px rgba(0,0,0,0.45)',
          }}>
            {TOPICS_MENU.map((item, i) => {
              const isSelected = section === item.id;
              return (
                <button key={item.id} onClick={() => { onChange(item.id); setTopicsOpen(false); }} style={{
                  textAlign: 'left', cursor: 'pointer', whiteSpace: 'nowrap',
                  padding: '10px 14px',
                  borderTop: 'none', borderRight: 'none', borderBottom: i < TOPICS_MENU.length - 1 ? '1px solid var(--line)' : 'none',
                  borderLeft: 'none',
                  background: 'transparent',
                  fontFamily: 'var(--font-display)', fontSize: 17,
                  color: isSelected ? 'var(--rubric)' : 'var(--fg-muted)',
                }}>{item.label}</button>
              );
            })}
          </div>
        )}
      </div>

      {preview && <SectionNavButton label="Compatibility" active={section === 'compare'} onClick={() => onChange('compare')} />}
      {preview && <SectionNavButton label="Human Design" active={section === 'humandesign'} onClick={() => onChange('humandesign')} />}
      <SectionNavButton label="Vibrational" active={section === 'vibrational'} onClick={() => onChange('vibrational')} />
      <SectionNavButton label={ipseLabel} active={section === 'ipse'} onClick={() => onChange('ipse')} />
    </nav>
  );
}

// ── Feature card (Compare / Other Systems) ────────────────────────────────────

function FeatureCard({
  title, tag, description, tags, ctaLabel, onOpen,
}: {
  title: string;
  tag?: string;
  description: string;
  tags?: string[];
  ctaLabel?: string;
  onOpen: () => void;
}) {
  return (
    <div style={{
      borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', padding: '20px 0',
      display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap',
    }}>
      <div style={{ flex: '1 1 260px' }}>
        {tag && (
          <span className="nm-gloss" style={{ display: 'inline-block', marginBottom: 6 }}>{tag}</span>
        )}
        <p style={{ margin: '0 0 6px', fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 500, color: 'var(--fg)' }}>
          {title}
        </p>
        <p style={{ margin: '0 0 10px', fontFamily: 'var(--font-display)', fontSize: 17, color: 'var(--fg-muted)', lineHeight: 1.55, maxWidth: 620 }}>
          {description}
        </p>
        {tags && (
          <p className="nm-gloss" style={{ margin: 0 }}>Includes {tags.join(', ').toLowerCase()}.</p>
        )}
      </div>
      <button onClick={onOpen} className="nm-cast" style={{ flexShrink: 0, alignSelf: 'flex-start', fontSize: 17, padding: '10px 20px' }}>
        {ctaLabel ?? 'Open'}
      </button>
    </div>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────────────

export default function Dashboard({ initialLoggedIn = false }: { initialLoggedIn?: boolean }) {
  const supabase = useMemo(() => createClient(), []);

  const [birth,     setBirth]     = useState<ResolvedBirth | null>(null);
  const [chart,     setChart]     = useState<NatalChart | null>(null);
  const [hdChart,      setHdChart]      = useState<HdChart | null>(null);
  const [hdLoading,    setHdLoading]    = useState(false);
  const [hdDrawerOpen, setHdDrawerOpen] = useState(false);
  const [formOpen,  setFormOpen]  = useState(true);
  const [section,   setSection]   = useState<PageSection>('chart');
  // Sections under testing appear only for browsers the server has granted
  // preview access (see app/api/preview). A tester opens /?preview=<code> once.
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('preview');
    const req = code
      ? fetch('/api/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })
      : fetch('/api/preview');
    if (code) {
      url.searchParams.delete('preview');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
    req.then(r => r.json()).then(d => setPreview(!!d.access)).catch(() => {});
  }, []);
  const [tab,       setTab]       = useState<TableTab>('planets');
  const [modal,     setModal]     = useState<ModalId | null>(null);
  const [interpSection,  setInterpSection]  = useState<InterpretSection | null>(null);
  const [interpCache,    setInterpCache]    = useState<Map<string, string>>(() => new Map());
  const [interpMode,     setInterpMode]     = useState<InterpretMode>(() => {
    if (typeof window === 'undefined') return 'deepdive';
    return (localStorage.getItem('interpretMode') as InterpretMode) ?? 'deepdive';
  });
  const [interpProvider, setInterpProvider] = useState<ProviderMode>('claude');
  const [savedSnapshot,  setSavedSnapshot]  = useState<string | null>(null);
  const [isLoggedIn,   setIsLoggedIn]   = useState(initialLoggedIn);
  const [saveStatus,   setSaveStatus]   = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [savedChartId, setSavedChartId] = useState<number | null>(null);
  const [savedCharts,  setSavedCharts]  = useState<SavedChart[]>([]);
  const [printTarget,  setPrintTarget]  = useState<'tropical' | 'vedic' | null>(null);

  async function loadChartInterpretations(chartId: number) {
    try {
      const res = await fetch(`/api/charts/${chartId}/interpretations`);
      if (!res.ok) return;
      const data: Record<string, string> = await res.json();
      // Snapshot stored under special key
      const snap = data[SNAPSHOT_CACHE_KEY] ?? null;
      delete data[SNAPSHOT_CACHE_KEY];
      setSavedSnapshot(snap);
      // Merge topic interpretations into cache + localStorage
      const entries = Object.entries(data);
      if (entries.length > 0) {
        setInterpCache(prev => {
          const next = new Map(prev);
          for (const [k, v] of entries) {
            if (!next.has(k)) { next.set(k, v); lsSet(k, v); }
          }
          return next;
        });
      }
    } catch { /* fail silently — interpretations regenerate on demand */ }
  }

  async function fetchHdChart(b: ResolvedBirth) {
    setHdLoading(true);
    setHdChart(null);
    try {
      const res = await fetch('/api/human-design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(b),
      });
      if (res.ok) setHdChart(await res.json());
    } catch {
      // HD chart is optional — fail silently
    } finally {
      setHdLoading(false);
    }
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) setIsLoggedIn(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      setIsLoggedIn(!!session?.user);
    });
    return () => subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    if (!isLoggedIn) return;
    fetch('/api/charts').then(r => r.ok ? r.json() : []).then(setSavedCharts).catch(() => {});
    function onSaved() {
      fetch('/api/charts').then(r => r.ok ? r.json() : []).then(setSavedCharts).catch(() => {});
    }
    function onDeleted(e: Event) {
      const { id } = (e as CustomEvent<{ id: number }>).detail;
      setSavedCharts(prev => prev.filter(c => c.id !== id));
    }
    window.addEventListener('natal:chart-saved', onSaved);
    window.addEventListener('natal:chart-deleted', onDeleted);
    return () => {
      window.removeEventListener('natal:chart-saved', onSaved);
      window.removeEventListener('natal:chart-deleted', onDeleted);
    };
  }, [isLoggedIn]);

  useEffect(() => {
    async function onLoadChart(e: Event) {
      const c = (e as CustomEvent<SavedChart>).detail;
      setBirth(c.chart_data.input);
      setSavedChartId(c.id);
      setSaveStatus('saved');
      setFormOpen(false);
      setSavedSnapshot(null);

      // Recompute rather than trust the stored chart_data blob as-is: a
      // chart saved before a schema change (e.g. the sect feature added
      // western.sect/planetSect) won't have the newer fields, and
      // downstream UI/prompt code assumes every chart has them. Recomputing
      // from the stored birth input keeps a saved profile current with
      // whatever the chart shape is today instead of crashing on load.
      try {
        const res = await fetch('/api/chart', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(c.chart_data.input),
        });
        setChart(res.ok ? await res.json() : c.chart_data);
      } catch {
        setChart(c.chart_data); // offline/network failure — stale data beats none
      }

      fetchHdChart(c.chart_data.input);
      loadChartInterpretations(c.id);
    }
    function onChartDeleted(e: Event) {
      const { id } = (e as CustomEvent<{ id: number }>).detail;
      setSavedChartId(prev => (prev === id ? null : prev));
    }
    window.addEventListener('natal:load-chart', onLoadChart);
    window.addEventListener('natal:chart-deleted', onChartDeleted);
    return () => {
      window.removeEventListener('natal:load-chart', onLoadChart);
      window.removeEventListener('natal:chart-deleted', onChartDeleted);
    };
  }, []);

  // Export PDF: render the requested report into the print-only container,
  // mark <body> so app chrome is hidden for the print media query, then hand
  // off to the browser's native print dialog ("Save as PDF").
  useEffect(() => {
    if (!printTarget) return;
    document.body.classList.add('am-printing');
    const raf = requestAnimationFrame(() => window.print());
    function reset() {
      document.body.classList.remove('am-printing');
      setPrintTarget(null);
    }
    window.addEventListener('afterprint', reset);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('afterprint', reset);
    };
  }, [printTarget]);

  async function saveChart() {
    if (!chart || !birth) return;
    setSaveStatus('saving');
    const res = await fetch('/api/charts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ birth, chart }),
    });
    if (res.ok) {
      const { id } = await res.json();
      setSavedChartId(id);
      setSaveStatus('saved');
      window.dispatchEvent(new CustomEvent('natal:chart-saved', { detail: { id } }));
      // Batch-save any interpretations already generated in this session
      const entries: { cache_key: string; content: string }[] = [];
      const snap = lsGet(snapshotLsKey(chart));
      if (snap) entries.push({ cache_key: SNAPSHOT_CACHE_KEY, content: snap });
      interpCache.forEach((content, cache_key) => entries.push({ cache_key, content }));
      if (entries.length > 0) {
        fetch(`/api/charts/${id}/interpretations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(entries),
        }).catch(() => {});
      }
    } else {
      setSaveStatus('error');
    }
  }

  function cacheResult(key: string, text: string) {
    setInterpCache(prev => new Map(prev).set(key, text));
    lsSet(key, text);
    // Persist to Supabase if this is a saved chart
    if (savedChartId && isLoggedIn) {
      fetch(`/api/charts/${savedChartId}/interpretations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify([{ cache_key: key, content: text }]),
      }).catch(() => {});
    }
  }

  function persistSnapshotToSupabase(text: string) {
    if (!savedChartId || !isLoggedIn) return;
    fetch(`/api/charts/${savedChartId}/interpretations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([{ cache_key: SNAPSHOT_CACHE_KEY, content: text }]),
    }).catch(() => {});
  }

  function handleModeChange(m: InterpretMode) {
    setInterpMode(m);
    localStorage.setItem('interpretMode', m);
  }

  function handleResolved(b: ResolvedBirth, c: NatalChart) {
    setBirth(b);
    setChart(c);
    setFormOpen(false);
    setSaveStatus('idle');
    setSavedChartId(null);
    setSavedSnapshot(null);
    fetchHdChart(b);
  }

  return (
    <>
    <div className="flex-1 w-full am-app-shell" style={{ display: 'flex', flexDirection: 'column' }}>

      {/* ── Frieze: the sky now on arrival, the birth sky once cast ── */}
      {chart ? <BirthAtmosphereHero chart={chart} /> : <TodaySky />}

      {/* ── Folio: the promise and the birth form, written into the page ── */}
      {(!chart || formOpen) && (
        <section className="am-main nm-folio-wrap" style={{ maxWidth: 1240, width: '100%', margin: '0 auto', padding: '36px 40px 72px' }}>
          <div className="nm-folio">
            <aside className="nm-gloss nm-folio-gloss" aria-label="How charts are reckoned">
              <p style={{ margin: 0 }}><span className="nm-rubric" style={{ fontStyle: 'normal' }}>Reckoned by</span><br />the Swiss Ephemeris, to the second of arc</p>
              <p style={{ margin: '18px 0 0' }}><span className="nm-rubric" style={{ fontStyle: 'normal' }}>Traditions</span><br />tropical and Lahiri sidereal, read side by side</p>
              <p style={{ margin: '18px 0 0' }}><span className="nm-rubric" style={{ fontStyle: 'normal' }}>From the same moment</span><br />{preview ? 'Human Design, vibrational harmonics, IPSE' : 'vibrational harmonics, IPSE'}</p>
            </aside>
            <div className="nm-folio-promise">
              <h1 className="nm-promise">
                <span className="nm-initial" aria-hidden="true">{chart ? 'R' : 'Y'}</span>
                <span className="sr-only">{chart ? 'R' : 'Y'}</span>{chart ? 'ecast the chart with corrected birth details.' : 'our birth sky, read in two traditions and drawn to the second of arc.'}
              </h1>
              {!chart && (
                <p className="nm-lede">
                  Western and Vedic charts side by side, with every other system reckoned from the same moment.
                  Interpretations are written only when you ask for them.
                </p>
              )}
            </div>
            <div className="nm-folio-form">
              <BirthForm onResolved={handleResolved} initial={chart ? birth : null} onCancel={chart ? () => setFormOpen(false) : undefined} />
              {!chart && (
                <p className="nm-lede-narrow">Western and Vedic side by side. Interpretations are written only when you ask.</p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ── Content column ── */}
      <main className="am-main" style={{
        maxWidth: 1240, width: '100%', margin: '0 auto',
        padding: '0 40px 96px',
        marginTop: 0,
        position: 'relative', zIndex: 3,
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>

        {/* Birth line */}
        {chart && birth && !formOpen && (
          <section style={{ borderBottom: '1px solid var(--line)', padding: '16px 0', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
            <p style={{ margin: 0, fontSize: 18, color: 'var(--fg-muted)', fontFamily: 'var(--font-display)', lineHeight: 1.5 }}>
              {birth.name ? <span style={{ color: 'var(--fg)' }}>{birth.name} · </span> : null}
              {formatBirthDate(birth.date, birth.time)}
              {(birth.city || birth.region) && ` · ${[birth.city, birth.region].filter(Boolean).join(', ')}`}
            </p>
            <div style={{ display: 'flex', gap: 22, alignItems: 'baseline' }}>
              {isLoggedIn && saveStatus !== 'saved' && (
                <button onClick={saveChart} disabled={saveStatus === 'saving'} className="nm-link">
                  {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'error' ? 'Saving failed. Try again' : 'Save this chart'}
                </button>
              )}
              {saveStatus === 'saved' && <span className="nm-gloss">Saved to your charts</span>}
              <button onClick={() => setFormOpen(true)} className="nm-link">Edit birth details</button>
            </div>
          </section>
        )}

        {chart && !formOpen && (
          <>
            <SectionNav section={section} onChange={setSection} chart={chart} preview={preview} />

            {section === 'chart' && (
              <>
                {/* Introduction */}
                <SectionHead title="Western Astrology" note="Tropical zodiac · Placidus houses" />
                <p style={{ margin: '4px 0 12px', fontSize: 19, color: 'var(--fg-muted)', fontFamily: 'var(--font-display)', lineHeight: 1.6, maxWidth: 680 }}>
                  Western astrology is the system most widely practiced across Europe and the Americas, built on the tropical zodiac — twelve signs measured from the spring equinox rather than from the fixed positions of background stars. Its natal chart maps exactly where the Sun, Moon, and planets stood against this zodiac, and against the twelve houses fixed by your precise birth time and location, at the moment you were born.
                </p>
                <p style={{ margin: '0 0 16px', fontSize: 19, color: 'var(--fg-muted)', fontFamily: 'var(--font-display)', lineHeight: 1.6, maxWidth: 680 }}>
                  Everything below — the Big Three, the chart wheel, and the detailed tables — is read from that same chart, through the lens this system is built for: personality, psychological pattern, and the way someone relates to themselves and others.
                </p>

                <div style={{ borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', padding: '12px 0', margin: '0 0 16px' }}>
                  <Disclosure label="More on how a Western chart is built">
                    <p style={{ margin: '0 0 12px', fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 21, color: 'var(--fg)' }}>
                      {WESTERN_LEARN_MORE.heading}
                    </p>
                    {WESTERN_LEARN_MORE.intro.map((para, i) => (
                      <p key={i} style={{ margin: '0 0 12px', fontSize: 17, lineHeight: 1.7 }}>{para}</p>
                    ))}
                    <p style={{ margin: '0 0 8px', fontSize: 17, lineHeight: 1.7 }}>{WESTERN_LEARN_MORE.listIntro}</p>
                    <ul style={{ margin: '0 0 16px', padding: '0 0 0 18px', display: 'flex', flexDirection: 'column', gap: 9 }}>
                      {WESTERN_LEARN_MORE.items.map(item => (
                        <li key={item.term} style={{ fontSize: 17, lineHeight: 1.7 }}>
                          <strong>{item.term}:</strong> {item.description}
                        </li>
                      ))}
                    </ul>
                    {WESTERN_LEARN_MORE.outro.map((para, i) => (
                      <p key={i} style={{ margin: i === 0 ? '0 0 12px' : 0, fontSize: 17, lineHeight: 1.7 }}>{para}</p>
                    ))}
                  </Disclosure>
                </div>

                {/* Big Three */}
                <SectionHead title="The Big Three" note="Sun · Moon · Rising" />
                <BigThree chart={chart} />

                {/* Chart Wheel — the main visual, led with before the denser
                    text sections below */}
                <SectionHead
                  title="The Chart Wheel"
                  note="Western · Tropical · Placidus"
                  action={<PdfExportButton busy={printTarget === 'tropical'} onClick={() => setPrintTarget('tropical')} />}
                />
                <section>
                  <div style={{ padding: '10px 0 16px' }}>
                    <p className="nm-gloss" style={{ margin: '0 0 14px', textAlign: 'center' }}>
                      Select a sign or house to read about it; select a planet to have it interpreted.
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'center', padding: '0 0 18px' }}>
                      <div className="am-wheel" style={{ maxWidth: 600, width: '100%' }}>
                        <WesternWheel chart={chart} onInterpret={setInterpSection} />
                      </div>
                    </div>
                    {/* Aspect color legend */}
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 22, flexWrap: 'wrap', paddingBottom: 14 }}>
                      {[
                        { label: 'Trine · Sextile', color: 'var(--aspect-harmonious)' },
                        { label: 'Square · Opposition', color: 'var(--aspect-dynamic)' },
                        { label: 'Conjunction', color: 'var(--aspect-neutral)' },
                        { label: 'Quincunx', color: 'var(--aspect-minor)' },
                      ].map(l => (
                        <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ width: 20, height: 2, background: l.color, flexShrink: 0, display: 'inline-block' }} />
                          <span style={{ fontSize: 15, color: 'var(--fg-muted)', fontFamily: 'var(--font-display)' }}>{l.label}</span>
                        </div>
                      ))}
                    </div>
                    <Disclosure label="What this shows">
                      The lines across the center are <strong>aspects</strong> — geometric relationships between planets that describe how their energies interact, colored above by type.
                    </Disclosure>
                  </div>
                </section>

                {/* Chart at a Glance */}
                <SectionHead title="Your Chart at a Glance" />
                <ChartSnapshot
                  chart={chart}
                  savedText={savedSnapshot ?? undefined}
                  onPersist={persistSnapshotToSupabase}
                />

                {/* Reading style — compact, no section header of its own */}
                <section style={{ padding: '18px 0 2px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <ModeSelector mode={interpMode} onChange={handleModeChange} />
                  <ProviderSelector value={interpProvider} onChange={setInterpProvider} />
                </section>

                {/* The Tables */}
                <SectionHead title="The Tables" note="Ephemeris data" />
                <section>
                  {/* Tab bar */}
                  <div role="tablist" aria-label="Ephemeris tables" style={{ display: 'flex', gap: 24, borderBottom: '1px solid var(--line)', overflowX: 'auto' }}>
                    {TABS.map(t => (
                      <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className="nm-tab">{t.label}</button>
                    ))}
                  </div>
                  {/* Collapsible description */}
                  <div style={{ padding: '14px 0 6px' }}>
                    <Disclosure label={`About ${TABS.find(t => t.id === tab)!.label.toLowerCase()}`}>
                      {TAB_DESC[tab]}
                    </Disclosure>
                  </div>
                  {/* Table content */}
                  <div style={{ padding: '4px 0 14px', overflowX: 'auto' }}>
                    {tab === 'planets'   && <PlanetTable    chart={chart} onInterpret={setInterpSection} />}
                    {tab === 'houses'    && <HouseTable     chart={chart} onInterpret={setInterpSection} />}
                    {tab === 'aspects'   && <AspectTable    chart={chart} onInterpret={setInterpSection} />}
                    {tab === 'dignities' && <DignityTable   chart={chart} />}
                  </div>
                </section>
              </>
            )}

            {section === 'topics' && (
              <>
                <SectionHead title="Life Topics" note="Ranked by chart emphasis" />
                <TopicsPanel chart={chart} onInterpret={setInterpSection} />
              </>
            )}


            {section === 'compare' && preview && (
              <>
                <SectionHead title="Compatibility" note="Synastry" />
                <section style={{ padding: '4px 2px 0' }}>
                    <FeatureCard
                      title="Synastry"
                      description="Add a second birth chart to see how your placements interact — overlapping houses, cross-aspects, and where the friction and ease actually sit."
                      ctaLabel="Add a second chart"
                      onOpen={() => setModal('synastry')}
                    />
                </section>
              </>
            )}

            {section === 'vedic' && (
              <>
                <SectionHead
                  title="Vedic Astrology"
                  note="Sidereal · Lahiri ayanamsa · Whole Sign houses"
                  action={<PdfExportButton busy={printTarget === 'vedic'} onClick={() => setPrintTarget('vedic')} />}
                />
                <p style={{ margin: '4px 0 12px', fontSize: 19, color: 'var(--fg-muted)', fontFamily: 'var(--font-display)', lineHeight: 1.6, maxWidth: 680 }}>
                  Vedic astrology (jyotiṣa) reads the same birth moment against the sidereal zodiac, anchored to the fixed stars, and gives particular weight to how life themes unfold over time. While Western astrology primarily explores your personality, inner psychology, motivations, and potential, Vedic astrology places greater emphasis on life direction, karmic lessons, planetary strength, and the timing of significant periods of growth and change. It also analyzes unique techniques such as house rulers, nakshatras (lunar constellations), yogas (powerful planetary combinations), and planetary cycles to provide additional insight into areas such as relationships, career, purpose, and spiritual development.
                </p>
                <p style={{ margin: '0 0 16px', fontSize: 19, color: 'var(--fg-muted)', fontFamily: 'var(--font-display)', lineHeight: 1.6, maxWidth: 680 }}>
                  Rather than replacing your Western chart, Vedic astrology adds another layer of understanding. Together, these two traditions offer complementary perspectives—one helping you understand <em>who you are</em>, and the other illuminating <em>how your life&apos;s journey may unfold</em>.
                </p>

                <div style={{ borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', padding: '12px 0', margin: '0 0 16px' }}>
                  <Disclosure label="More on how Vedic astrology differs">
                    <p style={{ margin: '0 0 12px', fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 21, color: 'var(--fg)' }}>
                      {VEDIC_LEARN_MORE.heading}
                    </p>
                    {VEDIC_LEARN_MORE.intro.map((para, i) => (
                      <p key={i} style={{ margin: '0 0 12px', fontSize: 17, lineHeight: 1.7 }}>{para}</p>
                    ))}
                    <p style={{ margin: '0 0 8px', fontSize: 17, lineHeight: 1.7 }}>{VEDIC_LEARN_MORE.listIntro}</p>
                    <ul style={{ margin: '0 0 16px', padding: '0 0 0 18px', display: 'flex', flexDirection: 'column', gap: 9 }}>
                      {VEDIC_LEARN_MORE.items.map(item => (
                        <li key={item.term} style={{ fontSize: 17, lineHeight: 1.7 }}>
                          <strong>{item.term}:</strong> {item.description}
                        </li>
                      ))}
                    </ul>
                    {VEDIC_LEARN_MORE.outro.map((para, i) => (
                      <p key={i} style={{ margin: i === 0 ? '0 0 12px' : 0, fontSize: 17, lineHeight: 1.7 }}>{para}</p>
                    ))}
                  </Disclosure>
                </div>

                <section>
                  <div style={{ padding: '12px 0 6px' }}>
                    <Disclosure label="Ayanamsa and nakshatras, in more detail">
                      The <strong>ayanamsa</strong> is the angular offset between the tropical and sidereal zodiacs for a given date — this chart uses the Lahiri ayanamsa, the most widely used standard in Vedic astrology. Each planet&apos;s <strong>Nakshatra</strong> (lunar mansion) and <strong>pada</strong> (quarter-division) refine its placement further, and each Nakshatra has its own ruling planet, much like signs have ruling planets in the Western system.
                    </Disclosure>
                  </div>
                  <p className="nm-gloss" style={{ margin: '0 0 4px' }}>
                    Lahiri ayanamsa <span style={{ fontFamily: 'var(--font-mono)', fontStyle: 'normal', fontSize: 14 }}>{chart.vedic.ayanamsa.toFixed(4)}°</span>
                  </p>
                  <div style={{ padding: '8px 16px 16px' }}>
                    <div style={{ maxWidth: 420, margin: '0 auto' }}>
                      <NorthIndianDiamond chart={chart} />
                    </div>
                  </div>
                  <div style={{ padding: '4px 8px 14px', overflowX: 'auto' }}>
                    <VedicRashiTable chart={chart} onInterpret={setInterpSection} />
                  </div>
                </section>
              </>
            )}

            {section === 'humandesign' && preview && (
              <>
                <SectionHead title="Human Design" />
                <section style={{ padding: '4px 2px 0' }}>
                    <FeatureCard
                      title="Human Design"
                      description="A synthesis of astrology, the I Ching, and the chakra system that maps your energy type, decision-making authority, and life purpose — calculated from your exact birth data."
                      tags={['Energy Type', 'Inner Authority', 'Profile', 'Bodygraph', 'Gates']}
                      ctaLabel="Open the bodygraph"
                      onOpen={() => setHdDrawerOpen(true)}
                    />
                </section>
              </>
            )}

            {section === 'vibrational' && (
              <>
                <SectionHead
                  title="Vibrational Astrology"
                  note="Harmonic charts · D. Cochrane"
                />
                <p style={{ margin: '4px 0 12px', fontSize: 19, color: 'var(--fg-muted)', fontFamily: 'var(--font-display)', lineHeight: 1.6, maxWidth: 680 }}>
                  Vibrational astrology — also called harmonic astrology — retunes your birth chart to a specific numeric frequency and asks a simple question: at this frequency, which planets line up? Doing this reveals concentrated pockets of energy that are invisible in a standard chart reading but resolve into an exact, tight conjunction once the chart is viewed through the right harmonic. Where your Western chart maps the overall architecture of your personality and your Vedic chart traces how your life&apos;s themes unfold over time, harmonic astrology zooms in on specific frequencies to show <em>where</em> your energy concentrates most intensely.
                </p>
                <p style={{ margin: '0 0 12px', fontSize: 19, color: 'var(--fg-muted)', fontFamily: 'var(--font-display)', lineHeight: 1.6, maxWidth: 680 }}>
                  This section focuses on the eleven frequencies the researcher David Cochrane&apos;s own work identifies as especially significant: the 5th (creativity &amp; play), 7th (introversion, focus &amp; skill), 8th (self-motivation &amp; central life themes), 9th (community &amp; healing), 11th (instability &amp; constant change), 13th (the drive to rise above), 17th (empathy), 19th (production &amp; creation), 23rd &amp; 29th (non-linearity — holding many perspectives at once), and 31st (personal transformation). People use this technique to surface innate talents and drives that a standard reading can miss entirely — someone with no obvious creative emphasis elsewhere in their chart may still carry an exceptionally tight 5th-harmonic conjunction pointing to a real, specific creative gift.
                </p>
                <p style={{ margin: '0 0 16px', fontSize: 19, color: 'var(--fg-muted)', fontFamily: 'var(--font-display)', lineHeight: 1.6, maxWidth: 680 }}>
                  This is not a replacement for your Western or Vedic chart — it&apos;s an additional, more specialized lens for going deeper into where your energy is genuinely concentrated, rather than a full personality or life-path reading on its own. Most charts show strong conjunctions in only a few harmonics; the method reports concentration where it exists rather than assigning a reading to every frequency.
                </p>
                <VibrationalPanel chart={chart} mode={interpMode} onInterpret={setInterpSection} />
              </>
            )}

            {section === 'ipse' && (() => {
              const isMinor = isMinorChart(chart.input.date);
              return (
                <>
                  <SectionHead
                    title={isMinor ? 'Learning & Growth Style' : 'IPSE Profile'}
                    note="How you think, execute, find meaning, and process emotion"
                  />
                  <div style={{ marginTop: 10 }}>
                    <IPSEPanel chart={chart} mode={interpMode} hdChart={hdChart} onInterpret={setInterpSection} />
                  </div>
                </>
              );
            })()}

            {section === 'childhood' && (
              <>
                <div style={{ margin: '2px 2px 6px' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 500, color: 'var(--fg)', lineHeight: 1.2 }}>
                      Childhood &amp; Lineage Imprints
                    </span>
                    <span className="nm-gloss">Symbolic, for reflection only</span>
                  </div>
                  <p style={{ margin: '6px 0 0', fontSize: 17, color: 'var(--fg-muted)', fontFamily: 'var(--font-sans)', lineHeight: 1.6 }}>
                    A symbolic read of early psychological patterns and adaptive strategies suggested by your planetary configuration.
                  </p>
                </div>
                <section style={{ padding: '4px 2px 0' }}>
                  <ChildhoodImprintsSection
                    chart={chart}
                    mode={interpMode}
                    onInterpret={setInterpSection}
                  />
                </section>
              </>
            )}
          </>
        )}

        {/* ── Modals / drawers ── */}
        {modal === 'transits' && chart && (
          <TransitsDrawer chart={chart} onClose={() => setModal(null)} onInterpret={setInterpSection} />
        )}
        {modal === 'progressions' && chart && (
          <ProgressionsDrawer chart={chart} onClose={() => setModal(null)} onInterpret={setInterpSection} />
        )}
        {modal === 'dashas' && chart && (
          <DashasDrawer chart={chart} onClose={() => setModal(null)} onInterpret={setInterpSection} />
        )}
        {modal === 'synastry' && chart && (
          <SynastryDrawer chart={chart} onClose={() => setModal(null)} onInterpret={setInterpSection} />
        )}
        {hdDrawerOpen && (
          <HumanDesignDrawer
            hdChart={hdChart}
            natalChart={chart}
            loading={hdLoading}
            onClose={() => setHdDrawerOpen(false)}
            onInterpret={setInterpSection}
            mode={interpMode}
            isMinor={chart ? isMinorChart(chart.input.date) : false}
          />
        )}

        {modal && !['transits', 'progressions', 'dashas', 'synastry'].includes(modal) && (
          <PlaceholderModal
            title={MODALS.find(m => m.id === modal)!.label}
            phase={MODALS.find(m => m.id === modal)!.phase}
            onClose={() => setModal(null)}
          />
        )}

        {interpSection && chart && (() => {
          if (interpProvider === 'comparison') {
            return (
              <ComparisonPanel
                chart={chart}
                section={interpSection}
                onClose={() => setInterpSection(null)}
                mode={interpMode}
              />
            );
          }
          const provider = interpProvider as InterpretationProvider;
          const cKey   = buildProviderCacheKey(chart, interpSection, interpMode, provider);
          const cached = interpCache.get(cKey) ?? lsGet(cKey);
          return (
            <InterpretationPanel
              chart={chart}
              section={interpSection}
              onClose={() => setInterpSection(null)}
              mode={interpMode}
              provider={provider}
              cachedText={cached}
              onCached={(text) => cacheResult(cKey, text)}
            />
          );
        })()}
      </main>
    </div>

    {/* ── PDF export report (hidden on screen, shown only for window.print) ── */}
    <div className="am-print-only">
      {printTarget === 'tropical' && chart && <PrintReportTropical chart={chart} />}
      {printTarget === 'vedic'    && chart && <PrintReportVedic    chart={chart} />}
    </div>
    </>
  );
}
