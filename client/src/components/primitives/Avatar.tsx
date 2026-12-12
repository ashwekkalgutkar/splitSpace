function hashName(name: string): number {
  let h = 2166136261;
  const normalized = name.trim().toLowerCase();
  for (let i = 0; i < normalized.length; i += 1) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const AVATAR_INKS = ['var(--cobalt)', 'var(--sindoor)', 'var(--ink)'] as const;

export function Avatar({
  name,
  size = 28,
}: {
  readonly name: string;
  readonly size?: number;
}) {
  const hash = hashName(name);
  const shapeIndex = hash % 4;
  const ink = AVATAR_INKS[(hash >>> 3) % AVATAR_INKS.length] ?? 'var(--ink)';
  const rotation = (((hash >>> 6) % 21) - 10) * 1.5;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      role="img"
      aria-label={name}
      style={{ flexShrink: 0, display: 'inline-block', verticalAlign: 'middle' }}
    >
      <g transform={`rotate(${String(rotation)} 14 14)`} stroke={ink} strokeWidth="2" fill="none">
        {shapeIndex === 0 ? <circle cx="14" cy="14" r="9" /> : null}
        {shapeIndex === 1 ? <rect x="6" y="6" width="16" height="16" /> : null}
        {shapeIndex === 2 ? <polygon points="14,4 24,22 4,22" /> : null}
        {shapeIndex === 3 ? <polygon points="14,4 24,14 14,24 4,14" /> : null}
        <circle cx="14" cy="14" r="2.2" fill={ink} />
      </g>
    </svg>
  );
}
