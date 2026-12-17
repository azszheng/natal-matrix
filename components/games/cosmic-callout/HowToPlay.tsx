import Disclosure from '@/components/ui/Disclosure';

export default function HowToPlay() {
  return (
    <Disclosure label="How to play">
      <ol style={{ margin: 0, paddingLeft: 22, display: 'grid', gap: 8 }}>
        <li>A card asks &ldquo;Who is most likely to…&rdquo;. Everyone thinks of the real person in the group who fits it best. There is no right answer and no astrology knowledge is needed.</li>
        <li>On one device, talk it over and the scorekeeper taps the chosen name. On everyone&rsquo;s phones, each player votes privately and the most votes wins the card.</li>
        <li>Only then is the card turned over: its zodiac sign, element, light or shadow side, and the trait behind it.</li>
        <li>Any card can be skipped. A skipped card is set aside, does not come back, and does not count as a round.</li>
        <li>At the end, each person sees how the group saw them: the signs, elements and sides of the cards they were given.</li>
      </ol>
      <p style={{ margin: '12px 0 0' }}>
        For entertainment and reflection. Zodiac associations are archetypal, not a validated personality assessment.
      </p>
    </Disclosure>
  );
}
