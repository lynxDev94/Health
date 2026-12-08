import { Play } from "lucide-react";

import { cn } from "@/lib/utils";

type ExerciseThumbProps = {
  src: string | null;
  /** shown from lg up instead (e.g. the GIF); phones only download `src` */
  wideSrc?: string | null;
  className?: string;
};

/**
 * Small exercise still. Plain <img> on purpose: signed URLs to the private bucket must
 * not go through the Next image optimiser, which would cache them under a public URL.
 */
export function ExerciseThumb({ src, wideSrc, className }: ExerciseThumbProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-track text-muted-foreground",
        className,
      )}
    >
      {src ? (
        <picture className="contents">
          {wideSrc && wideSrc !== src ? (
            <source media="(min-width: 1024px)" srcSet={wideSrc} />
          ) : null}
          {/* Plain <img>: see the comment above. */}
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        </picture>
      ) : (
        <Play size={16} fill="currentColor" aria-hidden="true" />
      )}
    </span>
  );
}
