import { useId, type CSSProperties } from 'react';

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type StampTone = 'cobalt' | 'sindoor' | 'ink';

export interface StampProps {
  readonly label: string;
  readonly seedId: string;
  readonly tone?: StampTone;
  readonly animate?: boolean;
}

const TONE_COLOR: Record<StampTone, string> = {
  cobalt: 'var(--cobalt)',
  sindoor: 'var(--sindoor)',
  ink: 'var(--ink)',
};

export function Stamp({ label, seedId, tone = 'sindoor', animate = false }: StampProps) {
  const filterId = useId().replace(/:/g, '');
  const hash = hashString(seedId);
  // Deterministic angle within [-4, +4] degrees per entry id
  const angleDeg = ((hash % 801) / 100 - 4).toFixed(2);
  const color = TONE_COLOR[tone];
  const width = Math.max(96, label.length * 11 + 28);

  const style: CSSProperties = {
    display: 'inline-block',
    transform: `rotate(${angleDeg}deg)`,
    ['--stamp-rot' as string]: `${angleDeg}deg`,
  };

  return (
    <span className={animate ? 'stamp-animate' : undefined} style={style}>
      <svg
        width={width}
        height="34"
        viewBox={`0 0 ${String(width)} 34`}
        role="img"
        aria-label={label}
        style={{ overflow: 'visible', display: 'block' }}
      >
        <defs>
          <filter id={filterId} x="-5%" y="-10%" width="110%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.16"
              numOctaves="2"
              seed={hash % 100}
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="1.6"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
        <g filter={`url(#${filterId})`}>
          <rect
            x="2"
            y="2"
            width={width - 4}
            height="30"
            rx="1"
            fill="none"
            stroke={color}
            strokeWidth="2.2"
          />
          <text
            x={width / 2}
            y="22"
            textAnchor="middle"
            fill={color}
            style={{
              fontFamily: 'var(--font-stamp)',
              fontSize: '13px',
              letterSpacing: '0.1em',
            }}
          >
            {label}
          </text>
        </g>
      </svg>
    </span>
  );
}
