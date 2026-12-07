import { cn } from "@/lib/utils";

type ProgressBarProps = {
  percent: number;
  label: string;
  tone?: "foreground" | "primary";
};

export function ProgressBar({
  percent,
  label,
  tone = "foreground",
}: ProgressBarProps) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="h-1.5 rounded-full bg-track"
    >
      <div
        className={cn(
          "h-full rounded-full",
          tone === "primary" ? "bg-primary" : "bg-foreground",
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
