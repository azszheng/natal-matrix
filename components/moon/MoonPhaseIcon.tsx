'use client';

import { useId } from 'react';
import { moonPhaseBucket, type MoonPhaseBucket } from '@/lib/astro/moonPhase';

const PHASE_IMAGE: Record<MoonPhaseBucket, string> = {
  newMoon:        '/assets/moon/phases/new-moon.png',
  waxingCrescent: '/assets/moon/phases/waxing-crescent.png',
  firstQuarter:   '/assets/moon/phases/first-quarter.png',
  waxingGibbous:  '/assets/moon/phases/waxing-gibbous.png',
  fullMoon:       '/assets/moon/phases/full-moon.png',
  waningGibbous:  '/assets/moon/phases/waning-gibbous.png',
  lastQuarter:    '/assets/moon/phases/last-quarter.png',
  waningCrescent: '/assets/moon/phases/waning-crescent.png',
};

type Props = {
  /** 0 (new) to 1 (full) */
  illuminatedFraction: number;
  /** true = waxing (lit on the right limb), false = waning (lit on the left) — standard Northern Hemisphere view */
  isWaxing: boolean;
  /** px, 32-256 supported */
  size?: number;
  className?: string;
};

/**
 * Renders one of the 8 real photographic moon-phase images (see
 * public/assets/moon/phases), rather than a procedurally drawn silhouette.
 *
 * illuminatedFraction/isWaxing describe a continuous phase, but only 8
 * discrete photos exist -- they're inverted back to an equivalent 0-360°
 * phase angle (the idealized cos relationship illuminationFromPhaseAngle()
 * uses in reverse) purely to bucket into the nearest named phase via
 * moonPhaseBucket(), the same bucketing BirthAtmosphere's moonPhaseLabel()
 * uses, so the displayed photo always matches any phase name shown next to
 * it. The tiny difference between this idealized inversion and a real
 * chart's elongation-based angle is well within a single 45°-wide bucket.
 */
export default function MoonPhaseIcon({ illuminatedFraction, isWaxing, size = 96, className }: Props) {
  const rawId = useId().replace(/[:]/g, '');
  const r = size / 2;
  const cx = r, cy = r;
  const clipId = `${rawId}-disk`;

  const k = Math.max(0, Math.min(1, illuminatedFraction));
  const halfAngle = Math.acos(1 - 2 * k) * (180 / Math.PI); // 0-180
  const phaseAngleDeg = isWaxing ? halfAngle : 360 - halfAngle;
  const bucket = moonPhaseBucket(phaseAngleDeg);

  return (
    <svg
      width={size} height={size} viewBox={`0 0 ${size} ${size}`}
      className={className} role="img" aria-label={`Moon phase: ${bucket}`}
    >
      <defs>
        <clipPath id={clipId}><circle cx={cx} cy={cy} r={r - 0.5} /></clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {/* The crescent photos' lit sliver is thin and only a little brighter
            than the surrounding earthshine-grey dark side -- at icon sizes
            that reads as barely distinguishable from New Moon. A contrast
            boost pushes the dark side toward true black and the lit side
            toward true white, which doesn't change the photo's content, just
            makes the real crescent shape legible at a glance. */}
        <image href={PHASE_IMAGE[bucket]} x={0} y={0} width={size} height={size} preserveAspectRatio="xMidYMid slice"
          style={{ filter: 'contrast(1.6) brightness(1.1)' }} />
      </g>
      <circle cx={cx} cy={cy} r={r - 0.6} fill="none" stroke="rgba(20,14,8,0.18)" strokeWidth={Math.max(0.6, size * 0.006)} />
    </svg>
  );
}
