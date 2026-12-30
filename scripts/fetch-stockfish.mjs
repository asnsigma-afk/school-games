// Downloads the Stockfish 19 WASM files (lite, single-thread) into public/stockfish.
// Runs before `npm run dev` and `npm run build`. Skips files that already exist.
import { mkdir, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "https://unpkg.com/stockfish@19.0.2/";
const FILES = [
  ["bin/stockfish-19-lite-single.js", "stockfish-19-lite-single.js"],
  ["bin/stockfish-19-lite-single.wasm", "stockfish-19-lite-single.wasm"],
  ["Copying.txt", "Copying.txt"],
];

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public", "stockfish");

async function exists(path) {
  try {
    const s = await stat(path);
    return s.size > 0;
  } catch {
    return false;
  }
}

async function main() {
  await mkdir(outDir, { recursive: true });
  for (const [remote, local] of FILES) {
    const target = join(outDir, local);
    if (await exists(target)) continue;
    const res = await fetch(BASE + remote);
    if (!res.ok) throw new Error(`Could not download ${remote}: ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    await writeFile(target, buf);
    console.log(`Downloaded ${local} (${buf.length} bytes)`);
  }
}

main().catch((err) => {
  console.error("[fetch-stockfish]", err instanceof Error ? err.message : err);
  process.exit(1);
});
