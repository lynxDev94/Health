// Generates a NEW migration with the exercises that changed since the last run.
//
//   npm run exercises:generate -- [--src <dir>] [--name <snake_case>]
//   npm run exercises:generate -- --baseline   (rebuild applied.json; see below)
//
// Applied migrations are never edited. scripts/exercises/applied.json lists the data
// migrations and a hash per row of what they wrote; the generator compares against it,
// writes only new or changed rows as an upsert into supabase/migrations/<version>_<name>.sql
// (refusing to overwrite a file), then updates applied.json. Commit both together. It
// stops if a listed migration file is gone (deleted after generating), so rows can't
// be silently skipped. Exercises gone from the sources are reported, never deleted.
//
// Sources are pinned by commit and checked by SHA-256. They are downloaded to a temp
// folder outside the repo (or read from --src). Only data and English instruction
// text (MIT / public domain) end up in the migration; no media files are touched.
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { movementPattern } from "../../lib/exercises/movement-pattern.ts";

const DATASET = {
  url: "https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/7455efae41b330c265e7cd4b78dfa848e7ce5ebd/data/exercises.json",
  file: "exercises-dataset.json",
  sha256: "656634224b8977b99a6d765470ee123260d4979715eaa4e7c0b7c8bb0d79f93d",
};
const FEDB_COMMIT = "1932bd844ae839ec2d9bcdc95be43f49636ee0d4";
const FEDB = {
  url: `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${FEDB_COMMIT}/dist/exercises.json`,
  file: "free-exercise-db.json",
  sha256: "213242e1b38e1f4519e1b65824c8af1a188e19693477fdfced65e063c4fb1069",
};
const FEDB_IMAGE_BASE = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${FEDB_COMMIT}/exercises/`;
const MIGRATIONS = "supabase/migrations";
// The first data migration (applied). Never rewritten; only used by --baseline.
const BASELINE = `${MIGRATIONS}/20261209000002_exercises_data.sql`;
// Row hashes of what the committed data migrations put in the table, and their versions.
const MANIFEST = "scripts/exercises/applied.json";

const srcArg = process.argv.indexOf("--src");
const srcDir =
  srcArg > -1
    ? process.argv[srcArg + 1]
    : join(tmpdir(), "health-exercise-src");
mkdirSync(srcDir, { recursive: true });

async function load(source) {
  const path = join(srcDir, source.file);
  if (!existsSync(path)) {
    console.log(`Downloading ${source.url}`);
    const response = await fetch(source.url);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  }
  const bytes = readFileSync(path);
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (hash !== source.sha256) {
    throw new Error(`${source.file}: checksum mismatch (${hash})`);
  }
  return JSON.parse(bytes.toString("utf8"));
}

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const overrides = read("scripts/exercises/overrides.json").patterns;
const additionIds = read("scripts/exercises/additions.json").ids;

const dataset = await load(DATASET);
const fedb = await load(FEDB);
const fedbById = new Map(fedb.map((e) => [e.id, e]));

const normalize = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const fedbByName = new Map(fedb.map((e) => [normalize(e.name), e]));

const FEDB_EQUIPMENT = {
  "body only": "body weight",
  kettlebells: "kettlebell",
  bands: "band",
  "e-z curl bar": "ez barbell",
  machine: "leverage machine",
  "exercise ball": "stability ball",
  "foam roll": "roller",
};
const FEDB_BODY_PART = {
  shoulders: "shoulders",
  chest: "chest",
  triceps: "upper arms",
  biceps: "upper arms",
  quadriceps: "upper legs",
  hamstrings: "upper legs",
  glutes: "upper legs",
  abdominals: "waist",
  lats: "back",
  "middle back": "back",
  "lower back": "back",
  traps: "back",
  calves: "lower legs",
  forearms: "lower arms",
};

// free-exercise-db muscle names → the dataset's target names, so swaps match on target.
const FEDB_TARGET = {
  shoulders: "delts",
  chest: "pectorals",
  quadriceps: "quads",
  hamstrings: "hamstrings",
  glutes: "glutes",
  abdominals: "abs",
  lats: "lats",
  "middle back": "upper back",
  "lower back": "spine",
  traps: "traps",
  triceps: "triceps",
  biceps: "biceps",
  calves: "calves",
  forearms: "forearms",
};

const slugify = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const unique = (values) => [...new Set(values.filter(Boolean))];

const rows = [];
let fallbackMatches = 0;

for (const e of dataset) {
  const target = e.target;
  const fallback = fedbByName.get(normalize(e.name));
  if (fallback) fallbackMatches += 1;
  rows.push({
    id: e.id,
    source: "exercises_dataset",
    name: e.name,
    body_part: e.body_part,
    target,
    primary_muscles: [target],
    secondary_muscles: unique([e.muscle_group, ...e.secondary_muscles]).filter(
      (m) => m !== target,
    ),
    equipment: e.equipment,
    movement_pattern:
      overrides[e.id] ??
      movementPattern({
        name: e.name,
        bodyPart: e.body_part,
        target,
        equipment: e.equipment,
      }),
    level: null,
    instructions: e.instruction_steps.en,
    media_path: `gifs/${e.id}.gif`,
    thumb_path: `thumbs/${e.id}.jpg`,
    fallback_image_url: fallback?.images[0]
      ? FEDB_IMAGE_BASE + fallback.images[0]
      : null,
    media_source: "gym_visual",
  });
}

for (const fedbId of additionIds) {
  const e = fedbById.get(fedbId);
  if (!e) throw new Error(`free-exercise-db id not found: ${fedbId}`);
  const id = `fedb:${e.id}`;
  const bodyPart = FEDB_BODY_PART[e.primaryMuscles[0]] ?? null;
  const equipment = FEDB_EQUIPMENT[e.equipment] ?? e.equipment;
  const primary = e.primaryMuscles[0];
  const target = primary ? (FEDB_TARGET[primary] ?? primary) : null;
  rows.push({
    id,
    source: "free_exercise_db",
    name: e.name.toLowerCase(),
    body_part: bodyPart,
    target,
    primary_muscles: target ? [target] : [],
    secondary_muscles: e.secondaryMuscles,
    equipment,
    movement_pattern:
      overrides[id] ??
      movementPattern({
        name: e.name,
        bodyPart: bodyPart ?? "",
        target: target ?? "",
        equipment: equipment ?? "",
      }),
    level: e.level,
    instructions: e.instructions,
    media_path: null,
    thumb_path: null,
    fallback_image_url: e.images[0] ? FEDB_IMAGE_BASE + e.images[0] : null,
    media_source: "free_exercise_db",
  });
}

// Unique slugs: a repeated name gets its id appended.
const slugCount = new Map();
for (const row of rows) {
  const base = slugify(row.name);
  slugCount.set(base, (slugCount.get(base) ?? 0) + 1);
}
for (const row of rows) {
  const base = slugify(row.name);
  row.slug = slugCount.get(base) > 1 ? `${base}-${slugify(row.id)}` : base;
}

const unknownOverrides = Object.keys(overrides).filter(
  (id) => !rows.some((r) => r.id === id),
);
if (unknownOverrides.length) {
  throw new Error(`Overrides for unknown ids: ${unknownOverrides.join(", ")}`);
}

const sqlText = (v) =>
  v === null || v === undefined
    ? "null"
    : `'${String(v).replaceAll("'", "''")}'`;
