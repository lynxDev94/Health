import { CameraIcon, PlusIcon } from "@/components/icons";

// Food logging arrives in Phase 3; the button is a placeholder until then.
export function AddFoodButton() {
  return (
    <button
      type="button"
      aria-disabled="true"
      className="mt-1 flex h-14 items-center gap-3 rounded-button border-2 border-primary bg-surface px-4 text-left text-foreground"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary text-primary-foreground">
        <CameraIcon size={20} strokeWidth={2.2} />
      </span>
      <span className="flex flex-1 flex-col">
        <span className="font-display text-xl font-bold tracking-[0.04em]">
          ADD FOOD
        </span>
        <span className="text-xs text-muted-foreground">
          Photo · barcode · label · type it
        </span>
      </span>
      <PlusIcon size={18} />
    </button>
  );
}
