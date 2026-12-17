import { createHash, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

// Server-side preview access for sections still under testing (Compatibility,
// Human Design). The code lives only in the server env var PREVIEW_CODE; the
// browser holds an httpOnly cookie carrying a hash of it, never the code.
// With PREVIEW_CODE unset, the sections are hidden from everyone.

export const PREVIEW_COOKIE = 'nm_preview';

function token(code: string): string {
  return createHash('sha256').update(`natal-matrix-preview:${code}`).digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a), bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function previewToken(): string | null {
  const code = process.env.PREVIEW_CODE;
  return code ? token(code) : null;
}

export function codeMatches(candidate: unknown): boolean {
  const code = process.env.PREVIEW_CODE;
  return !!code && typeof candidate === 'string' && safeEqual(token(candidate), token(code));
}

export async function hasPreviewAccess(): Promise<boolean> {
  const expected = previewToken();
  if (!expected) return false;
  const got = (await cookies()).get(PREVIEW_COOKIE)?.value;
  return !!got && safeEqual(got, expected);
}