const sqlArray = (values) =>
  values.length
    ? `array[${values.map(sqlText).join(", ")}]::text[]`
    : "'{}'::text[]";

const COLUMNS = [
  "id",
  "source",
  "name",
  "slug",
  "body_part",
  "target",
  "primary_muscles",
  "secondary_muscles",
  "equipment",
  "movement_pattern",
  "level",
  "instructions",
  "media_path",
  "thumb_path",
  "fallback_image_url",
  "media_source",
];
const ARRAY_COLUMNS = new Set([
  "primary_muscles",
  "secondary_muscles",
  "instructions",
]);

const values = new Map(
  rows
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((row) => [
      row.id,
      `(${COLUMNS.map((c) => (ARRAY_COLUMNS.has(c) ? sqlArray(row[c]) : sqlText(row[c]))).join(", ")})`,
    ]),
);
const rowHash = (tuple) =>
  createHash("sha256").update(tuple).digest("hex").slice(0, 16);
const current = Object.fromEntries(
  [...values].map(([id, tuple]) => [id, rowHash(tuple)]),
);

const header = (
  count,
) => `-- GENERATED by scripts/exercises/generate.mjs. Do not edit by hand; edit the generator,
-- scripts/exercises/overrides.json or additions.json and generate a new migration.
-- Sources (data and English instruction text only, no media):
--   hasaneyldrm/exercises-dataset @ 7455efae (MIT, data/exercises.json)
--   yuhonas/free-exercise-db @ ${FEDB_COMMIT.slice(0, 8)} (public domain)
-- ${count} exercises.
`;

