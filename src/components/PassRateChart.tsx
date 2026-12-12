/** Single-series bar chart (no legend needed). Hover shows exact value via <title>; a table follows for screen readers. */
export function PassRateChart({ data }: { data: { label: string; rate: number | null; n: number }[] }) {
  const W = 320, H = 150, pad = { l: 30, r: 6, t: 10, b: 22 };
  const bw = (W - pad.l - pad.r) / data.length;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / 100);
  return (
    <figure className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="First-photo pass rate by day">
        {[0, 50, 100].map((g) => (
          <g key={g}>
            <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} stroke="#e3e6eb" strokeWidth={1} />
            <text x={pad.l - 4} y={y(g) + 4} fontSize={10} textAnchor="end" fill="#545c68">{g}%</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = pad.l + i * bw + bw * 0.2;
          const w = bw * 0.6;
          return (
            <g key={i}>
              {d.rate != null ? (
                <g>
                  <title>{`${d.label}: ${d.rate}% (${d.n} sections)`}</title>
                  <rect x={x - 4} y={pad.t} width={w + 8} height={H - pad.t - pad.b} fill="transparent" />
                  <path d={`M${x},${y(0)} V${y(d.rate) + 4} q0,-4 4,-4 h${w - 8} q4,0 4,4 V${y(0)} Z`} fill={i === data.length - 1 ? "#1946d1" : "#8fa6e8"} />
                  {i === data.length - 1 && <text x={x + w / 2} y={y(d.rate) - 4} fontSize={11} fontWeight={700} textAnchor="middle" fill="#121417">{d.rate}%</text>}
                </g>
              ) : (
                <text x={x + w / 2} y={y(0) - 4} fontSize={10} textAnchor="middle" fill="#8a919c">–</text>
              )}
              <text x={x + w / 2} y={H - 6} fontSize={10} textAnchor="middle" fill="#545c68">{d.label}</text>
            </g>
          );
        })}
      </svg>
      <details className="text-xs text-mute mt-1"><summary className="cursor-pointer">Show as table</summary>
        <table className="tbl"><tbody>{data.map((d) => <tr key={d.label}><td>{d.label}</td><td>{d.rate == null ? "No checks" : `${d.rate}% of ${d.n}`}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
