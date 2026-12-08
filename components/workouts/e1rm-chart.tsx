export type ChartPoint = { date: string; value: number };

const WIDTH = 210;
const HEIGHT = 56;
const PAD = 6;

/** Small line chart of estimated 1RM over time (oldest → newest). */
export function E1rmChart({ points }: { points: readonly ChartPoint[] }) {
  if (points.length < 2) return null;
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = points.map((p, i) => {
    const x = PAD + (i / (points.length - 1)) * (WIDTH - 2 * PAD);
    const y = HEIGHT - PAD - ((p.value - min) / span) * (HEIGHT - 2 * PAD);
    return [x, y] as const;
  });
  const last = coords.at(-1);
  const first = points[0];
  const latest = points.at(-1);
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Estimated 1-rep max from ${first?.value} kg to ${latest?.value} kg over ${points.length} sessions`}
      className="h-14 flex-1"
      preserveAspectRatio="none"
    >
      <polyline
        points={coords.map(([x, y]) => `${x},${y}`).join(" ")}
        fill="none"
        className="stroke-primary"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {last ? (
        <circle cx={last[0]} cy={last[1]} r="4.5" className="fill-foreground" />
      ) : null}
    </svg>
  );
}
