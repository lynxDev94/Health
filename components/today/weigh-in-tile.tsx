type WeighInTileProps = { lastKg: number; goalKg: number };

export function WeighInTile({ lastKg, goalKg }: WeighInTileProps) {
  return (
    <section
      aria-label="Weigh-in"
      className="flex items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3"
    >
      <div className="flex-1">
        <div className="text-[11px] font-bold tracking-[0.1em] text-primary-text">
          WEIGH-IN DAY
        </div>
        <div className="text-sm text-foreground-soft">
          Last week {lastKg} kg · goal {goalKg} kg
        </div>
      </div>
      <button
        type="button"
        aria-disabled="true"
        className="h-11 rounded-xl bg-inverse px-4 text-sm font-bold text-inverse-foreground"
      >
        Log weight
      </button>
    </section>
  );
}
