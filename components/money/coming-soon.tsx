import type { AppUser } from "@/lib/auth/session";

import { MoneyColumn, MoneyHeader } from "./money-header";

/** Charts and Goals until their batch ships. */
export function ComingSoon({ user, title }: { user: AppUser; title: string }) {
  return (
    <>
      <MoneyHeader user={user} />
      <MoneyColumn>
        <h1 className="font-display text-[40px] leading-[0.9] font-extrabold uppercase">
          {title}
        </h1>
        <p className="rounded-[20px] bg-surface p-4 text-sm text-muted-foreground">
          Coming in the next update.
        </p>
      </MoneyColumn>
    </>
  );
}
