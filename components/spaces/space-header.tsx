import Link from "next/link";
import type { ReactNode } from "react";

import type { IsoDate } from "@/lib/dates/iso-date";
import type { SpaceId } from "@/lib/spaces/spaces";

import { SpaceSwitch } from "./space-switch";
import { spaceSummaries } from "./space-summaries";

/**
 * Top row of a space's start screens: the space title that opens the switch menu, any
 * extra buttons, and the avatar (Settings) on phones.
 */
export function SpaceHeader({
  space,
  userId,
  today,
  initial,
  actions,
}: {
  space: SpaceId;
  userId: string;
  today: IsoDate;
  /** first letter of the name, for the Settings button */
  initial: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <SpaceSwitch
        current={space}
        summaries={spaceSummaries({ userId, today })}
      />
      <div className="flex items-center gap-2">
        {actions}
        <Link
          href="/settings"
          aria-label="Profile and settings"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-inverse text-base font-extrabold text-inverse-foreground md:hidden"
        >
          <span aria-hidden="true">{initial}</span>
        </Link>
      </div>
    </div>
  );
}
