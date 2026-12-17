// One authored stroke set for the few interface marks the folio needs, drawn
// at a single 1.25 weight so they sit with the ink of the charts.

type IconProps = { size?: number; className?: string; style?: React.CSSProperties };

export function ChevronIcon({ size = 12, open = false, style }: IconProps & { open?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" fill="none"
      stroke="currentColor" strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round"
      style={{ transition: 'transform .2s cubic-bezier(.16,1,.3,1)', transform: open ? 'rotate(90deg)' : 'none', flexShrink: 0, ...style }}>
      <path d="M4.5 2.5 8 6l-3.5 3.5" />
    </svg>
  );
}

export function CaretDownIcon({ size = 10, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden="true" fill="none"
      stroke="currentColor" strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, ...style }}>
      <path d="M2 3.5 5 6.5 8 3.5" />
    </svg>
  );
}

export function ArrowRightIcon({ size = 14, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true" fill="none"
      stroke="currentColor" strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, ...style }}>
      <path d="M2 7h10M8.5 3.5 12 7l-3.5 3.5" />
    </svg>
  );
}
