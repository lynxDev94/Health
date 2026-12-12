import { type ReactNode, Suspense } from "react";

import { ColorModeSync } from "@/components/color-mode-sync";
import { ForegroundRefresh } from "@/components/foreground-refresh";
import { CaptureSheetHost } from "@/components/life/capture-sheet";
import { BillPayHost } from "@/components/money/bill-pay";
import { ReviewStepBar } from "@/components/life/review-step-bar";
import { BottomNav, BottomNavView } from "@/components/nav/bottom-nav";
import { Sidebar, SidebarView } from "@/components/nav/sidebar";
import { PlanSheetHost } from "@/components/plan/plan-sheet";
import {
  RememberSpace,
  SpacePrefsCookie,
} from "@/components/spaces/remember-space";
import { EnabledSpacesProvider } from "@/components/spaces/spaces-context";
import { UndoToastHost } from "@/components/ui/undo-toast";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { userInitial } from "@/lib/profile/user-initial";
import {
  DEFAULT_SPACE_PREFS,
  encodeSpacePrefs,
  type SpaceId,
} from "@/lib/spaces/spaces";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    // Neutral fallback: every route below brings its own sized skeleton.
    <Suspense
      fallback={
        <AppShell>
          <div
            aria-busy="true"
            aria-label="Loading"
            className="h-9 w-1/2 rounded-cell bg-muted"
          />
        </AppShell>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}

// Reads the session, so it must render behind the Suspense boundary above.
async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const user = await requireAppUser();
  const today = userToday(user);
  const { enabled } = user.spaces;

  return (
    <EnabledSpacesProvider spaces={enabled}>
      <AppShell
        accent={user.accent}
        initial={userInitial(user.displayName)}
        displayName={user.displayName?.trim() || null}
        spaces={enabled}
      >
        <ColorModeSync mode={user.colorMode} />
        <ForegroundRefresh
          today={today}
          timezone={user.timezone}
          dayStartHour={user.dayStartHour}
        />
        <UndoToastHost />
        <CaptureSheetHost />
        <BillPayHost />
        {enabled.includes("plan") ? <PlanSheetHost today={today} /> : null}
        <SpacePrefsCookie value={encodeSpacePrefs(user.spaces)} />
        <Suspense fallback={null}>
          <RememberSpace />
        </Suspense>
        {/* Weekly review: the step bar on top of a list opened from the review. */}
        <Suspense fallback={null}>
          <ReviewStepBar />
        </Suspense>
        {children}
      </AppShell>
    </EnabledSpacesProvider>
  );
}

function AppShell({
  accent,
  initial = null,
  displayName = null,
  spaces = DEFAULT_SPACE_PREFS.enabled,
  children,
}: {
  accent?: string;
  initial?: string | null;
  displayName?: string | null;
  /** the spaces that are on (the loading shell shows the defaults) */
  spaces?: readonly SpaceId[];
  children: ReactNode;
}) {
  return (
    <div data-accent={accent} className="min-h-dvh">
      <Suspense
        fallback={
          <SidebarView
            initial={initial}
            name={displayName}
            pathname={null}
            spaces={spaces}
          />
        }
      >
        <Sidebar initial={initial} name={displayName} />
      </Suspense>
      {/* Phones: one column above the bottom nav. md up: beside the sidebar, centred, max 75rem. */}
      <div className="md:pl-[calc(5rem+env(safe-area-inset-left))] lg:pl-[calc(15rem+env(safe-area-inset-left))]">
        <main className="mx-auto flex max-w-md flex-col gap-7 px-5 pt-[max(1.375rem,env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:max-w-[75rem] md:pt-[max(2rem,env(safe-area-inset-top))] md:pr-[max(2rem,env(safe-area-inset-right))] md:pb-[max(2.5rem,env(safe-area-inset-bottom))] md:pl-8">
          {children}
        </main>
      </div>
      <Suspense fallback={<BottomNavView pathname={null} />}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
