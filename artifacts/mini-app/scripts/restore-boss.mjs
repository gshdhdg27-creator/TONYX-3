import { readFileSync, writeFileSync, existsSync } from "fs";
import { gunzipSync } from "zlib";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const dir = dirname(fileURLToPath(import.meta.url));
const names = [
  "BossBattleScene.gz.b64.0",
  "BossBattleScene.gz.b64.1",
  "BossBattleScene.gz.b64.2",
  "BossBattleScene.gz.b64.3",
];
const out = join(dir, "../src/components/boss/BossBattleScene.tsx");

if (!names.every((n) => existsSync(join(dir, n)))) {
  console.error("restore-boss: missing parts", names.filter((n) => !existsSync(join(dir, n))));
  process.exit(1);
}

try {
  const b64 = names.map((n) => readFileSync(join(dir, n), "utf8").trim()).join("");
  let content = gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
  if (!content.includes("export default function BossBattleScene")) {
    throw new Error("restored content missing export");
  }
  // Boss at z=-3.2, heroes at z=+1.6. Side cam shows boss facing camera with Math.PI.
  // -Math.PI/2 turns muzzle toward heroes (+Z).
  content = content.replace(/model\.rotation\.y\s*=\s*[^;]+;/g, "model.rotation.y = -Math.PI / 2;");
  if (!content.includes("model.rotation.y = -Math.PI / 2;")) {
    throw new Error("failed to set boss rotation to -Math.PI/2");
  }
  writeFileSync(out, content);
  console.log("restore-boss: wrote", content.length, "bytes ->", out, "BOSS_YAW=-90deg (-Math.PI/2)");
} catch (e) {
  console.error("restore-boss FAILED", e);
  process.exit(1);
}
