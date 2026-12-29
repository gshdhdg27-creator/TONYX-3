import { readFileSync, writeFileSync, existsSync } from "fs";
import { gunzipSync } from "zlib";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
const dir = dirname(fileURLToPath(import.meta.url));
const a = join(dir, "BossBattleScene.gz.b64.a");
const b = join(dir, "BossBattleScene.gz.b64.b");
const out = join(dir, "../src/components/boss/BossBattleScene.tsx");
if (!existsSync(a) || !existsSync(b)) { console.log("restore-boss: skip"); process.exit(0); }
const buf = Buffer.from(readFileSync(a, "utf8") + readFileSync(b, "utf8"), "base64");
const content = gunzipSync(buf).toString("utf8");
writeFileSync(out, content);
console.log("restore-boss: wrote", content.length, "bytes");
