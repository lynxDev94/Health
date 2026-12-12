"use client";

import { useId, useOptimistic, useState, useTransition } from "react";

import { saveSpacePrefs } from "@/app/(app)/settings/actions";
import { SettingsGroup } from "@/components/settings/settings-list";
import { SwitchRow } from "@/components/money/switch-row";
import { Chip } from "@/components/ui/chip";
import {
  SPACES,
  type SpacePrefs,
  type StartSpace,
  toggleSpace,
} from "@/lib/spaces/spaces";
import { callAction } from "@/lib/workouts/call-action";

/**
 * Settings (25d): which spaces are on, and where the app opens. Saved on each tap; a
 * failed save puts the switches back. The last space that is on can't be turned off.
 */
export function SpacesSetting({ prefs: saved }: { prefs: SpacePrefs }) {
  const [, startTransition] = useTransition();
  const [prefs, setPrefs] = useOptimistic(saved);
  const [error, setError] = useState<string | null>(null);
  const groupId = useId();

  function save(next: SpacePrefs) {
    setError(null);
    startTransition(async () => {
      setPrefs(next);
      const result = await callAction(() => saveSpacePrefs(next));
      if (!result.ok) setError(result.error);
    });
  }

  function toggle(id: SpacePrefs["enabled"][number], on: boolean) {
    const next = toggleSpace(prefs, id, on);
    if (next === null) {
      setError("Keep at least one space on.");
      return;
    }
    save(next);
  }

  const startOptions: { value: StartSpace; label: string }[] = [
    { value: "last", label: "Last used" },
    ...SPACES.filter((space) => prefs.enabled.includes(space.id)).map(
      (space) => ({ value: space.id, label: space.label }),
    ),
  ];
  const onlyOne = prefs.enabled.length === 1;

  return (
    <>
      <SettingsGroup id="spaces-title" title="MY SPACES">
        <div className="flex flex-col gap-2 rounded-[18px] bg-surface p-2">
          {SPACES.map((space) => {
            const on = prefs.enabled.includes(space.id);
            return (
              <SwitchRow
                key={space.id}
                label={space.label}
                hint={space.description}
                checked={on}
                // The last space that is on stays on.
                disabled={on && onlyOne}
                onChange={(value) => toggle(space.id, value)}
              />
            );
          })}
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </SettingsGroup>
      <SettingsGroup id="start-space-title" title="OPEN THE APP IN">
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Open the app in</legend>
          {startOptions.map((option) => (
            <Chip
              key={option.value}
              type="radio"
              name={`startSpace${groupId}`}
              value={option.value}
              checked={prefs.start === option.value}
              onChange={() => save({ ...prefs, start: option.value })}
            >
              {option.label}
            </Chip>
          ))}
        </fieldset>
        <p className="text-xs text-muted-foreground">
          Only spaces you have switched on are shown. Last used opens where you
          left off on this device.
        </p>
      </SettingsGroup>
    </>
  );
}
