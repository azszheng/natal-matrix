'use client';

import type { InterpretSection } from '@/lib/ai/prompts';

type Props = {
  section: InterpretSection;
  onInterpret: (section: InterpretSection) => void;
};

export default function InterpretButton({ section, onInterpret }: Props) {
  return (
    <button
      onClick={() => onInterpret(section)}
      title={`Write an interpretation of ${section.label}`}
      aria-label={`Interpret ${section.label}`}
      className="nm-interpret"
    >
      Interpret
    </button>
  );
}
