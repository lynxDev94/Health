import { type ReactNode, Suspense } from "react";

import { ColorModeSync } from "@/components/color-mode-sync";
import { ForegroundRefresh } from "@/components/foreground-refresh";
import { BottomNav, BottomNavView } from "@/components/nav/bottom-nav";
import { requireAppUser } from "@/lib/auth/session";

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

  return (
    <AppShell accent={user.accent}>
      <ColorModeSync mode={user.colorMode} />
      <ForegroundRefresh />
      {children}
    </AppShell>
  );
}

function AppShell({
  accent,
  children,
}: {
  accent?: string;
  children: ReactNode;
}) {
  return (
    <div data-accent={accent} className="min-h-dvh">
      <main className="mx-auto flex max-w-md flex-col gap-7 px-5 pt-[max(1.375rem,env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:wide-page:max-w-5xl md:wide-page:px-8">
        {children}
      </main>
      <Suspense fallback={<BottomNavView pathname={null} />}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
