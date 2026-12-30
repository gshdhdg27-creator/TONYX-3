import { readFileSync, writeFileSync, existsSync } from "fs";
import { gunzipSync } from "zlib";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(dir, "../../..");

function restoreBoss() {
  const out = join(dir, "../src/components/boss/BossBattleScene.tsx");
  // Prefer full source file if it already has per-hero animations (no broken gz).
  let content = null;
  if (existsSync(out)) {
    const existing = readFileSync(out, "utf8");
    if (
      existing.includes("export default function BossBattleScene") &&
      existing.includes("per-hero procedural") &&
      existing.length > 30000
    ) {
      content = existing;
      console.log("restore-boss: using full BossBattleScene.tsx", existing.length);
    }
  }
  // Plain text parts (no gzip) — preferred for reliable deploys
  if (!content) {
    const plain = [];
    for (let i = 0; i < 32; i++) {
      const n = "BossBattleScene.tsx.part." + i;
      if (!existsSync(join(dir, n))) break;
      plain.push(readFileSync(join(dir, n), "utf8"));
    }
    if (plain.length >= 3) {
      const joined = plain.join("");
      if (joined.includes("export default function BossBattleScene") && joined.length > 30000) {
        content = joined;
        console.log("restore-boss: plain parts", plain.length, joined.length);
      }
    }
  }
  if (!content) {
    const names = [
      "BossBattleScene.gz.b64.0",
      "BossBattleScene.gz.b64.1",
      "BossBattleScene.gz.b64.2",
      "BossBattleScene.gz.b64.3",
    ];
    if (!names.every((n) => existsSync(join(dir, n)))) {
      console.error("restore-boss: missing parts", names.filter((n) => !existsSync(join(dir, n))));
      process.exit(1);
    }
    const b64 = names.map((n) => readFileSync(join(dir, n), "utf8").trim()).join("");
    content = gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
    if (!content.includes("export default function BossBattleScene")) {
      throw new Error("restored content missing export");
    }
  }
  content = content.replace(/model\.rotation\.y\s*=\s*[^;]+;/g, "model.rotation.y = -Math.PI / 2;");
  content = content.replace(
    /renderer\.setPixelRatio\(Math\.min\(window\.devicePixelRatio \|\| 1,\s*1\.25\)\);/g,
    "renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));"
  );
  content = content.replace(
    /new UnrealBloomPass\(new THREE\.Vector2\(w, h\),\s*0\.08,/g,
    "new UnrealBloomPass(new THREE.Vector2(w, h), 0.0,"
  );
  content = content.replace(
    /import \{ modelCache, getCachedModel, startCriticalPreload \} from "\.\.\/\.\.\/lib\/modelPreload";\s*\nstartCriticalPreload\(\);\s*\n/g,
    'import { modelCache, getCachedModel } from "../../lib/modelPreload";\n'
  );
  writeFileSync(out, content);
  console.log("restore-boss: wrote", content.length, "bytes (perf patches applied)");
}

function tryLocalSpinParts() {
  const names = [];
  for (let i = 0; i < 32; i++) {
    const n = "SpinGame.gz.b64." + i;
    if (!existsSync(join(dir, n))) break;
    names.push(n);
  }
  if (names.length < 5) return null;
  const b64 = names.map((n) => readFileSync(join(dir, n), "utf8").trim()).join("");
  try {
    const content = gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
    if (content.includes("export default function SpinGame") && content.length > 20000) {
      console.log("restore-spin: local parts", names.length, content.length);
      return content;
    }
  } catch (e) {
    console.warn("restore-spin local parts gunzip fail", e);
  }
  return null;
}

function tryGitShow() {
  const pathInRepo = "artifacts/mini-app/src/components/SpinGame.tsx";
  for (const c of ["672ca4efad", "ed13f582"]) {
    try {
      const content = execSync("git show " + c + ":" + pathInRepo, {
        encoding: "utf8",
        maxBuffer: 5 * 1024 * 1024,
        cwd: ROOT,
      });
      if (content.includes("export default function SpinGame") && content.length > 20000) {
        console.log("restore-spin: git show", c, content.length);
        return content;
      }
    } catch {
      /* next */
    }
  }
  return null;
}

async function tryNetwork() {
  const urls = [
    "https://raw.githubusercontent.com/gshdhdg27-creator/TONYX-3/672ca4efad/artifacts/mini-app/src/components/SpinGame.tsx",
    "https://cdn.jsdelivr.net/gh/gshdhdg27-creator/TONYX-3@672ca4efad/artifacts/mini-app/src/components/SpinGame.tsx",
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const text = await res.text();
      if (text.includes("export default function SpinGame") && text.length > 20000) {
        console.log("restore-spin: network", text.length, url);
        return text;
      }
    } catch (e) {
      console.warn("restore-spin net fail", url, String(e));
    }
  }
  return null;
}

async function restoreSpin() {
  const out = join(dir, "../src/components/SpinGame.tsx");
  let content = tryLocalSpinParts();
  if (!content) content = tryGitShow();
  if (!content) content = await tryNetwork();
  if (!content) {
    console.error("restore-spin FAILED: no local parts, no git, no network");
    process.exit(1);
  }
  if (!content.includes("const { lang } = useLang()")) {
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
