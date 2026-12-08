"use client";

import {
  useOptimistic,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import { saveTimeZone } from "@/app/(app)/settings/actions";
import { inputClass } from "@/components/ui/field";
import { isValidTimeZone } from "@/lib/dates/time-zone";
import { callAction } from "@/lib/workouts/call-action";

const noSubscribe = () => () => undefined;
const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * The zone that decides the user's "today" (habits, food log, plan). The options come
 * from the server, so the server render and the browser agree; the device's own zone is
 * read only after hydration.
 */
export function TimeZoneSetting({
  timeZone: saved,
  options,
}: {
  timeZone: string;
  options: string[];
}) {
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [timeZone, setTimeZone] = useOptimistic(saved);
  const device = useSyncExternalStore(noSubscribe, deviceZone, () => null);

  const save = (zone: string) => {
    setError(null);
    startTransition(async () => {
      setTimeZone(zone);
      const result = await callAction(() => saveTimeZone(zone));
      if (!result.ok) setError(result.error);
    });
  };

  // A saved zone the list doesn't know (an old alias) still shows as selected.
  const choices = options.includes(timeZone) ? options : [timeZone, ...options];
  const suggest = device && device !== timeZone && isValidTimeZone(device);

  return (
    <div className="flex flex-col gap-2.5 py-3">
      <label htmlFor="time-zone" className="text-[15px]">
        Time zone
      </label>
      <select
        id="time-zone"
        value={timeZone}
        onChange={(event) => save(event.target.value)}
        className={inputClass}
      >
        {choices.map((zone) => (
          <option key={zone} value={zone}>
            {zone.replaceAll("_", " ")}
          </option>
        ))}
      </select>
      {/* Fixed slot: the suggestion appears after hydration without moving the page. */}
      <div className="min-h-11">
        {suggest ? (
          <button
            type="button"
            onClick={() => save(device)}
            className="h-11 rounded-full border border-track px-3.5 text-[13px] font-semibold text-foreground-soft"
          >
            Use this device&apos;s zone ({device.replaceAll("_", " ")})
          </button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Decides when your day starts for habits, food and the plan.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
