import { formatNumber } from "@/lib/format-number";

/** "660 kcal left · 69 g protein to go" (or "over" once past the target). */
export function IntakeStrip({
  kcalLeft,
  proteinLeft,
  prefix,
}: {
  kcalLeft: number | null;
  proteinLeft: number | null;
  prefix?: string;
}) {
  if (kcalLeft === null || proteinLeft === null) return null;
  const over = kcalLeft < 0;
  return (
    <p className="flex justify-between gap-3 rounded-xl bg-surface px-3.5 py-2.5 text-[13px] text-muted-foreground">
      <span>
        {prefix}
        <b className="font-semibold text-foreground">
          {formatNumber(Math.abs(Math.round(kcalLeft)))}
        </b>{" "}
        kcal {over ? "over" : "left"}
      </span>
      <span>
        <b className="font-semibold text-primary-text">
          {Math.max(0, Math.round(proteinLeft))} g
        </b>{" "}
        protein to go
      </span>
    </p>
  );
}
