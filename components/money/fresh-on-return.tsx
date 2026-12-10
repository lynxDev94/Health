"use client";

import { Fragment, type ReactNode, useEffect, useState } from "react";

/**
 * Starts its children afresh on every visit. Next keeps a left screen mounted but hidden
 * (for Back); hiding runs effect cleanups, so bumping the key there drops the old
 * amount, note, picked chip and day before the screen is shown again.
 */
export function FreshOnReturn({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0);
  useEffect(() => () => setVisit((count) => count + 1), []);
  return <Fragment key={visit}>{children}</Fragment>;
}
