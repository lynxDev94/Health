export type ChartPoint = { x: number; y: number };

export type ChartGeometry = {
  points: ChartPoint[];
  target: [ChartPoint, ChartPoint] | null;
  gridY: number[];
};

const PAD_X = 10;
const PAD_Y = 20;

/**
 * Maps weekly weights (oldest first) and the target-pace line's start and end weights
 * onto an SVG box. Heavier is higher. Points sit at their day (days since the first
 * point), so a skipped week leaves a gap and the straight target line stays true;
 * without days they are spaced evenly.
 */
export function chartGeometry(input: {
  weights: readonly number[];
  days?: readonly number[];
  target: { from: number; to: number } | null;
  width: number;
  height: number;
}): ChartGeometry {
  const { weights, target, width, height } = input;
  const values = [...weights, ...(target ? [target.from, target.to] : [])];
  if (weights.length === 0) return { points: [], target: null, gridY: [] };
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const y = (kg: number) =>
    Math.round((PAD_Y + ((max - kg) / span) * (height - 2 * PAD_Y)) * 10) / 10;
  const position = (i: number) => input.days?.[i] ?? i;
  const last = position(weights.length - 1);
  const step = last > 0 ? (width - 2 * PAD_X) / last : 0;
  const x = (i: number) => Math.round((PAD_X + position(i) * step) * 10) / 10;

  return {
    points: weights.map((kg, i) => ({ x: x(i), y: y(kg) })),
    target:
      target && weights.length > 1
        ? [
            { x: x(0), y: y(target.from) },
            { x: x(weights.length - 1), y: y(target.to) },
          ]
        : null,
    gridY: [PAD_Y, height / 2, height - PAD_Y],
  };
}
