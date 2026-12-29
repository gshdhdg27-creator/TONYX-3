import { readFileSync, writeFileSync, existsSync } from "fs";
import { gunzipSync } from "zlib";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
const dir = dirname(fileURLToPath(import.meta.url));
const names = ["BossBattleScene.gz.b64.0","BossBattleScene.gz.b64.1","BossBattleScene.gz.b64.2","BossBattleScene.gz.b64.3"];
if (!names.every(n => existsSync(join(dir, n)))) { console.log("restore-boss: skip"); process.exit(0); }
const b64 = names.map(n => readFileSync(join(dir, n), "utf8")).join("");
const content = gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
writeFileSync(join(dir, "../src/components/boss/BossBattleScene.tsx"), content);
console.log("restore-boss: wrote", content.length);
