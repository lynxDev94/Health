"use client";

import { useTheme } from "next-themes";
import {
  type ReactNode,
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";

import { Column, Columns } from "@/components/layout/columns";
import { saveAppearance } from "@/app/(app)/settings/actions";
import { SettingsGroup } from "@/components/settings/settings-list";
import { Chip } from "@/components/ui/chip";
import type { AppearanceChange } from "@/lib/profile/settings-schema";
import {
  ACCENTS,
  type Accent,
  COLOR_MODES,
  type ColorMode,
} from "@/lib/theme/accents";
import { cn } from "@/lib/utils";
import { callAction } from "@/lib/workouts/call-action";

const ACCENT_NAMES: Record<Accent, string> = {
  ember: "Ember",
  volt: "Volt",
  gold: "Gold",
  ice: "Ice",
};

const MODE_LABELS: Record<ColorMode, string> = {
  dark: "Dark",
  light: "Light",
  system: "Match phone",
};

/**
 * Accent swatches and colour mode, saved to the profile on tap. The Settings screen
 * (wrapped in `data-accent`) shows a new accent at once; the rest of the app follows
 * when the save re-renders the layout. A failed save puts both back.
 */
export function ThemeSettings({
  accent: savedAccent,
  colorMode: savedMode,
  before,
  after,
}: {
  accent: Accent;
  colorMode: ColorMode;
  /** the Settings sections above and below the theme card, so they preview it too */
  before: ReactNode;
  after: ReactNode;
}) {
  const { setTheme } = useTheme();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const groupId = useId();
  const [look, setLook] = useOptimistic(
    { accent: savedAccent, colorMode: savedMode },
    (current, change: AppearanceChange) => ({ ...current, ...change }),
  );

  // A failed save undoes the mode only when no newer tap followed it, and then to the
  // latest saved mode rather than the one this tap saw.
  const latestTap = useRef(0);
  const savedModeRef = useRef(savedMode);
  useEffect(() => {
    savedModeRef.current = savedMode;
  }, [savedMode]);

  const save = (change: AppearanceChange) => {
    setError(null);
    const tap = ++latestTap.current;
    startTransition(async () => {
      setLook(change);
      if ("colorMode" in change) setTheme(change.colorMode);
      const result = await callAction(() => saveAppearance(change));
      if (result.ok || tap !== latestTap.current) return;
      setError(result.error);
      if ("colorMode" in change) setTheme(savedModeRef.current);
    });
  };

  return (
    <div data-accent={look.accent} className="flex flex-col gap-7">
      {/* lg up: account and goals on the left; theme, time and Log out on the right. */}
      <Columns>
        <Column className="lg:gap-7">{before}</Column>
        <Column className="lg:gap-7">
          <SettingsGroup id="theme-title" title="THEME">
            <div className="flex flex-col gap-3 rounded-[18px] bg-surface p-4">
              <fieldset className="flex gap-3">
                <legend className="sr-only">Accent colour</legend>
                {ACCENTS.map((value) => (
                  <label
                    key={value}
                    data-accent={value}
                    className={cn(
                      // Centres the sr-only radio inside the swatch (its static position).
                      "flex size-11 cursor-pointer items-center justify-center rounded-full bg-primary has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60",
                      look.accent === value && "border-3 border-foreground",
                    )}
                  >
                    <input
                      type="radio"
                      name={`accent${groupId}`}
                      value={value}
                      checked={look.accent === value}
                      onChange={() => save({ accent: value })}
                      aria-label={`${ACCENT_NAMES[value]} theme`}
                      className="sr-only"
                    />
                  </label>
                ))}
              </fieldset>
              <fieldset className="flex flex-wrap gap-1.5">
                <legend className="sr-only">Colour mode</legend>
                {COLOR_MODES.map((value) => (
                  <Chip
                    key={value}
                    type="radio"
                    name={`colorMode${groupId}`}
                    value={value}
                    checked={look.colorMode === value}
                    onChange={() => save({ colorMode: value })}
                  >
                    {MODE_LABELS[value]}
                  </Chip>
                ))}
              </fieldset>
              <p aria-live="polite" className="min-h-0 text-sm">
                {error ? (
                  <span className="text-destructive">{error}</span>
                ) : pending ? (
                  <span className="sr-only">Saving…</span>
                ) : null}
              </p>
            </div>
          </SettingsGroup>
          {after}
        </Column>
      </Columns>
    </div>
  );
}
