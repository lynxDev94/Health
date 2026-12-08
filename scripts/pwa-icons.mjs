// Renders the PWA icons from the brand tile (dumbbell on the default accent).
// Run once after a brand change: node scripts/pwa-icons.mjs
import sharp from "sharp";

// Static raster assets can't read CSS variables: these mirror the default tokens
// (--accent #FF7A2E, --accent-foreground #111214) from docs/design/README.md.
const ACCENT = "#FF7A2E";
const INK = "#111214";

/** `glyph`: share of the canvas the dumbbell spans (smaller for maskable safe zone). */
function svg(size, { glyph, radius }) {
  const g = size * glyph;
  const offset = (size - g) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${size * radius}" fill="${ACCENT}"/>
  <g transform="translate(${offset} ${offset}) scale(${g / 24})" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
    <path d="M2 12h3M19 12h3M5 8v8M19 8v8M8 10v4h8v-4z"/>
  </g>
</svg>`;
}

const icons = [
  { file: "public/icons/icon-192.png", size: 192, glyph: 0.6, radius: 0.22 },
  { file: "public/icons/icon-512.png", size: 512, glyph: 0.6, radius: 0.22 },
  // Maskable: full bleed, glyph inside the 80% safe zone.
  {
    file: "public/icons/icon-maskable-512.png",
    size: 512,
    glyph: 0.5,
    radius: 0,
  },
  // iOS rounds the corners itself.
  { file: "app/apple-icon.png", size: 180, glyph: 0.6, radius: 0 },
];

for (const { file, size, ...shape } of icons) {
  await sharp(Buffer.from(svg(size, shape)))
    .png()
    .toFile(file);
  console.log("wrote", file);
}
