import { NextRequest, NextResponse } from 'next/server';
import type { ResolvedBirth } from '@/lib/astro/types';
import { computeHumanDesignChart } from '@/lib/astro/humandesign';
import { hasPreviewAccess } from '@/lib/preview/access';

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  // Human Design is still under testing: only preview browsers may compute it.
  if (!(await hasPreviewAccess())) {
    return NextResponse.json({ error: 'Not available' }, { status: 404 });
  }
  let body: ResolvedBirth;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body.utc || typeof body.lat !== 'number' || typeof body.lng !== 'number') {
    return NextResponse.json(
      { error: 'Missing required fields: utc, lat, lng' },
      { status: 400 },
    );
  }

  try {
    const chart = computeHumanDesignChart(body);
    return NextResponse.json(chart);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Human Design calculation failed';
    console.error('[human-design/route] Error:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
