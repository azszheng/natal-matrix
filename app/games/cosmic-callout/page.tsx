import type { Metadata } from 'next';
import HowToPlay from '@/components/games/cosmic-callout/HowToPlay';
import StartGame from '@/components/games/cosmic-callout/StartGame';
import { multiplayerAvailable } from '@/lib/games/cosmic-callout/room/store';
import { personalAvailable } from '@/lib/games/cosmic-callout/personal/generate';

export const metadata: Metadata = {
  title: 'Cosmic Callout',
  description: 'A party game of “Who is most likely to…”, where every card is secretly tied to a zodiac sign. Play on one device or on everyone’s phones.',
};

export default function CosmicCalloutPage() {
  return (
    <div className="cc-page">
      <h1 className="cc-h1">Cosmic Callout</h1>
      <p className="cc-lede">
        Decide who in your group is most likely to do each thing; only then does the card reveal the zodiac archetype behind it.
      </p>
      <div style={{ margin: '18px 0 8px' }}><HowToPlay /></div>
      <StartGame multiplayer={multiplayerAvailable()} personal={personalAvailable()} />
    </div>
  );
}
