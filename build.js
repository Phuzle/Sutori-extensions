/**
 * Sutori Extension Build Script
 * ==============================
 * Bundles each extension in src/<name>/index.js into a single-file
 * self-contained output at dist/<name>.js using Bun's native bundler.
 *
 * Usage:
 *   bun run build.js
 *   bun run build.js --watch
 */

import { readdir, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const SRC_DIR = resolve(import.meta.dir, "src");
const DIST_DIR = resolve(import.meta.dir, "dist");
const REGISTRY_PATH = resolve(import.meta.dir, "index.json");

const isWatch = process.argv.includes("--watch");

// Ensure dist/ exists
if (!existsSync(DIST_DIR)) {
  await mkdir(DIST_DIR, { recursive: true });
}

/**
 * Reads the existing index.json registry (or starts fresh).
 */
async function loadRegistry() {
  if (existsSync(REGISTRY_PATH)) {
    const raw = await Bun.file(REGISTRY_PATH).text();
    return JSON.parse(raw);
  }
  return { extensions: [] };
}

/**
 * Bundles a single extension and updates the registry entry.
 */
async function buildExtension(name, registry) {
  const entryPoint = join(SRC_DIR, name, "index.js");
  const outFile = join(DIST_DIR, `${name}.js`);

  if (!existsSync(entryPoint)) {
    console.warn(`[WARN] No index.js found for extension: ${name}`);
    return;
  }

  console.log(`[BUILD] Bundling extension: ${name}`);

  const result = await Bun.build({
    entrypoints: [entryPoint],
    outdir: DIST_DIR,
    naming: `${name}.js`,
    target: "browser",
    format: "iife",
    minify: false,
    sourcemap: "none",
    external: [],
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
  });

  if (!result.success) {
    console.error(`[ERROR] Failed to build ${name}:`);
    result.logs.forEach((log) => console.error(" ", log));
    return;
  }

  // Read built bundle metadata from the source manifest
  let meta = { version: "1.0.0", lang: "en", baseUrl: "" };
  const manifestPath = join(SRC_DIR, name, "manifest.json");
  if (existsSync(manifestPath)) {
    meta = { ...meta, ...JSON.parse(await Bun.file(manifestPath).text()) };
  }

  // Update registry entry
  const existingIdx = registry.extensions.findIndex((e) => e.id === name);
  const entry = {
    id: name,
    name: meta.name ?? name,
    version: meta.version,
    lang: meta.lang,
    baseUrl: meta.baseUrl,
    scriptUrl: `https://raw.githubusercontent.com/phuzle/Sutori-extensions/main/dist/${name}.js`,
    updatedAt: new Date().toISOString(),
  };

  if (existingIdx >= 0) {
    registry.extensions[existingIdx] = entry;
  } else {
    registry.extensions.push(entry);
  }

  console.log(`[DONE] Built → dist/${name}.js`);
}

/**
 * Main build runner.
 */
async function build() {
  console.log("\n🔨 Sutori Extensions Builder\n");

  const registry = await loadRegistry();
  const entries = await readdir(SRC_DIR, { withFileTypes: true });
  const extensionDirs = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith("_"))
    .map((e) => e.name);

  if (extensionDirs.length === 0) {
    console.warn("[WARN] No extension directories found in src/");
    return;
  }

  for (const name of extensionDirs) {
    await buildExtension(name, registry);
  }

  // Write updated registry
  await Bun.write(REGISTRY_PATH, JSON.stringify(registry, null, 2));
  console.log(`\n✅ Registry updated → index.json (${registry.extensions.length} extension(s))\n`);
}

// Run
await build();

if (isWatch) {
  console.log("👀 Watching for changes...");
  // Re-build on file changes (simple polling via Bun.watch)
  const watcher = Bun.watch(SRC_DIR, { recursive: true });
  for await (const event of watcher) {
    if (event.filename?.endsWith(".js") || event.filename?.endsWith(".json")) {
      console.log(`\n[CHANGE] ${event.filename} — rebuilding...`);
      await build();
    }
  }
}
