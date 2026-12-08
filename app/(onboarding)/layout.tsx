import { type ReactNode, Suspense } from "react";

import { ColorModeSync } from "@/components/color-mode-sync";
import { requireSignedInUser } from "@/lib/auth/session";

// Onboarding sits outside the (app) group: no bottom nav, and no onboarding redirect.
export default function OnboardingLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense
      fallback={
        <Shell>
          <div
            aria-busy="true"
            aria-label="Loading"
            className="h-[480px] rounded-card bg-muted"
          />
        </Shell>
      }
    >
      <SignedInShell>{children}</SignedInShell>
    </Suspense>
  );
}

async function SignedInShell({ children }: { children: ReactNode }) {
  const user = await requireSignedInUser();
  return (
    <Shell accent={user.accent}>
      <ColorModeSync mode={user.colorMode} />
      {children}
    </Shell>
  );
}

function Shell({ accent, children }: { accent?: string; children: ReactNode }) {
  return (
    <div data-accent={accent} className="min-h-dvh">
      <main className="mx-auto flex max-w-md flex-col px-5 pt-[max(1.125rem,env(safe-area-inset-top))] pb-[calc(7rem+env(safe-area-inset-bottom))]">
        {children}
      </main>
    </div>
  );
}
