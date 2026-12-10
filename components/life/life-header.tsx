import { SpaceHeader } from "@/components/spaces/space-header";
import { SearchLink } from "@/components/life/search-link";
import type { AppUser } from "@/lib/auth/session";
import { userInitial } from "@/lib/profile/user-initial";

/** "LIFE ▾" and the avatar, on Life's start screens (Focus, Lists, Projects, Review). */
export function LifeHeader({ user }: { user: AppUser }) {
  return (
    <header>
      <SpaceHeader
        space="life"
        initial={userInitial(user.displayName)}
        actions={<SearchLink />}
      />
    </header>
  );
}

/** Big screen title under the header ("TOP 3", "LISTS"), with an optional line below. */
export function LifeTitle({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="font-display text-[44px] leading-[0.9] font-extrabold uppercase">
        {title}
      </h1>
      {subtitle ? (
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      ) : null}
    </div>
  );
}

export function LifeSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading"
      className="flex flex-col gap-3.5"
    >
      <div className="flex h-11 items-center justify-between">
        <div className="h-8 w-28 rounded-cell bg-muted" />
        <div className="size-11 rounded-full bg-muted md:hidden" />
      </div>
      <div className="h-10 w-40 rounded-cell bg-muted" />
      <div className="h-20 rounded-[20px] bg-muted" />
      <div className="h-20 rounded-[20px] bg-muted" />
      <div className="h-20 rounded-[20px] bg-muted" />
    </div>
  );
}
