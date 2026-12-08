// No imports: used by client components, server code and the rules.

export const VIDEO_KINDS = ["yoga", "stretching", "mobility"] as const;
export type VideoKind = (typeof VIDEO_KINDS)[number];

export const VIDEO_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type VideoLevel = (typeof VIDEO_LEVELS)[number];

export const VIDEO_TAGS = [
  "hips",
  "back",
  "morning",
  "full_body",
  "for_lifters",
] as const;
export type VideoTag = (typeof VIDEO_TAGS)[number];

export const KIND_LABELS: Record<VideoKind, string> = {
  yoga: "Yoga",
  stretching: "Stretching",
  mobility: "Mobility",
};

export const LEVEL_LABELS: Record<VideoLevel, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

export const TAG_LABELS: Record<VideoTag, string> = {
  hips: "Hips",
  back: "Back",
  morning: "Morning",
  full_body: "Full body",
  for_lifters: "For lifters",
};

/** A YouTube video id: 11 characters of [A-Za-z0-9_-]. */
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export type Video = {
  /** YouTube video id */
  id: string;
  title: string;
  channel: string | null;
  /** exact length when known (curated), else minutes × 60 */
  seconds: number;
  kind: VideoKind;
  level: VideoLevel;
  tags: readonly VideoTag[];
  /** added by the user (removable), not from the curated library */
  own: boolean;
};
