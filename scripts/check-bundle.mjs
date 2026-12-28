// Measure the initial Overview JavaScript import closure, not only the entry chunk.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const dist = process.argv[2] ?? "dist";
const manifest = JSON.parse(readFileSync(join(dist, ".vite/manifest.json"), "utf8"));
const entries = Object.keys(manifest).filter((key) => manifest[key].isEntry);
assert.ok(entries.length, "Missing application entry in Vite manifest");
const overview = Object.keys(manifest).filter((key) => key.endsWith("/Dashboard.tsx"));
assert.ok(overview.length, "Missing Overview route in Vite manifest");
const visited = new Set();
const files = new Set();
function visit(key) {
  if (visited.has(key)) return;
  visited.add(key);
  const chunk = manifest[key];
  if (chunk.file.endsWith(".js")) files.add(chunk.file);
  for (const dependency of chunk.imports ?? []) visit(dependency);
}
for (const key of [...entries, ...overview]) visit(key);
let raw = 0;
let gzip = 0;
for (const file of files) {
  const content = readFileSync(join(dist, file));
  raw += content.length;
  gzip += gzipSync(content).length;
}
console.log(`Overview JS: ${files.size} chunks, ${raw} bytes raw, ${gzip} bytes gzip.`);
assert.ok(raw <= 1_100_000, "Overview exceeds 1.1 MB raw JavaScript budget");
assert.ok(gzip <= 350_000, "Overview exceeds 350 KB compressed JavaScript budget");

const grid = Object.keys(manifest).filter((key) => key.endsWith("/Grid.tsx"));
assert.ok(grid.length, "Missing lazy Grid chunk");
for (const key of grid) {
  const content = readFileSync(join(dist, manifest[key].file));
  const compressed = gzipSync(content).length;
  console.log(`Grid JS: ${content.length} bytes raw, ${compressed} bytes gzip.`);
  assert.ok(!files.has(manifest[key].file), "Grid must remain outside the initial Overview");
  assert.ok(content.length <= 1_000_000, "Grid exceeds 1 MB raw JavaScript budget");
  assert.ok(compressed <= 290_000, "Grid exceeds 290 KB compressed JavaScript budget");
}
