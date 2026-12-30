import { readFileSync, writeFileSync, existsSync } from "fs";
import { gunzipSync } from "zlib";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const dir = dirname(fileURLToPath(import.meta.url));

function restoreBoss() {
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
  const b64 = names.map((n) => readFileSync(join(dir, n), "utf8").trim()).join("");
  let content = gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
  if (!content.includes("export default function BossBattleScene")) {
    throw new Error("restored content missing export");
  }
  content = content.replace(/model\.rotation\.y\s*=\s*[^;]+;/g, "model.rotation.y = -Math.PI / 2;");
  if (!content.includes("model.rotation.y = -Math.PI / 2;")) {
    throw new Error("failed to set boss rotation to -Math.PI/2");
  }
  writeFileSync(out, content);
  console.log("restore-boss: wrote", content.length, "bytes ->", out, "BOSS_YAW=-90deg (-Math.PI/2)");
}

/** Full SpinGame from last known-good commit (has useLang). */
async function restoreSpin() {
  const out = join(dir, "../src/components/SpinGame.tsx");
  const url =
    "https://raw.githubusercontent.com/gshdhdg27-creator/TONYX-3/672ca4efad/artifacts/mini-app/src/components/SpinGame.tsx";
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const content = await res.text();
    if (!content.includes("export default function SpinGame")) {
      throw new Error("spin download missing export");
    }
    if (!content.includes("const { lang } = useLang()")) {
      throw new Error("spin download missing useLang");
    }
    if (content.length < 20000) {
      throw new Error(`spin download too small: ${content.length}`);
    }
    writeFileSync(out, content);
    console.log("restore-spin: wrote", content.length, "bytes from 672ca4efad ->", out);
  } catch (e) {
    const names = [];
    for (let i = 0; i < 16; i++) {
      const n = `SpinGame.gz.b64.${i}`;
      if (!existsSync(join(dir, n))) break;
      names.push(n);
    }
    if (!names.length) {
      console.error("restore-spin FAILED", e);
      process.exit(1);
    }
    const b64 = names.map((n) => readFileSync(join(dir, n), "utf8").trim()).join("");
    const content = gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
    if (!content.includes("export default function SpinGame")) {
      throw new Error("spin parts missing export");
    }
    writeFileSync(out, content);
    console.log("restore-spin: wrote", content.length, "bytes from", names.length, "parts ->", out);
  }
}

/** Inject useLang into solo games that call tr(lang) without defining lang. */
function fixMissingLang() {
  const games = ["CoinFlipGame", "CrashGame", "PlinkoGame", "UpgradeGame", "PickaxeGame"];
  for (const name of games) {
    const p = join(dir, `../src/components/${name}.tsx`);
    if (!existsSync(p)) {
      console.warn("fix-lang: skip missing", name);
      continue;
    }
    let t = readFileSync(p, "utf8");
    if (!t.includes("tr(lang")) continue;
    if (/const\s*\{\s*lang\s*\}\s*=\s*useLang\s*\(/.test(t)) {
      console.log("fix-lang: already ok", name);
      continue;
    }
    const re = new RegExp(
      "(export default function " + name + "\\s*\\([\\s\\S]*?\\)\\s*(?::\\s*[^{]+)?\\{)",
    );
    if (!re.test(t)) {
      console.warn("fix-lang: no match", name);
      continue;
    }
    t = t.replace(re, "$1\n  const { lang } = useLang();\n");
    if (!/const\s*\{\s*lang\s*\}\s*=\s*useLang\s*\(/.test(t)) {
      console.warn("fix-lang: inject failed", name);
      continue;
    }
    writeFileSync(p, t);
    console.log("fix-lang: injected useLang into", name);
  }
}

try {
  restoreBoss();
  await restoreSpin();
  fixMissingLang();
} catch (e) {
  console.error("restore FAILED", e);
  process.exit(1);
}
