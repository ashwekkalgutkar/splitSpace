export function Tally({ count, label }: { readonly count: number; readonly label?: string }) {
  const safeCount = Math.max(0, Math.min(count, 100));
  const groups = Math.floor(safeCount / 5);
  const remainder = safeCount % 5;
  const totalUnits = groups + (remainder > 0 ? 1 : 0);
  const svgWidth = Math.max(24, totalUnits * 28);

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
      <svg
        width={svgWidth}
        height="24"
        viewBox={`0 0 ${String(svgWidth)} 24`}
        role="img"
        aria-label={label ?? `${String(count)} entries`}
      >
        {Array.from({ length: groups }, (_, gIdx) => {
          const x0 = gIdx * 28 + 3;
          return (
            <g key={gIdx} stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="square">
              <line x1={x0} y1="3" x2={x0} y2="21" />
              <line x1={x0 + 5} y1="3" x2={x0 + 5} y2="21" />
              <line x1={x0 + 10} y1="3" x2={x0 + 10} y2="21" />
              <line x1={x0 + 15} y1="3" x2={x0 + 15} y2="21" />
              <line x1={x0 - 2} y1="19" x2={x0 + 18} y2="5" stroke="var(--sindoor)" />
            </g>
          );
        })}
        {remainder > 0 ? (
          <g stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="square">
            {Array.from({ length: remainder }, (_, idx) => {
              const x = groups * 28 + 3 + idx * 5;
              return <line key={idx} x1={x} y1="3" x2={x} y2="21" />;
            })}
          </g>
        ) : null}
      </svg>
      <span className="mono-num" style={{ fontSize: '0.875rem' }}>
        {count}
      </span>
    </span>
  );
}
