import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { computeSynastry } from '../synastryScoring';
import { ALL_THEMES, themeStrength, type ReferenceKind } from '../synastrySummary';
import { randomPair, seeded, type Known } from './synastryPairs';

// Rebuilds synastryReference.json. Run after changing aspect scores, orbs,
// theme rules or themeStrength:
//   WRITE_SYNASTRY_REFERENCE=1 npx vitest run lib/astro/__tests__/synastryReference.gen.test.ts
it.runIf(process.env.WRITE_SYNASTRY_REFERENCE)('writes the reference', () => {
  const out: Record<string, Record<string, number[]>> = {};
  for (const kind of ['tt', 'tu', 'tp', 'uu', 'up', 'pp'] as ReferenceKind[]) {
    const r = seeded(20261228);
    const values = Object.fromEntries(ALL_THEMES.map(t => [t, [] as number[]]));
    for (let i = 0; i < 2500; i++) {
      const s = computeSynastry(...randomPair(r, kind[0] as Known, kind[1] as Known));
      for (const t of ALL_THEMES) values[t].push(themeStrength(t, s.aspects, s.overlays, s.patterns));
    }
    out[kind] = Object.fromEntries(ALL_THEMES.map(t => {
      const v = values[t].sort((a, b) => a - b);
      return [t, Array.from({ length: 21 }, (_, i) => Number(v[Math.round((i / 20) * (v.length - 1))].toFixed(3)))];
    }));
  }
  const text = JSON.stringify(out, null, 1).replace(/\[\s+([^\]]+?)\s+\]/g, (_, x) => `[${x.replace(/\s+/g, ' ')}]`);
  writeFileSync(new URL('../synastryReference.json', import.meta.url), text + '\n');
}, 600_000);
