// Copies the barcode reader's WebAssembly file into public/, so the barcode screen loads it
// from our own origin instead of the polyfill's default CDN. Runs before dev and build.
// The file name carries the zxing-wasm version, so a new version is never served stale.
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
// <pkg>/dist/reader/zxing_reader.wasm; the package.json sits two folders up.
const source = require.resolve("zxing-wasm/reader/zxing_reader.wasm");
const pkgPath = path.resolve(path.dirname(source), "../../package.json");
const { version } = JSON.parse(readFileSync(pkgPath, "utf8"));
const targetDir = path.join(process.cwd(), "public/zxing");

mkdirSync(targetDir, { recursive: true });
for (const file of readdirSync(targetDir)) rmSync(path.join(targetDir, file));
copyFileSync(source, path.join(targetDir, `zxing_reader-${version}.wasm`));
console.log(`zxing_reader-${version}.wasm copied to public/zxing`);
