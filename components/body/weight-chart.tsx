import { chartGeometry } from "@/lib/body/chart";
import { daysBetween } from "@/lib/dates/iso-date-math";
import type { WeeklyPoint } from "@/lib/rules/body/weight-trend";

const WIDTH = 322;
const HEIGHT = 120;

/** Weekly weigh-ins (accent line) against the target pace (dashed). */
export function WeightChart({
  points,
  target,
  label,
}: {
  points: WeeklyPoint[];
  target: { from: number; to: number } | null;
  label: string;
}) {
  const g = chartGeometry({
    weights: points.map((p) => p.weightKg),
    days: points.map((p) => daysBetween(points[0]?.date ?? p.date, p.date)),
    target,
    width: WIDTH,
    height: HEIGHT,
  });
  const last = g.points.at(-1);
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={label}
      className="h-auto w-full"
    >
      {g.gridY.map((y) => (
        <line
          key={y}
          x1={0}
          y1={y}
          x2={WIDTH}
          y2={y}
          className="stroke-muted"
          strokeWidth={1}
        />
      ))}
      {g.target ? (
        <line
          x1={g.target[0].x}
          y1={g.target[0].y}
          x2={g.target[1].x}
          y2={g.target[1].y}
          className="stroke-border-strong"
          strokeWidth={2}
          strokeDasharray="5 5"
        />
      ) : null}
      {g.points.length > 1 ? (
        <polyline
          points={g.points.map((p) => `${p.x},${p.y}`).join(" ")}
          fill="none"
          className="stroke-primary"
          strokeWidth={3}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : null}
      {g.points.slice(0, -1).map((p) => (
        <circle
          key={`${p.x}-${p.y}`}
          cx={p.x}
          cy={p.y}
          r={4}
          className="fill-primary"
        />
      ))}
      {last ? (
        <circle cx={last.x} cy={last.y} r={6} className="fill-foreground" />
      ) : null}
    </svg>
  );
}
