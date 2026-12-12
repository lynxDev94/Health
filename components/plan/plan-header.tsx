import type { ReactNode } from "react";

import { SpaceHeader } from "@/components/spaces/space-header";
import type { AppUser } from "@/lib/auth/session";
import { userInitial } from "@/lib/profile/user-initial";

/** "PLAN ▾" and the avatar, on Plan's Today and Calendar screens. */
export function PlanHeader({ user }: { user: AppUser }) {
  return (
    <header>
      <SpaceHeader space="plan" initial={userInitial(user.displayName)} />
    </header>
  );
}

/** The column Plan's screens sit in. */
export function PlanColumn({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-5 md:max-w-2xl">{children}</div>;
}

export function PlanSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading"
      className="flex flex-col gap-5 md:max-w-2xl"
    >
      <div className="flex h-11 items-center justify-between">
        <div className="h-8 w-28 rounded-cell bg-muted" />
        <div className="size-11 rounded-full bg-muted md:hidden" />
      </div>
      <div className="h-4 w-40 rounded-cell bg-muted" />
      <div className="h-15 rounded-2xl bg-muted" />
      <div className="h-15 rounded-2xl bg-muted" />
      <div className="h-80 rounded-card bg-muted" />
    </div>
  );
}
