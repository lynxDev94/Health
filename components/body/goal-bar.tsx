import {
  goalProgress,
  milestoneMarks,
  milestonesReached,
} from "@/lib/rules/body/milestones";

/** Progress from the start weight to the goal, with a tick every 5 kg. */
export function GoalBar({
  startKg,
  currentKg,
  goalKg,
}: {
  startKg: number;
  currentKg: number;
  goalKg: number;
}) {
  const marks = milestoneMarks(startKg, goalKg);
  const share = goalProgress(startKg, currentKg, goalKg);
  const reached = milestonesReached(startKg, currentKg, goalKg);
  const position = (kg: number) => ((startKg - kg) / (startKg - goalKg)) * 100;
  const percent = Math.round(share * 100);

  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="progressbar"
        aria-label={`Progress to ${goalKg} kg`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}% of the way${reached.length ? `, passed ${reached.join(", ")} kg` : ""}`}
        className="relative h-2.5 rounded-full bg-track"
      >
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${percent}%` }}
        />
        {marks.map((kg) => (
          <span
            key={kg}
            aria-hidden="true"
            className="absolute -top-0.75 h-4 w-0.5 bg-border-strong"
            style={{ left: `${position(kg)}%` }}
          />
        ))}
      </div>
      <div
        className="flex justify-between text-[11px] text-muted-foreground"
        aria-hidden="true"
      >
        <span>{startKg}</span>
        {marks.map((kg) => (
          <span key={kg}>{kg}</span>
        ))}
        <span>{goalKg} kg</span>
      </div>
    </div>
  );
}
