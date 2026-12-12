export function Skeleton({
  width = '100%',
  height = '1rem',
  rows = 1,
}: {
  readonly width?: string;
  readonly height?: string;
  readonly rows?: number;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }} aria-busy="true">
      {Array.from({ length: rows }, (_, idx) => (
        <div
          key={idx}
          className="khata-skeleton"
          style={{ width: idx === rows - 1 && rows > 1 ? '72%' : width, height }}
        />
      ))}
    </div>
  );
}
