'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import BirthForm from '@/components/BirthForm';
import { takeBirthHandoff, type BirthHandoff } from '@/lib/birthHandoff';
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
import PinGate from '@/components/ui/PinGate';
import { SIGN_GLYPH, PLANET_GLYPH } from '@/components/charts/glyphs';
import { createClient } from '@/lib/supabase/client';
import type { ResolvedBirth, NatalChart } from '@/lib/astro/types';
import { isTimeUnknown, timeUnknownSummary } from '@/lib/astro/timeUnknown';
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
  return `snapshot_${PROMPT_VERSION}_${date}_${c.input.timeUnknown ? 'unknown' : time}_${lat.toFixed(4)}_${lng.toFixed(4)}`;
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
  dignities: 'Each planet has signs where it is at home (Domicile, Exaltation) and signs where it struggles (Detriment, Fall). This shapes how cleanly its energy expresses — not better or worse, just easier or harder.',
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
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 14, margin: '20px 2px 2px', flexWrap: 'wrap' }}>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--fg-muted)', whiteSpace: 'nowrap' }}>{title}</span>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, marginLeft: 'auto' }}>
        {note && <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.08em', color: 'var(--fg-dim)', whiteSpace: 'nowrap' }}>{note}</span>}
        {action}
      </div>
    </div>
  );
}

function PdfExportButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return (
    <button onClick={onClick} disabled={busy} style={{
      fontSize: 10, fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.08em',
      color: 'var(--fg-muted)', background: 'none', border: '1px solid var(--line)', borderRadius: 1,
      padding: '5px 10px', cursor: busy ? 'default' : 'pointer', whiteSpace: 'nowrap', opacity: busy ? 0.6 : 1,
    }}>
      {busy ? 'Preparing…' : '⭳ Export PDF'}
    </button>
  );
}

// ── Sections that need a birth time ───────────────────────────────────────────

function NeedsTime({ what, why, onAdd }: { what: string; why: string; onAdd: () => void }) {
  return (
    <div style={{ border: '1px solid var(--line)', background: 'var(--bg-raised)', padding: '18px 22px' }}>
      <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 18, color: 'var(--fg)' }}>{what} needs a birth time</p>
      <p style={{ margin: '6px 0 12px', fontSize: 14, lineHeight: 1.6, color: 'var(--fg-muted)' }}>{why}</p>
      <button type="button" onClick={onAdd} style={{ background: 'none', border: '1px solid var(--line)', padding: '8px 14px', color: 'var(--fg)', cursor: 'pointer', fontFamily: 'var(--font-mono)', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.07em' }}>Add a birth time</button>
    </div>
  );
}

// ── Big Three ─────────────────────────────────────────────────────────────────

