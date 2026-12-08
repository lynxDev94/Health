import type { MetadataRoute } from "next";

import { META_BACKGROUND } from "@/lib/theme/meta-colors";

// Dark is the default color mode.
const BACKGROUND = META_BACKGROUND.dark;

/** "Add to Home Screen" opens full screen. No service worker: online only (decisions.md). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Health",
    short_name: "Health",
    description: "Workouts, food, habits and a coach that knows all of it.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: BACKGROUND,
    theme_color: BACKGROUND,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
