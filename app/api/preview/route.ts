import { cookies } from 'next/headers';
import { PREVIEW_COOKIE, codeMatches, hasPreviewAccess, previewToken } from '@/lib/preview/access';

// GET: whether this browser may see sections under testing.
export async function GET() {
  return Response.json({ access: await hasPreviewAccess() });
}

// POST { code }: grant access for 90 days when the code matches PREVIEW_CODE.
export async function POST(req: Request) {
  let code: unknown;
  try { ({ code } = await req.json()); } catch { /* fall through to 401 */ }
  if (!codeMatches(code)) return Response.json({ access: false }, { status: 401 });
  (await cookies()).set(PREVIEW_COOKIE, previewToken()!, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
    path: '/', maxAge: 60 * 60 * 24 * 90,
  });
  return Response.json({ access: true });
}

// DELETE: give access up.
export async function DELETE() {
  (await cookies()).delete(PREVIEW_COOKIE);
  return Response.json({ access: false });
}
