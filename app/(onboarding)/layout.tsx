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
    <div data-accent={accent} className="min-h-dvh md:px-8 md:py-12">
      {/* md up: a centred, bordered card like login (its tiles are surface-coloured, so the card keeps the page colour); the step button sits inside it. */}
      <main className="mx-auto flex max-w-md flex-col px-5 pt-[max(1.125rem,env(safe-area-inset-top))] pb-[calc(7rem+env(safe-area-inset-bottom))] md:max-w-2xl md:rounded-card md:border md:border-border md:px-10 md:pt-8 md:pb-8">
        {children}
      </main>
    </div>
  );
}
