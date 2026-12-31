import React from 'react';
import 'katex/dist/katex.min.css';
import { BlockMath } from 'react-katex';

interface FlashcardMathProps {
  latex: string;
  compact?: boolean;
}

export default function FlashcardMath({ latex, compact = false }: FlashcardMathProps) {
  return (
    <div
      className={`qi-fc-math ${compact ? 'is-compact' : ''}`}
      aria-label="Quantum equation"
    >
      <BlockMath
        math={latex}
        errorColor="#fb7185"
        renderError={() => <code className="qi-fc-math-fallback">{latex}</code>}
      />
    </div>
  );
}
