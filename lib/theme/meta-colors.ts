// Browser chrome (theme-color meta, web app manifest) can't read CSS variables: these
// repeat the --background tokens from app/globals.css. Change them together.
export const META_BACKGROUND = {
  dark: "#111214",
  light: "#f4f5f2",
} as const;
