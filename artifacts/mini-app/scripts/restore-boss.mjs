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
  writeFileSync(out, content);
  console.log("restore-boss: wrote", content.length, "bytes");
}

async function restoreSpin() {
  const out = join(dir, "../src/components/SpinGame.tsx");
  const urls = [
    "https://raw.githubusercontent.com/gshdhdg27-creator/TONYX-3/672ca4efad/artifacts/mini-app/src/components/SpinGame.tsx",
    "https://cdn.jsdelivr.net/gh/gshdhdg27-creator/TONYX-3@672ca4efad/artifacts/mini-app/src/components/SpinGame.tsx",
  ];
  let content = null;
  let lastErr = null;
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("HTTP " + res.status + " " + url);
      const text = await res.text();
      if (!text.includes("export default function SpinGame") || text.length < 20000) {
        throw new Error("invalid spin body from " + url);
      }
      content = text;
      console.log("restore-spin: fetched", text.length, "from", url);
      break;
    } catch (e) {
      lastErr = e;
      console.warn("restore-spin fetch fail", e);
    }
  }
  if (!content) {
    console.error("restore-spin FAILED", lastErr);
    process.exit(1);
  }
  if (!content.includes("const { lang } = useLang()")) {
    // inject if missing
    const marker = "export default function SpinGame";
    const start = content.indexOf(marker);
    const after = content.slice(start);
    const m = after.match(/\)\s*(?::\s*[^=;{]+)?\s*\{/);
    if (m && m.index != null) {
      const brace = start + m.index + m[0].length - 1;
      content =
        content.slice(0, brace + 1) +
        "\n  const { lang } = useLang();\n" +
        content.slice(brace + 1);
    }
  }
  // ensure optional onOpenHistory prop does not break TS/JSX
  writeFileSync(out, content);
  console.log("restore-spin: wrote", content.length, "bytes ->", out);
}

function fixMissingLang() {
  const games = ["CoinFlipGame", "CrashGame", "PlinkoGame", "UpgradeGame", "PickaxeGame"];
  for (const name of games) {
    const p = join(dir, "../src/components/" + name + ".tsx");
    if (!existsSync(p)) continue;
    let t = readFileSync(p, "utf8");
    if (!t.includes("tr(lang")) continue;
    if (t.includes("const { lang } = useLang()")) {
      console.log("fix-lang: already ok", name);
      continue;
    }
    const marker = "export default function " + name;
    const start = t.indexOf(marker);
    if (start < 0) continue;
    const after = t.slice(start);
    const m = after.match(/\)\s*(?::\s*[^=;{]+)?\s*\{/);
    if (!m || m.index == null) {
      console.warn("fix-lang: no body brace", name);
      continue;
    }
    const brace = start + m.index + m[0].length - 1;
    t = t.slice(0, brace + 1) + "\n  const { lang } = useLang();\n" + t.slice(brace + 1);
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
