import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { BrandTile } from "@/components/brand-tile";
import { LockIcon } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { readRefusedEmail } from "@/lib/auth/no-access-cookie";

export const metadata: Metadata = { title: "No access · Health" };

export default function NoAccessPage() {
  return (
    <>
      <div className="flex flex-col gap-4">
        <BrandTile tone="muted">
          <LockIcon size={28} strokeWidth={2.2} />
        </BrandTile>
        <h1 className="font-display text-6xl leading-[0.9] font-extrabold">
          NOT ON
          <br />
          THE <span className="text-primary-text">LIST</span>
        </h1>
        <p className="text-base leading-normal text-foreground-soft">
          This app is private. The account you signed in with doesn&apos;t have
          access.
        </p>
        <Suspense>
          <RefusedAccount />
        </Suspense>
      </div>
      <Link
        href="/login"
        className={buttonVariants({
          variant: "outline",
          size: "lg",
          className: "w-full",
        })}
      >
        Use another account
      </Link>
    </>
  );
}

async function RefusedAccount() {
  const email = await readRefusedEmail();
  if (!email) return null;
  return (
    <div className="rounded-[14px] bg-surface px-3.5 py-3 text-sm text-foreground-soft md:bg-muted">
      Signed in as <b className="text-foreground">{email}</b>
    </div>
  );
}
