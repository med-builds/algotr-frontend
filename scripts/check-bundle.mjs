// Measure JavaScript static import closures, not just route entry chunk sizes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const dist = process.argv[2] ?? "dist";
const manifest = JSON.parse(readFileSync(join(dist, ".vite/manifest.json"), "utf8"));
const entries = Object.keys(manifest).filter((key) => manifest[key].isEntry);
assert.ok(entries.length, "Missing application entry in Vite manifest");

function keysFor(suffix) {
  const found = Object.keys(manifest).filter((key) => key.endsWith(suffix));
  assert.ok(found.length, `Missing ${suffix} in Vite manifest`);
  return found;
}

function closure(keys) {
  const visited = new Set();
  const files = new Set();
  function visit(key) {
    if (visited.has(key)) return;
    visited.add(key);
    const chunk = manifest[key];
    assert.ok(chunk, `Unknown manifest key: ${key}`);
    if (chunk.file.endsWith(".js")) files.add(chunk.file);
    for (const dependency of chunk.imports ?? []) visit(dependency);
  }
  keys.forEach(visit);
  return files;
}

function measure(label, files, rawBudget, gzipBudget) {
  let raw = 0;
  let gzip = 0;
  for (const file of files) {
    const content = readFileSync(join(dist, file));
    raw += content.length;
    gzip += gzipSync(content).length;
  }
  console.log(`${label}: ${files.size} JS chunks, ${raw} bytes raw, ${gzip} bytes gzip.`);
  assert.ok(raw <= rawBudget, `${label} exceeds ${rawBudget} raw bytes`);
  assert.ok(gzip <= gzipBudget, `${label} exceeds ${gzipBudget} compressed bytes`);
}

const overview = closure([...entries, ...keysFor("/Dashboard.tsx")]);
const home = closure([...entries, ...keysFor("/standard/Home.tsx")]);
measure("Standard home", home, 750_000, 250_000);
measure("Overview", overview, 1_100_000, 350_000);

const grid = keysFor("/Grid.tsx");
for (const key of grid) {
  assert.ok(!home.has(manifest[key].file), "Grid must remain outside Standard home");
  assert.ok(!overview.has(manifest[key].file), "Grid must remain outside the initial Overview");
  measure("Lazy Grid", new Set([manifest[key].file]), 1_000_000, 290_000);
}

// Advanced workspaces may need their tables, but not the engine for collapsed charts.
const renderer = keysFor("/ChartRenderer.tsx");
const optionalCharts = [...keysFor("/registerHeatmap.ts"), ...keysFor("/registerTreemap.ts")];
const base = closure(entries);
const chartFiles = [...closure(renderer)].filter((file) => !base.has(file));
const chartSet = new Set(chartFiles);
measure("Cartesian chart (incremental)", chartSet, 620_000, 215_000);
for (const route of ["Risk", "Strategies", "Backtesting", "Settings"]) {
  const files = closure([...entries, ...keysFor(`src/views/${route}.tsx`)]);
  for (const file of chartSet) {
    assert.ok(!files.has(file), `${route} must not preload the chart engine`);
  }
  for (const key of optionalCharts) {
    assert.ok(!files.has(manifest[key].file), `${route} must not preload optional chart modules`);
  }
  measure(
    route,
    files,
    route === "Settings" ? 740_000 : 1_700_000,
    route === "Settings" ? 250_000 : 520_000,
  );
}
for (const key of optionalCharts) {
  assert.ok(
    !closure(renderer).has(manifest[key].file),
    "Optional chart registration must stay lazy",
  );
}
