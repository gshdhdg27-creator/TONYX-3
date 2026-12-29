import { readFileSync, writeFileSync, existsSync } from "fs";
import { gunzipSync } from "zlib";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
const dir = dirname(fileURLToPath(import.meta.url));
const b64Path = join(dir, "BossBattleScene.gz.b64");
const out = join(dir, "../src/components/boss/BossBattleScene.tsx");
if (!existsSync(b64Path)) { console.log("restore-boss: skip"); process.exit(0); }
const buf = Buffer.from(readFileSync(b64Path, "utf8"), "base64");
const content = gunzipSync(buf).toString("utf8");
writeFileSync(out, content);
console.log("restore-boss: wrote", content.length, "bytes");
