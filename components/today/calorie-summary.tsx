import { ProgressBar } from "@/components/ui/progress-bar";
import { formatNumber } from "@/lib/format";
import { percentOf, remaining } from "@/lib/rules/progress";

import { AddFoodButton } from "./add-food-button";

type CalorieSummaryProps = {
  kcalEaten: number;
  kcalTarget: number;
  proteinEaten: number;
  proteinTarget: number;
};

export function CalorieSummary({
  kcalEaten,
  kcalTarget,
  proteinEaten,
  proteinTarget,
}: CalorieSummaryProps) {
  return (
    <section
      aria-label="Calories and protein"
      className="flex flex-col gap-2.5"
    >
      <h1 className="font-display text-[64px] leading-[0.9] font-extrabold tracking-[-0.01em]">
        {formatNumber(remaining(kcalEaten, kcalTarget))}
        <span className="text-[26px] font-bold text-muted-foreground">
          {" "}
          KCAL LEFT
        </span>
      </h1>
      <div className="grid grid-cols-2 gap-3">
        <Stat
          label="Eaten"
          value={`${formatNumber(kcalEaten)} / ${formatNumber(kcalTarget)}`}
          percent={percentOf(kcalEaten, kcalTarget)}
          tone="foreground"
        />
        <Stat
          label="Protein"
          value={`${proteinEaten} / ${proteinTarget} g`}
          percent={percentOf(proteinEaten, proteinTarget)}
          tone="primary"
        />
      </div>
      <AddFoodButton />
    </section>
  );
}

function Stat({
  label,
  value,
  percent,
  tone,
}: {
  label: string;
  value: string;
  percent: number;
  tone: "foreground" | "primary";
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between text-[13px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold">{value}</span>
      </div>
      <ProgressBar percent={percent} label={`${label} vs target`} tone={tone} />
    </div>
  );
}
