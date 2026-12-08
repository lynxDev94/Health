// Uploads the exercises-dataset media (Gym visual GIFs and thumbnails) to the PRIVATE
// exercise-media bucket. Run locally, never in CI or the app:
//
//   npm run exercises:import-media
//
// - Downloads the pinned repo tarball (~130 MB) to a temp folder OUTSIDE the repo,
//   uploads gifs/<id>.gif and thumbs/<id>.jpg keyed by the dataset's own exercise id,
//   skips objects that already exist, writes a review list, then deletes the temp copy.
// - Needs SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) and SUPABASE_URL /
//   NEXT_PUBLIC_SUPABASE_URL in .env.local. The key is never printed.
// - Licensing: see docs/decisions.md "Exercise media". Media never goes into the repo.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";

import { createClient } from "@supabase/supabase-js";

const COMMIT = "7455efae41b330c265e7cd4b78dfa848e7ce5ebd";
const TARBALL = `https://codeload.github.com/hasaneyldrm/exercises-dataset/tar.gz/${COMMIT}`;
const DATA_SHA256 =
  "656634224b8977b99a6d765470ee123260d4979715eaa4e7c0b7c8bb0d79f93d";
const BUCKET = "exercise-media";
const CONCURRENCY = 8;

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error(
    "Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local (vercel env pull).",
  );
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false } });

const workDir = mkdtempSync(join(tmpdir(), "health-exercise-media-"));
const review = { missing: [], failed: [], uploaded: 0, skipped: 0 };

try {
  const archive = join(workDir, "dataset.tar.gz");
  console.log("Downloading the pinned dataset tarball…");
  const response = await fetch(TARBALL);
  if (!response.ok) throw new Error(`Download failed: ${response.status}`);
  writeFileSync(archive, Buffer.from(await response.arrayBuffer()));
  execFileSync("tar", ["-xzf", "dataset.tar.gz"], {
    cwd: workDir,
    stdio: "ignore",
  });
  rmSync(archive);

  const root = join(workDir, `exercises-dataset-${COMMIT}`);
  const dataBytes = readFileSync(join(root, "data", "exercises.json"));
  const dataHash = createHash("sha256").update(dataBytes).digest("hex");
  if (dataHash !== DATA_SHA256)
    throw new Error(`exercises.json checksum mismatch (${dataHash})`);
  const exercises = JSON.parse(dataBytes.toString("utf8"));

  const existing = new Set([
    ...(await listAll("gifs")),
    ...(await listAll("thumbs")),
  ]);
  const jobs = [];
  for (const e of exercises) {
    // The data is checksum-pinned, but paths from a file are never trusted: safe ids only.
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(String(e.id))) {
      review.failed.push({
        id: String(e.id),
        name: e.name,
        error: "unsafe id",
      });
      continue;
    }
    jobs.push({
      id: e.id,
      name: e.name,
      src: e.gif_url,
      dest: `gifs/${e.id}.gif`,
      type: "image/gif",
    });
    jobs.push({
      id: e.id,
      name: e.name,
      src: e.image,
      dest: `thumbs/${e.id}.jpg`,
      type: "image/jpeg",
    });
  }

  let done = 0;
  await runPool(jobs, CONCURRENCY, async (job) => {
    done += 1;
    if (done % 200 === 0) console.log(`  ${done}/${jobs.length}`);
    if (existing.has(job.dest)) {
      review.skipped += 1;
      return;
    }
    const file = job.src ? resolve(root, job.src) : null;
    if (file && !file.startsWith(resolve(root) + sep)) {
      review.failed.push({
        id: job.id,
        name: job.name,
        dest: job.dest,
        error: "path outside the dataset",
      });
      return;
    }
    if (!file || !existsSync(file)) {
      review.missing.push({ id: job.id, name: job.name, dest: job.dest });
      return;
    }
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(job.dest, readFileSync(file), {
        contentType: job.type,
        // Files never change under the same path: let browsers keep them.
        cacheControl: "31536000",
        upsert: false,
      });
    if (error)
      review.failed.push({
        id: job.id,
        name: job.name,
        dest: job.dest,
        error: error.message,
      });
    else review.uploaded += 1;
  });
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

const reviewPath = join(tmpdir(), "health-exercise-media-review.json");
writeFileSync(reviewPath, JSON.stringify(review, null, 2));
console.log(
  `Uploaded ${review.uploaded}, skipped ${review.skipped} existing, ` +
    `${review.missing.length} missing, ${review.failed.length} failed.`,
);
console.log(`Review list: ${reviewPath}`);
console.log("Temp copy deleted.");
if (review.failed.length > 0) process.exitCode = 1;

async function listAll(prefix) {
  const names = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .list(prefix, { limit: 1000, offset });
    if (error) throw new Error(`Listing ${prefix} failed: ${error.message}`);
    names.push(...data.map((o) => `${prefix}/${o.name}`));
    if (data.length < 1000) return names;
  }
}

async function runPool(items, size, worker) {
  let next = 0;
  const lanes = Array.from({ length: size }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await worker(item);
    }
  });
  await Promise.all(lanes);
}
