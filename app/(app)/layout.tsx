import { type ReactNode, Suspense } from "react";

import { ColorModeSync } from "@/components/color-mode-sync";
import { BottomNav } from "@/components/nav/bottom-nav";
import { TodaySkeleton } from "@/components/today/today-skeleton";
import { requireAppUser } from "@/lib/auth/session";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<AppShell>{<TodaySkeleton />}</AppShell>}>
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
      <main className="mx-auto flex max-w-md flex-col gap-3 px-5 pt-5.5 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
