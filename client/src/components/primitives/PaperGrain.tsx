import { useId } from 'react';

export function PaperGrain() {
  const filterId = useId().replace(/:/g, '');
  return (
    <svg className="paper-grain" aria-hidden="true">
      <filter id={filterId}>
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#${filterId})`} />
    </svg>
  );
}
