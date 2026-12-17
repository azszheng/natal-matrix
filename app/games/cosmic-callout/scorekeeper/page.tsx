import type { Metadata } from 'next';
import ScorekeeperGame from '@/components/games/cosmic-callout/ScorekeeperGame';
import HowToPlay from '@/components/games/cosmic-callout/HowToPlay';

export const metadata: Metadata = {
  title: 'Cosmic Callout · one device',
  robots: { index: false },
};

export default function ScorekeeperPage() {
  return (
    <div className="cc-page">
      <h1 className="cc-h1" style={{ fontSize: 'clamp(30px, 7vw, 42px)' }}>Cosmic Callout</h1>
      <p className="cc-lede" style={{ fontSize: 18 }}>One device, one scorekeeper. This game is saved in this browser only.</p>
      <div style={{ margin: '14px 0 18px' }}><HowToPlay /></div>
      <ScorekeeperGame />
    </div>
  );
}
