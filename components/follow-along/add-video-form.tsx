"use client";

import { Plus } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";

import { addUserVideo } from "@/app/(app)/train/follow-along/actions";
import {
  KIND_LABELS,
  LEVEL_LABELS,
  TAG_LABELS,
  VIDEO_KINDS,
  VIDEO_LEVELS,
  VIDEO_TAGS,
  type VideoKind,
  type VideoLevel,
  type VideoTag,
} from "@/lib/follow-along/types";
import { callAction } from "@/lib/workouts/call-action";

const field =
  "h-11 rounded-xl border border-track bg-background px-2.5 text-base font-normal text-foreground focus:border-primary focus:outline-none";
const label = "flex flex-col gap-1 text-xs font-semibold text-muted-foreground";

/** Adds a YouTube video by link; the server checks with YouTube that it can be embedded. */
export function AddVideoForm() {
  const details = useRef<HTMLDetailsElement>(null);
  const errorId = useId();
  const [url, setUrl] = useState("");
  const [kind, setKind] = useState<VideoKind>("yoga");
  const [level, setLevel] = useState<VideoLevel>("beginner");
  const [minutes, setMinutes] = useState("");
  const [tags, setTags] = useState<VideoTag[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      setError(null);
      const result = await callAction(() =>
        addUserVideo({
          url,
          kind,
          level,
          minutes: minutes.trim() === "" ? Number.NaN : Number(minutes),
          tags,
        }),
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setUrl("");
      setMinutes("");
      setTags([]);
      if (details.current) details.current.open = false;
    });
  }

  return (
    <details ref={details} className="group rounded-[18px] bg-surface">
      <summary className="flex min-h-13 cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold">
        <Plus size={18} aria-hidden="true" />
        Add your own video
      </summary>
      <form
        onSubmit={submit}
        aria-describedby={errorId}
        className="flex flex-col gap-3 px-4 pb-4"
      >
        <label className={label}>
          YouTube link
          <input
            type="url"
            inputMode="url"
            required
            maxLength={500}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://youtu.be/…"
            className={field}
          />
        </label>
        <div className="grid grid-cols-3 gap-2">
          <label className={label}>
            Type
            <select
              value={kind}
              onChange={(e) =>
                setKind(VIDEO_KINDS.find((k) => k === e.target.value) ?? kind)
              }
              className={field}
            >
              {VIDEO_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Level
            <select
              value={level}
              onChange={(e) =>
                setLevel(
                  VIDEO_LEVELS.find((l) => l === e.target.value) ?? level,
                )
              }
              className={field}
            >
              {VIDEO_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {LEVEL_LABELS[l]}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Minutes
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={300}
              required
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              className={field}
            />
          </label>
        </div>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-xs font-semibold text-muted-foreground">
            Focus (optional)
          </legend>
          <div className="flex flex-wrap gap-1.5">
            {VIDEO_TAGS.map((tag) => (
              <label
                key={tag}
                className="flex h-11 items-center gap-2 rounded-full border border-track px-3.5 text-sm font-semibold has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-primary"
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={tags.includes(tag)}
                  onChange={(e) =>
                    setTags((all) =>
                      e.target.checked
                        ? [...all, tag]
                        : all.filter((t) => t !== tag),
                    )
                  }
                />
                {TAG_LABELS[tag]}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-xs text-muted-foreground">
          The length corrects itself the first time the video plays. Only videos
          their owner lets other apps play can be added.
        </p>
        <p
          id={errorId}
          role="status"
          aria-live="polite"
          className="text-sm text-destructive empty:hidden"
        >
          {error ?? ""}
        </p>
        <button
          type="submit"
          disabled={pending}
          className="h-13 rounded-button bg-primary text-base font-bold text-primary-foreground disabled:opacity-60"
        >
          {pending ? "Checking with YouTube…" : "Add video"}
        </button>
      </form>
    </details>
  );
}
