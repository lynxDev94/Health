export const ACCENTS = [
  "ember",
  "volt",
  "gold",
  "ice",
  "pink",
  "purple",
] as const;
export type Accent = (typeof ACCENTS)[number];

export const ACCENT_NAMES: Record<Accent, string> = {
  ember: "Ember",
  volt: "Volt",
  gold: "Gold",
  ice: "Ice",
  pink: "Pink",
  purple: "Purple",
};

export const COLOR_MODES = ["dark", "light", "system"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];
