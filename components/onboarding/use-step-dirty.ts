"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Whether a step's form changed since it was shown. Next keeps a left page mounted but
 * hidden (for Back); hiding runs effect cleanups, so the form drops its edits there and
 * a later browser Back shows the saved answers, not discarded ones.
 */
export function useStepDirty() {
  const formRef = useRef<HTMLFormElement>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const form = formRef.current;
    return () => {
      form?.reset();
      setDirty(false);
    };
  }, []);

  return { formRef, dirty, markDirty: () => setDirty(true) };
}
