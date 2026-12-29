import { readFileSync, writeFileSync, existsSync } from "fs";
import { gunzipSync } from "zlib";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const dir = dirname(fileURLToPath(import.meta.url));
const names = ["gameStore.gz.b64.0", "gameStore.gz.b64.1", "gameStore.gz.b64.2"];
const out = join(dir, "../src/store/gameStore.ts");

if (!names.every((n) => existsSync(join(dir, n)))) {
  console.log("restore-gamestore: skip (parts missing)");
  process.exit(0);
}

try {
  const b64 = names.map((n) => readFileSync(join(dir, n), "utf8").trim()).join("");
  let content = gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
  if (!content.includes("export const useGameStore")) {
    throw new Error("restored content missing export");
  }
  content = content.replace(
    /selectedBossLevel:\s*1,\s*\n\s*battleBossLevel:\s*null,\s*selectedBossLevel:\s*1,/g,
    "selectedBossLevel: 1,\n  battleBossLevel: null,"
  );
  writeFileSync(out, content);
  console.log("restore-gamestore: wrote", content.length, "bytes ->", out);
} catch (e) {
  console.error("restore-gamestore FAILED", e);
  process.exit(1);
}
