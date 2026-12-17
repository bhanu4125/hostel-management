/* global process, console */
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

/**
 * Bundle budget gate (run after `next build`): every route's JavaScript
 * (raw chunk bytes from the app build manifest) must stay under budget.
 * Budgets were set in PR #100 from measured sizes (max route 465.9 kB,
 * `/` baseline 349.6 kB raw) with a little headroom — tighten as the
 * bundle shrinks, never loosen to make a red build pass.
 */
const MAX_ROUTE_KB = 500;
const MAX_BASELINE_KB = 380; // route "/" — shared framework floor

const nextDir = join(process.cwd(), ".next");
const manifest = JSON.parse(await readFile(join(nextDir, "app-build-manifest.json"), "utf8"));

const sizeCache = new Map();
async function sizeOf(rel) {
  if (!sizeCache.has(rel)) {
    try {
      sizeCache.set(rel, (await stat(join(nextDir, rel))).size);
    } catch {
      sizeCache.set(rel, 0);
    }
  }
  return sizeCache.get(rel);
}

const violations = [];
const rows = [];
for (const [route, files] of Object.entries(manifest.pages ?? {})) {
  const routeName = route.replace(/\/page$/, "") || "/";
  if (!routeName.startsWith("/")) continue;
  let total = 0;
  for (const file of files.filter((x) => x.endsWith(".js"))) total += await sizeOf(file);
  const kib = Math.round((total / 1024) * 10) / 10;
  rows.push({ route: routeName, kib });
  const budget = routeName === "/" ? MAX_BASELINE_KB : MAX_ROUTE_KB;
  if (kib > budget) violations.push(`${routeName}: ${kib} kB exceeds budget ${budget} kB`);
}

rows.sort((a, b) => b.kib - a.kib);
console.log("Route JS sizes (raw, from .next/app-build-manifest.json):");
for (const row of rows.slice(0, 8)) console.log(`  ${row.kib} kB  ${row.route}`);
console.log(`  ... ${rows.length} routes total`);

if (violations.length > 0) {
  console.error(`Bundle budget exceeded:\n${violations.join("\n")}`);
  process.exit(1);
}
console.log(`Bundle budget OK (max route ≤ ${MAX_ROUTE_KB} kB, baseline ≤ ${MAX_BASELINE_KB} kB).`);
