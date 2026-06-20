import { readdir, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const SRC_DIR = resolve(import.meta.dir, "src");
const DIST_DIR = resolve(import.meta.dir, "dist");
const REGISTRY_PATH = resolve(import.meta.dir, "index.json");
const REGISTRY_MIN_PATH = resolve(import.meta.dir, "index.min.json");

const isWatch = process.argv.includes("--watch");

// Ensure dist/ exists
if (!existsSync(DIST_DIR)) {
  await mkdir(DIST_DIR, { recursive: true });
}

interface ExtensionRegistryEntry {
  id: string;
  name: string;
  version: string;
  langs: string[];
  baseUrl: string;
  iconUrl: string;
  scriptUrl: string;
  updatedAt: string;
}

interface Registry {
  extensions: ExtensionRegistryEntry[];
}

/**
 * Reads the existing index.json registry (or starts fresh).
 */
async function loadRegistry(): Promise<Registry> {
  if (existsSync(REGISTRY_PATH)) {
    const raw = await Bun.file(REGISTRY_PATH).text();
    return JSON.parse(raw);
  }
  return { extensions: [] };
}

/**
 * Bundles a single extension and updates the registry entry.
 */
async function buildExtension(name: string, registry: Registry) {
  const entryPoint = join(SRC_DIR, name, "index.ts");
  const outFile = join(DIST_DIR, `${name}.js`);

  if (!existsSync(entryPoint)) {
    console.warn(`[WARN] No index.ts found for extension: ${name}`);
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
  let meta: any = { version: "1.0.0", langs: ["en"], baseUrl: "", iconUrl: "" };
  const manifestPath = join(SRC_DIR, name, "manifest.json");
  if (existsSync(manifestPath)) {
    const rawManifest = await Bun.file(manifestPath).text();
    const manifestJson = JSON.parse(rawManifest);
    meta = { ...meta, ...manifestJson };
    if (manifestJson.lang && !manifestJson.langs) {
      meta.langs = [manifestJson.lang];
    }
  }

  // Update registry entry
  const existingIdx = registry.extensions.findIndex((e) => e.id === name);
  const entry: ExtensionRegistryEntry = {
    id: name,
    name: meta.name ?? name,
    version: meta.version,
    langs: meta.langs,
    baseUrl: meta.baseUrl,
    iconUrl: meta.iconUrl ?? "",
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

  // Write updated registry (pretty and minified)
  await Bun.write(REGISTRY_PATH, JSON.stringify(registry, null, 2));
  await Bun.write(REGISTRY_MIN_PATH, JSON.stringify(registry));
  console.log(`\n✅ Registry updated → index.min.json (${registry.extensions.length} extension(s))\n`);
}

// Run
await build();

if (isWatch) {
  console.log("👀 Watching for changes...");
  const watcher = Bun.watch(SRC_DIR, { recursive: true });
  for await (const event of watcher) {
    if (event.filename?.endsWith(".ts") || event.filename?.endsWith(".json")) {
      console.log(`\n[CHANGE] ${event.filename} — rebuilding...`);
      await build();
    }
  }
}
