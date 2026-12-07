export const ACCENTS = ["ember", "volt", "gold", "ice"] as const;
export type Accent = (typeof ACCENTS)[number];

export const COLOR_MODES = ["dark", "light", "system"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];