// { migrations: versions the rows came from, rows: id → hash }. Rows removed from the
// sources stay listed: they are still in the database.
const writeManifest = (migrations, manifestRows) =>
  writeFileSync(
    MANIFEST,
    `${JSON.stringify({ migrations, rows: manifestRows }, null, 2)}\n`,
  );
const versionOf = (file) => /(\d{14})_[a-z0-9_]+\.sql$/.exec(file)?.[1];

if (process.argv.includes("--baseline")) {
  // Rebuilds the manifest, but only if the generator still reproduces the first
  // (already applied) data migration byte for byte.
  const expected = `${header(values.size).replace(
    "and generate a new migration.",
    "and regenerate.",
  )}\ninsert into public.exercises (${COLUMNS.join(", ")}) values\n${[...values.values()].join(",\n")};\n`;
  if (readFileSync(BASELINE, "utf8") !== expected) {
    throw new Error(
      `Output no longer matches ${BASELINE}; no baseline written.`,
    );
  }
  writeManifest([versionOf(BASELINE)], current);
  console.log(`Wrote ${MANIFEST} from ${BASELINE}: ${values.size} exercises`);
  process.exit(0);
}

const manifest = read(MANIFEST);
// A migration deleted or reverted after generating must not hide its rows.
const versions = new Set(readdirSync(MIGRATIONS).map(versionOf));
const missing = manifest.migrations.filter((v) => !versions.has(v));
if (missing.length) {
  throw new Error(
    `${MANIFEST} lists migrations that no longer exist (${missing.join(", ")}). ` +
      `Restore them, or revert ${MANIFEST} to match supabase/migrations.`,
  );
}
const applied = manifest.rows;
const changed = [...values.keys()].filter((id) => applied[id] !== current[id]);
const removed = Object.keys(applied).filter((id) => !(id in current));
if (removed.length) {
  // Logged sessions may reference them: deleting is a manual, reviewed migration.
  console.warn(
    `Not deleting ${removed.length} exercise(s) gone from the sources: ${removed.join(", ")}`,
  );
}
if (changed.length === 0) {
  console.log("No exercise changes; no migration written.");
  process.exit(0);
}

const nameArg = process.argv.indexOf("--name");
const name = nameArg > -1 ? process.argv[nameArg + 1] : "exercises_data_update";
if (!/^[a-z0-9_]{1,60}$/.test(name ?? "")) {
  throw new Error("--name must be lowercase letters, digits and underscores.");
}
const version = nextVersion();
const output = join(MIGRATIONS, `${version}_${name}.sql`);
const updates = COLUMNS.filter((c) => c !== "id")
  .map((c) => `  ${c} = excluded.${c}`)
  .join(",\n");
// "wx" fails if the file exists: an applied migration is never overwritten.
writeFileSync(
  output,
  `${header(changed.length)}\ninsert into public.exercises (${COLUMNS.join(", ")}) values\n${changed.map((id) => values.get(id)).join(",\n")}\non conflict (id) do update set\n${updates};\n`,
  { flag: "wx" },
);
writeManifest([...manifest.migrations, version], { ...applied, ...current });

const patternCounts = {};
for (const row of rows) {
  const key = row.movement_pattern ?? "none";
  patternCounts[key] = (patternCounts[key] ?? 0) + 1;
}
console.log(`Wrote ${output}: ${changed.length} new or changed exercises`);
console.log(
  `Fallback images matched by name: ${fallbackMatches}/${dataset.length}`,
);
console.log("Movement patterns:", patternCounts);

/** A version later than both now and every existing migration. */
function nextVersion() {
  const versions = readdirSync(MIGRATIONS)
    .map((f) => /^(\d{14})_/.exec(f)?.[1])
    .filter(Boolean)
    .sort();
  const toDate = (v) =>
    Date.UTC(
      +v.slice(0, 4),
      +v.slice(4, 6) - 1,
      +v.slice(6, 8),
      +v.slice(8, 10),
      +v.slice(10, 12),
      +v.slice(12, 14),
    );
  const latest = versions.at(-1);
  const ms = Math.max(Date.now(), latest ? toDate(latest) + 1000 : 0);
  return new Date(ms).toISOString().replace(/\D/g, "").slice(0, 14);
}
