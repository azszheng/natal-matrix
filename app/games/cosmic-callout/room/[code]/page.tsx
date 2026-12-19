import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import RoomGame from '@/components/games/cosmic-callout/RoomGame';
import { normalizeCode } from '@/lib/games/cosmic-callout/room/security';
import { personalAvailable } from '@/lib/games/cosmic-callout/personal/generate';

export const metadata: Metadata = {
  title: 'Cosmic Callout room',
  robots: { index: false, follow: false },
};

export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const code = normalizeCode((await params).code);
  if (!code) notFound();
  return (
    <div className="cc-page">
      <RoomGame code={code} personalEnabled={personalAvailable()} />
    </div>
  );
}
