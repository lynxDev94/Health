"use client";

import { createContext, type ReactNode, useContext } from "react";

import { DEFAULT_SPACE_PREFS, type SpaceId } from "@/lib/spaces/spaces";

const EnabledSpaces = createContext<readonly SpaceId[]>(
  DEFAULT_SPACE_PREFS.enabled,
);

/** The user's spaces that are on, for the space menu and the navs (set by the layout). */
export function EnabledSpacesProvider({
  spaces,
  children,
}: {
  spaces: readonly SpaceId[];
  children: ReactNode;
}) {
  return (
    <EnabledSpaces.Provider value={spaces}>{children}</EnabledSpaces.Provider>
  );
}

export function useEnabledSpaces(): readonly SpaceId[] {
  return useContext(EnabledSpaces);
}
