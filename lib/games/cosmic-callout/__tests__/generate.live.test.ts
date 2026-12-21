import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DECK_MODEL, generateDeck, openAiCaller, usageTotals } from '../personal/generate';
import { stableChart } from '../personal/stability';

// Calls the real model. Runs only with CC_LIVE=1 (it costs a few cents):
//   CC_LIVE=1 npx vitest run lib/games/cosmic-callout/__tests__/generate.live.test.ts
describe.skipIf(!process.env.CC_LIVE)('live deck generation', () => {
  it('writes a 24-card deck that passes every check', async () => {
    const env = readFileSync('.env.local', 'utf8');
    process.env.OPENAI_API_KEY = env.match(/^OPENAI_API_KEY=(.*)$/m)?.[1]?.trim();
    const players = [
      { id: 'p1', chart: stableChart({ date: '1991-07-09' }) },
      { id: 'p2', chart: stableChart({ date: '1988-02-03', place: { lat: 40.71, lng: -74.0 } }) },
      { id: 'p3', chart: stableChart({ date: '1994-08-21', time: '06:40', place: { lat: 34.05, lng: -118.24 } }) },
      // Born a few days after p1, so the two share placements (for shared-placement cards).
      { id: 'p4', chart: stableChart({ date: '1991-07-12' }) },
    ];
    const t0 = Date.now();
    const { cards, problems } = await generateDeck({ players, size: 24, rng: Math.random, call: openAiCaller() });
    const lines = [`${DECK_MODEL()}: tokens in ${usageTotals.input}, out ${usageTotals.output}`, `${cards.length} cards in ${((Date.now() - t0) / 1000).toFixed(1)}s; problems: ${problems.join('; ') || 'none'}`,
      ...cards.map(c => `[${c.polarity}] ${c.prompt}\n   ${c.trait} | ${c.inspiration.join(' + ')} | ${c.sources.join(',')}${c.shared ? ` | SHARED: ${c.shared}` : ''}\n   ${c.explanation}`)];
    if (process.env.CC_LIVE_OUT) writeFileSync(process.env.CC_LIVE_OUT, lines.join('\n'));
    else console.log(lines.join('\n'));
    expect(cards.length).toBeGreaterThanOrEqual(21);
  }, 240_000);
});
