import type { Metadata } from "next";
import { Suspense } from "react";

import { BrandTile } from "@/components/brand-tile";
import { DumbbellIcon, UserIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ForgetStoredTimer } from "@/components/workouts/forget-stored-timer";
import { safeNextPath } from "@/lib/auth/safe-next-path";

import { signInWithGoogle } from "./actions";

export const metadata: Metadata = { title: "Sign in · Health" };

type SearchParams = PageProps<"/login">["searchParams"];

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <ForgetStoredTimer />
      <div className="flex flex-col gap-4">
        <BrandTile>
          <DumbbellIcon size={30} strokeWidth={2.4} />
        </BrandTile>
        <h1 className="font-display text-[76px] leading-[0.85] font-extrabold">
          TRAIN.
          <br />
          EAT.
          <br />
          <span className="text-primary-text">TRACK.</span>
        </h1>
        <p className="max-w-[300px] text-base leading-normal text-foreground-soft">
          Your workouts, food, habits and a coach that knows all of it.
        </p>
      </div>
      <div className="flex flex-col gap-3">
        <Suspense fallback={<GoogleSignInForm next="/" />}>
          <LoginControls searchParams={searchParams} />
        </Suspense>
        <p className="text-center text-xs text-muted-foreground">
          Private app · invited accounts only
        </p>
      </div>
    </>
  );
}

async function LoginControls({ searchParams }: { searchParams: SearchParams }) {
  const { error, next } = await searchParams;
  return (
    <>
      {error ? (
        <p role="alert" className="text-center text-sm text-destructive">
          Sign-in didn&apos;t complete. Please try again.
        </p>
      ) : null}
      <GoogleSignInForm
        next={safeNextPath(typeof next === "string" ? next : null)}
      />
    </>
  );
}

function GoogleSignInForm({ next }: { next: string }) {
  return (
    <form action={signInWithGoogle}>
      <input type="hidden" name="next" value={next} />
      <Button type="submit" variant="inverse" size="lg" className="w-full">
        <UserIcon size={20} strokeWidth={2.2} />
        Continue with Google
      </Button>
    </form>
  );
}