function BigThree({ chart }: { chart: NatalChart }) {
  const sun  = chart.western.bodies.sun;
  const moon = chart.western.bodies.moon;
  const asc  = chart.western.bodies.asc;
  const noTime = isTimeUnknown(chart);
  const moonRange = chart.western.timeUnknown?.signRange.moon;
  const cards = [
    { role: 'Sun',    sub: 'Core identity', body: sun  },
    { role: 'Moon',   sub: 'Inner world',   body: moon },
    { role: 'Rising', sub: 'The mask',      body: asc  },
  ];
  return (
    <div className="am-grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
      {cards.map((c, i) => (
        <div key={c.role} className={`am-big3-cell am-big3-cell-${i}`} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '20px 22px', borderLeft: i === 0 ? 'none' : '1px solid var(--line)' }}>
          <span style={{ fontSize: 44, color: 'var(--fg-glyph)', fontFamily: 'serif', lineHeight: 1 }}>
            {noTime && (c.role === 'Rising' || (c.role === 'Moon' && moonRange)) ? '?' : SIGN_GLYPH[c.body.sign]}
          </span>
          <div>
            <p style={{ margin: 0, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', fontFamily: 'var(--font-mono)', color: 'var(--fg-dim)' }}>
              {c.role} · {c.sub}
            </p>
            <p style={{ margin: '5px 0 0', fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 22, color: 'var(--fg)', lineHeight: 1.05 }}>
              {noTime && c.role === 'Rising' ? 'Unknown'
                : noTime && c.role === 'Moon' && moonRange ? moonRange.map(x => SIGN_NAME[x]).join(' or ')
                : SIGN_NAME[c.body.sign]}
            </p>
            <p style={{ margin: '4px 0 0', fontSize: 11.5, fontFamily: 'var(--font-mono)', color: 'var(--fg-muted)' }}>
              {noTime
                ? c.role === 'Rising' ? 'Needs the birth time' : c.role === 'Moon' ? (moonRange ? (chart.input.placeUnknown ? 'Depends on time and place' : 'Changes sign that day') : 'Degree needs the time') : `${c.body.signDegree.toFixed(1)}° ${SIGN_ABBR[c.body.sign]}`
                : <>{c.body.signDegree.toFixed(1)}° {SIGN_ABBR[c.body.sign]}{c.role !== 'Rising' ? ` · H${c.body.house}` : ''}</>}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

const SIGN_ABBR: Record<string, string> = {
  aries: 'Ar', taurus: 'Ta', gemini: 'Ge', cancer: 'Cn', leo: 'Le', virgo: 'Vi',
  libra: 'Li', scorpio: 'Sc', sagittarius: 'Sg', capricorn: 'Cp', aquarius: 'Aq', pisces: 'Pi',
};

// ── Top-level section nav ────────────────────────────────────────────────────

type PageSection = 'chart' | 'topics' | 'compare' | 'vedic' | 'vibrational' | 'humandesign' | 'childhood' | 'ipse';

const TOPICS_MENU: { id: PageSection; label: string }[] = [
  { id: 'topics',    label: 'Life Themes' },
  { id: 'childhood', label: 'Childhood'   },
];

function SectionNavButton({ label, active, secondary, onClick }: {
  label: string; active: boolean; secondary?: boolean; onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="am-nav-btn" style={{
      cursor: 'pointer', whiteSpace: 'nowrap',
      fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.07em',
      fontSize: secondary ? 12 : 13,
      padding: secondary ? '8px 14px' : '9px 16px',
      borderRadius: 4,
      border: `1px solid ${active ? 'var(--fg-glyph)' : 'var(--line-chart)'}`,
      background: active ? 'rgba(201,164,76,0.14)' : 'var(--bg-raised)',
      color: active ? 'var(--fg-glyph)' : (secondary ? 'var(--fg-dim)' : 'var(--fg-muted)'),
      fontWeight: active ? 600 : 400,
      boxShadow: active ? '0 0 0 1px rgba(201,164,76,0.25)' : 'none',
      transition: 'color 0.12s, border-color 0.12s, background 0.12s',
    }}>{label}</button>
  );
}

function SectionNav({ section, onChange, chart }: { section: PageSection; onChange: (s: PageSection) => void; chart: NatalChart }) {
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
    <nav style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', padding: '2px 2px 4px' }}>
      <SectionNavButton label="Western" active={section === 'chart'} onClick={() => onChange('chart')} />
      <SectionNavButton label="Vedic" active={section === 'vedic'} onClick={() => onChange('vedic')} />

      <div ref={topicsRef} style={{ position: 'relative' }}>
        <SectionNavButton label="Topics" active={topicsActive} onClick={() => setTopicsOpen(o => !o)} />
        {topicsOpen && (
          <div style={{
            position: 'absolute', top: '100%', left: 0, marginTop: 4, zIndex: 10, minWidth: 160,
            display: 'flex', flexDirection: 'column',
            border: '1px solid var(--line)', background: 'var(--bg-raised)', boxShadow: '0 6px 18px rgba(0,0,0,0.25)',
          }}>
            {TOPICS_MENU.map((item, i) => {
              const isSelected = section === item.id;
              return (
                <button key={item.id} onClick={() => { onChange(item.id); setTopicsOpen(false); }} style={{
                  textAlign: 'left', cursor: 'pointer', whiteSpace: 'nowrap',
                  padding: '10px 14px',
                  borderTop: 'none', borderRight: 'none', borderBottom: i < TOPICS_MENU.length - 1 ? '1px solid var(--line)' : 'none',
                  borderLeft: isSelected ? '3px solid var(--fg-glyph)' : '3px solid transparent',
                  background: isSelected ? 'rgba(201,164,76,0.18)' : 'transparent',
                  fontFamily: 'var(--font-mono)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em',
                  fontWeight: isSelected ? 700 : 400,
                  color: isSelected ? 'var(--fg-glyph)' : 'var(--fg-muted)',
                }}>{item.label}</button>
              );
            })}
          </div>
        )}
      </div>

      <SectionNavButton label="Compatibility" active={section === 'compare'} onClick={() => onChange('compare')} />
      <SectionNavButton label="Human Design" active={section === 'humandesign'} onClick={() => onChange('humandesign')} />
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
      border: '1px solid var(--line)', background: 'var(--bg-raised)', padding: '18px 20px',
      display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap',
    }}>
      <div style={{ flex: '1 1 260px' }}>
        {tag && (
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.08em', color: 'var(--fg-dim)', textTransform: 'uppercase', border: '1px solid var(--line)', padding: '2px 8px', display: 'inline-block', marginBottom: 8 }}>
            {tag}
          </span>
        )}
        <p style={{ margin: '0 0 6px', fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 500, color: 'var(--fg)' }}>
          {title}
        </p>
        <p style={{ margin: '0 0 10px', fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--fg-dim)', lineHeight: 1.6 }}>
          {description}
        </p>
        {tags && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {tags.map(t => (
              <span key={t} style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.08em', color: 'var(--fg-dim)', border: '1px solid var(--line)', padding: '2px 8px', textTransform: 'uppercase' }}>
                {t}
              </span>
            ))}
          </div>
        )}
      </div>
      <button onClick={onOpen} style={{
        flexShrink: 0, alignSelf: 'flex-start',
        fontSize: 11, fontFamily: 'var(--font-mono)', textTransform: 'uppercase',
        letterSpacing: '0.08em', color: 'var(--fg-muted)', background: 'transparent',
        border: '1px solid var(--line)', borderRadius: 1, padding: '8px 16px', cursor: 'pointer',
      }}>
        {ctaLabel ?? 'Open →'}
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
  const [handoff,   setHandoff]   = useState<BirthHandoff | null>(null);
  const [section,   setSection]   = useState<PageSection>('chart');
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
  const [todaySkyReady, setTodaySkyReady] = useState(false);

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

  function openBirthForm() {
    setFormOpen(true);
    setTimeout(() => document.getElementById('birth-data')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
  }

  async function fetchHdChart(b: ResolvedBirth) {
    setHdChart(null);
    if (b.timeUnknown) return; // Human Design needs the birth time
    setHdLoading(true);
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

  // Birth details carried over from a game (read once, then deleted from the device).
  useEffect(() => {
    const h = takeBirthHandoff();
    if (!h) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of browser storage
    setHandoff(h);
    setFormOpen(true);
    setTimeout(() => document.getElementById('birth-data')?.scrollIntoView({ block: 'start' }), 100);
  }, []);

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

  // ── Styles ──
  const barBtn = (primary: boolean): React.CSSProperties => ({
    fontSize: 10.5, fontFamily: 'var(--font-mono)', textTransform: 'uppercase',
    letterSpacing: '0.08em',
    color: primary ? 'var(--fg-glyph)' : 'var(--fg-muted)',
    background: 'none',
    border: `1px solid ${primary ? 'var(--fg-glyph)' : 'var(--line)'}`,
    borderRadius: 1, padding: '6px 14px', cursor: 'pointer',
  });

  return (
    <>
    <div className="flex-1 w-full am-app-shell" style={{ display: 'flex', flexDirection: 'column' }}>

      {/* ── Full-bleed Hero (atmosphere + sky band) ── */}
      {chart ? <BirthAtmosphereHero chart={chart} /> : <TodaySky onReady={() => setTodaySkyReady(true)} />}

      {/* ── Content column ── */}
      <main className="am-main" style={{
        maxWidth: 1040, width: '100%', margin: '0 auto',
        padding: '0 28px 72px',
        marginTop: (chart || todaySkyReady) ? 24 : 32,
        position: 'relative', zIndex: 3,
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>

        {/* Birth bar / form */}
        {chart && birth && !formOpen ? (
          <section style={{ borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', padding: '13px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', background: 'var(--bg)' }}>
            <span style={{ fontSize: 12, color: 'var(--fg-muted)', fontFamily: 'var(--font-mono)', lineHeight: 1.5 }}>
              {SIGN_GLYPH[chart.western.bodies.sun.sign]}︎ {SIGN_NAME[chart.western.bodies.sun.sign]} Sun
              {' · '}{chart.western.timeUnknown?.signRange.moon
                ? `${chart.western.timeUnknown.signRange.moon.map(x => SIGN_NAME[x]).join(' or ')} Moon`
                : <>{SIGN_GLYPH[chart.western.bodies.moon.sign]}︎ {SIGN_NAME[chart.western.bodies.moon.sign]} Moon</>}
              {isTimeUnknown(chart) ? ' · time unknown' : <>{' · '}{SIGN_GLYPH[chart.western.bodies.asc.sign]}︎ {SIGN_NAME[chart.western.bodies.asc.sign]} rising</>}
              {' · '}{birth.date}
              {(birth.city || birth.region) && ` · ${[birth.city, birth.region].filter(Boolean).join(', ')}`}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              {isLoggedIn && saveStatus !== 'saved' && (
                <button onClick={saveChart} disabled={saveStatus === 'saving'} style={barBtn(true)}>
                  {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'error' ? 'Retry' : 'Save'}
                </button>
              )}
              {saveStatus === 'saved' && (
                <span style={{ ...barBtn(false), cursor: 'default', opacity: 0.6 }}>✓ Saved</span>
              )}
              <button onClick={() => setFormOpen(true)} style={barBtn(false)}>Edit</button>
            </div>
          </section>
        ) : (
          <section id="birth-data" style={{ border: '1px solid var(--line)', background: 'var(--bg-raised)', padding: '20px 24px', marginTop: chart ? 0 : 0 }}>
            <p style={{ margin: '0 0 18px', fontSize: 20, fontFamily: 'var(--font-display)', fontWeight: 600, letterSpacing: '0.01em', color: 'var(--fg)' }}>Birth Data</p>
            <BirthForm key={handoff ? 'handoff' : 'blank'} initial={handoff} onResolved={handleResolved} />
          </section>
        )}

        {chart && (
          <>
            <SectionNav section={section} onChange={setSection} chart={chart} />
            {isTimeUnknown(chart) && (
              <p role="note" style={{ margin: '0 0 14px', padding: '12px 16px', border: '1px solid var(--line)', borderLeft: '2px solid var(--accent)', background: 'var(--bg-raised)', fontSize: 13.5, lineHeight: 1.6, color: 'var(--fg-muted)', fontFamily: 'var(--font-sans)' }}>
                {timeUnknownSummary(chart)}{' '}
                <button type="button" onClick={openBirthForm} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--accent)', cursor: 'pointer', textDecoration: 'underline', font: 'inherit' }}>Add a birth time</button>
              </p>
            )}

            {section === 'chart' && (
              <>
                {/* Introduction */}
                <SectionHead title="Western Astrology" note={isTimeUnknown(chart) ? 'Tropical zodiac · no houses (time unknown)' : 'Tropical zodiac · Placidus houses'} />
                <p style={{ margin: '4px 2px 10px', fontSize: 15, color: 'var(--fg-muted)', fontFamily: 'var(--font-sans)', lineHeight: 1.65, maxWidth: 640 }}>
                  Western astrology is the system most widely practiced across Europe and the Americas, built on the tropical zodiac — twelve signs measured from the spring equinox rather than from the fixed positions of background stars. Its natal chart maps exactly where the Sun, Moon, and planets stood against this zodiac, and against the twelve houses fixed by your precise birth time and location, at the moment you were born.
                </p>
                <p style={{ margin: '0 2px 14px', fontSize: 15, color: 'var(--fg-muted)', fontFamily: 'var(--font-sans)', lineHeight: 1.65, maxWidth: 640 }}>
                  Everything below — the Big Three, the chart wheel, and the detailed tables — is read from that same chart, through the lens this system is built for: personality, psychological pattern, and the way someone relates to themselves and others.
                </p>

                <div style={{ border: '1px solid var(--line)', background: 'var(--bg-raised)', padding: '14px 18px', margin: '0 0 16px' }}>
                  <Disclosure label="Learn More About Western Astrology">
                    <p style={{ margin: '0 0 12px', fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 15, color: 'var(--fg)' }}>
                      {WESTERN_LEARN_MORE.heading}
                    </p>
                    {WESTERN_LEARN_MORE.intro.map((para, i) => (
                      <p key={i} style={{ margin: '0 0 12px', fontSize: 13, lineHeight: 1.7 }}>{para}</p>
                    ))}
                    <p style={{ margin: '0 0 8px', fontSize: 13, lineHeight: 1.7 }}>{WESTERN_LEARN_MORE.listIntro}</p>
                    <ul style={{ margin: '0 0 16px', padding: '0 0 0 18px', display: 'flex', flexDirection: 'column', gap: 9 }}>
                      {WESTERN_LEARN_MORE.items.map(item => (
                        <li key={item.term} style={{ fontSize: 13, lineHeight: 1.7 }}>
                          <strong>{item.term}:</strong> {item.description}
                        </li>
                      ))}
                    </ul>
                    {WESTERN_LEARN_MORE.outro.map((para, i) => (
                      <p key={i} style={{ margin: i === 0 ? '0 0 12px' : 0, fontSize: 13, lineHeight: 1.7 }}>{para}</p>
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
                  note={isTimeUnknown(chart) ? 'Western · Tropical · Aries at the left, no houses' : 'Western · Tropical · Placidus'}
                  action={<PdfExportButton busy={printTarget === 'tropical'} onClick={() => setPrintTarget('tropical')} />}
                />
                <section style={{ border: '1px solid var(--line)', background: 'var(--bg-raised)', overflow: 'hidden' }}>
                  <div style={{ padding: '22px 22px 16px' }}>
                    <p style={{ margin: '0 0 14px', textAlign: 'center', fontSize: 11, color: 'var(--fg-dim)', fontFamily: 'var(--font-mono)', letterSpacing: '0.04em' }}>
                      {isTimeUnknown(chart) ? 'Click any sign or planet to explore what it means' : 'Click any sign, house, or planet to explore what it means'}
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'center', padding: '0 0 18px' }}>
                      <div className="am-wheel" style={{ maxWidth: 460, width: '100%' }}>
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
                          <span style={{ fontSize: 11, color: 'var(--fg-muted)', fontFamily: 'var(--font-mono)' }}>{l.label}</span>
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
                <section style={{ padding: '4px 2px 2px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <ModeSelector mode={interpMode} onChange={handleModeChange} />
                  <ProviderSelector value={interpProvider} onChange={setInterpProvider} />
                </section>

                {/* The Tables */}
                <SectionHead title="The Tables" note="Ephemeris data" />
                <section style={{ border: '1px solid var(--line)', background: 'var(--bg-raised)', overflow: 'hidden' }}>
                  {/* Tab bar */}
                  <div style={{ display: 'flex', borderBottom: '1px solid var(--line)', padding: '0 8px', overflowX: 'auto' }}>
                    {TABS.filter(t => !(isTimeUnknown(chart) && t.id === 'houses')).map(t => (
                      <button key={t.id} onClick={() => setTab(t.id)} style={{
                        background: 'none', border: 'none', cursor: 'pointer', padding: '14px 16px',
                        fontSize: 12, fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.07em',
                        borderBottom: tab === t.id ? '2px solid var(--fg-glyph)' : '2px solid transparent',
                        marginBottom: -1, color: tab === t.id ? 'var(--fg-glyph)' : 'var(--fg-muted)',
                      }}>{t.label}</button>
                    ))}
                  </div>
                  {/* Collapsible description */}
                  <div style={{ padding: '16px 22px 6px' }}>
                    <Disclosure label={`About ${TABS.find(t => t.id === tab)!.label}`}>
                      {TAB_DESC[tab]}
                    </Disclosure>
                  </div>
                  {/* Table content */}
                  <div style={{ padding: '4px 8px 14px', overflowX: 'auto' }}>
                    {tab === 'planets'   && <PlanetTable    chart={chart} onInterpret={setInterpSection} />}
                    {tab === 'houses'    && !isTimeUnknown(chart) && <HouseTable     chart={chart} onInterpret={setInterpSection} />}
                    {tab === 'aspects'   && <AspectTable    chart={chart} onInterpret={setInterpSection} />}
                    {tab === 'dignities' && <DignityTable   chart={chart} />}
                  </div>
                </section>
              </>
            )}

            {section === 'topics' && (
              <>
                <SectionHead title="Life Topics" note="14 areas · ranked by chart emphasis" />
                <TopicsPanel chart={chart} onInterpret={setInterpSection} />
              </>
            )}


            {section === 'compare' && (
              <>
                <SectionHead title="Compatibility" note="Synastry" />
                <section style={{ padding: '4px 2px 0' }}>
                  <PinGate storageKey="natal:wip-unlocked" pin="8420" title="Compatibility is under testing — enter code to continue">
                    <FeatureCard
                      title="Synastry"
                      description="Add a second birth chart to see how your placements interact — overlapping houses, cross-aspects, and where the friction and ease actually sit."
                      ctaLabel="Add a second chart →"
                      onOpen={() => setModal('synastry')}
                    />
                  </PinGate>
                </section>
              </>
            )}

            {section === 'vedic' && (
              <>
                <SectionHead
                  title="Vedic Astrology"
                  note={isTimeUnknown(chart) ? 'Sidereal · Lahiri ayanamsa · signs only (time unknown)' : 'Sidereal · Lahiri ayanamsa · Whole Sign houses'}
                  action={<PdfExportButton busy={printTarget === 'vedic'} onClick={() => setPrintTarget('vedic')} />}
                />
                <p style={{ margin: '4px 2px 10px', fontSize: 15, color: 'var(--fg-muted)', fontFamily: 'var(--font-sans)', lineHeight: 1.65, maxWidth: 640 }}>
                  Vedic astrology offers a complementary lens to your birth chart, focusing on how your life&apos;s deeper patterns unfold over time. While Western astrology primarily explores your personality, inner psychology, motivations, and potential, Vedic astrology places greater emphasis on life direction, karmic lessons, planetary strength, and the timing of significant periods of growth and change. It also analyzes unique techniques such as house rulers, nakshatras (lunar constellations), yogas (powerful planetary combinations), and planetary cycles to provide additional insight into areas such as relationships, career, purpose, and spiritual development.
                </p>
                <p style={{ margin: '0 2px 14px', fontSize: 15, color: 'var(--fg-muted)', fontFamily: 'var(--font-sans)', lineHeight: 1.65, maxWidth: 640 }}>
                  Rather than replacing your Western chart, Vedic astrology adds another layer of understanding. Together, these two traditions offer complementary perspectives—one helping you understand <em>who you are</em>, and the other illuminating <em>how your life&apos;s journey may unfold</em>.
                </p>

                <div style={{ border: '1px solid var(--line)', background: 'var(--bg-raised)', padding: '14px 18px', margin: '0 0 16px' }}>
                  <Disclosure label="Learn More About Vedic Astrology">
                    <p style={{ margin: '0 0 12px', fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 15, color: 'var(--fg)' }}>
                      {VEDIC_LEARN_MORE.heading}
                    </p>
                    {VEDIC_LEARN_MORE.intro.map((para, i) => (
                      <p key={i} style={{ margin: '0 0 12px', fontSize: 13, lineHeight: 1.7 }}>{para}</p>
                    ))}
                    <p style={{ margin: '0 0 8px', fontSize: 13, lineHeight: 1.7 }}>{VEDIC_LEARN_MORE.listIntro}</p>
                    <ul style={{ margin: '0 0 16px', padding: '0 0 0 18px', display: 'flex', flexDirection: 'column', gap: 9 }}>
                      {VEDIC_LEARN_MORE.items.map(item => (
                        <li key={item.term} style={{ fontSize: 13, lineHeight: 1.7 }}>
                          <strong>{item.term}:</strong> {item.description}
                        </li>
                      ))}
                    </ul>
                    {VEDIC_LEARN_MORE.outro.map((para, i) => (
                      <p key={i} style={{ margin: i === 0 ? '0 0 12px' : 0, fontSize: 13, lineHeight: 1.7 }}>{para}</p>
                    ))}
                  </Disclosure>
                </div>

                <section style={{ border: '1px solid var(--line)', background: 'var(--bg-raised)', overflow: 'hidden' }}>
                  <div style={{ padding: '16px 22px 6px' }}>
                    <Disclosure label="Ayanamsa & Nakshatras, in more detail">
                      The <strong>ayanamsa</strong> is the angular offset between the tropical and sidereal zodiacs for a given date — this chart uses the Lahiri ayanamsa, the most widely used standard in Vedic astrology. Each planet&apos;s <strong>Nakshatra</strong> (lunar mansion) and <strong>pada</strong> (quarter-division) refine its placement further, and each Nakshatra has its own ruling planet, much like signs have ruling planets in the Western system.
                    </Disclosure>
                  </div>
                  <p style={{ margin: '0 22px 4px', fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--fg-dim)' }}>
                    Lahiri ayanamsa {chart.vedic.ayanamsa.toFixed(4)}°
                  </p>
                  {isTimeUnknown(chart) ? (
                    <p style={{ margin: '8px 22px 10px', fontSize: 13.5, lineHeight: 1.6, color: 'var(--fg-muted)' }}>
                      The chart diagram, lagna (ascendant), houses and dashas need the birth time, so only each planet&apos;s sidereal sign is shown.
                    </p>
                  ) : (
                  <div style={{ padding: '8px 16px 16px' }}>
                    <div style={{ maxWidth: 420, margin: '0 auto' }}>
                      <NorthIndianDiamond chart={chart} />
                    </div>
                  </div>
                  )}
                  <div style={{ padding: '4px 8px 14px', overflowX: 'auto' }}>
                    <VedicRashiTable chart={chart} onInterpret={setInterpSection} />
                  </div>
                </section>
              </>
            )}

            {section === 'humandesign' && (
              <>
                <SectionHead title="Human Design" />
                <section style={{ padding: '4px 2px 0' }}>
                  {isTimeUnknown(chart) ? <NeedsTime what="Human Design" why="Your type, authority and profile can change within a few hours, so Human Design needs the birth time." onAdd={openBirthForm} /> : (
                  <PinGate storageKey="natal:wip-unlocked" pin="8420" title="Human Design is under testing — enter code to continue">
                    <FeatureCard
                      title="Human Design"
                      description="A synthesis of astrology, the I Ching, and the chakra system that maps your energy type, decision-making authority, and life purpose — calculated from your exact birth data."
                      tags={['Energy Type', 'Inner Authority', 'Profile', 'Bodygraph', 'Gates']}
                      ctaLabel="Open Chart →"
                      onOpen={() => setHdDrawerOpen(true)}
                    />
                  </PinGate>
                  )}
                </section>
              </>
            )}

            {section === 'vibrational' && (
              <>
                <SectionHead
                  title="Vibrational Astrology"
                  note="Harmonic charts · D. Cochrane"
                />
                <p style={{ margin: '4px 2px 10px', fontSize: 15, color: 'var(--fg-muted)', fontFamily: 'var(--font-sans)', lineHeight: 1.65, maxWidth: 640 }}>
                  Vibrational astrology — also called harmonic astrology — retunes your birth chart to a specific numeric frequency and asks a simple question: at this frequency, which planets line up? Doing this reveals concentrated pockets of energy that are invisible in a standard chart reading but resolve into an exact, tight conjunction once the chart is viewed through the right harmonic. Where your Western chart maps the overall architecture of your personality and your Vedic chart traces how your life&apos;s themes unfold over time, harmonic astrology zooms in on specific frequencies to show <em>where</em> your energy concentrates most intensely.
                </p>
                <p style={{ margin: '0 2px 10px', fontSize: 15, color: 'var(--fg-muted)', fontFamily: 'var(--font-sans)', lineHeight: 1.65, maxWidth: 640 }}>
                  This section focuses on the eleven frequencies the researcher David Cochrane&apos;s own work identifies as especially significant: the 5th (creativity &amp; play), 7th (introversion, focus &amp; skill), 8th (self-motivation &amp; central life themes), 9th (community &amp; healing), 11th (instability &amp; constant change), 13th (the drive to rise above), 17th (empathy), 19th (production &amp; creation), 23rd &amp; 29th (non-linearity — holding many perspectives at once), and 31st (personal transformation). People use this technique to surface innate talents and drives that a standard reading can miss entirely — someone with no obvious creative emphasis elsewhere in their chart may still carry an exceptionally tight 5th-harmonic conjunction pointing to a real, specific creative gift.
                </p>
                <p style={{ margin: '0 2px 14px', fontSize: 15, color: 'var(--fg-muted)', fontFamily: 'var(--font-sans)', lineHeight: 1.65, maxWidth: 640 }}>
                  This is not a replacement for your Western or Vedic chart — it&apos;s an additional, more specialized lens for going deeper into where your energy is genuinely concentrated, rather than a full personality or life-path reading on its own. Not every harmonic will show a strong hit in every chart, and that&apos;s expected: this method is built to surface real, concentrated energy where it exists, not to force a reading onto every frequency.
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
                    {isTimeUnknown(chart)
                      ? <NeedsTime what="This profile" why="It weighs your houses, rising sign and Human Design alongside the planets, so it needs the birth time." onAdd={openBirthForm} />
                      : <IPSEPanel chart={chart} mode={interpMode} hdChart={hdChart} onInterpret={setInterpSection} />}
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
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.08em', color: 'var(--fg-dim)', whiteSpace: 'nowrap' }}>
                      Symbolic · For reflection only
                    </span>
                  </div>
                  <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--fg-muted)', fontFamily: 'var(--font-sans)', lineHeight: 1.6 }}>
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
