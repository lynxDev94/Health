import { ClipboardList } from "lucide-react";
import Link from "next/link";

import { CameraIcon, PlusIcon } from "@/components/icons";

export function AddFoodButton() {
  return (
    <Link
      href="/food/new"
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
          Barcode · saved meals · manual
        </span>
      </span>
      <PlusIcon size={18} />
    </Link>
  );
}

/** Under Add food on Today: the way into the food log (days and trends). */
export function FoodLogButton() {
  return (
    <Link
      href="/food"
      className="flex h-11 items-center justify-center gap-2 rounded-button bg-muted text-sm font-semibold"
    >
      <ClipboardList size={18} aria-hidden="true" />
      Food log
    </Link>
  );
}
