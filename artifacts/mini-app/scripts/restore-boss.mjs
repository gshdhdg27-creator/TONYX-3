import { readFileSync, writeFileSync, existsSync } from "fs";
import { gunzipSync } from "zlib";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(dir, "../../..");

function restoreBoss() {
  const out = join(dir, "../src/components/boss/BossBattleScene.tsx");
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
    if (names.every((n) => existsSync(join(dir, n)))) {
      try {
        const b64 = names.map((n) => readFileSync(join(dir, n), "utf8").trim()).join("");
        const decoded = gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
        if (decoded.includes("export default function BossBattleScene") && decoded.length > 20000) {
          content = decoded;
          console.log("restore-boss: local gz", decoded.length);
        }
      } catch (e) {
        console.warn("restore-boss: local gz failed", String(e));
      }
    }
  }

  if (!content) {
    const urls = [
      "https://raw.githubusercontent.com/gshdhdg27-creator/TONYX-3/1e29587e/artifacts/mini-app/src/components/boss/BossBattleScene.tsx",
      "https://cdn.jsdelivr.net/gh/gshdhdg27-creator/TONYX-3@1e29587e/artifacts/mini-app/src/components/boss/BossBattleScene.tsx",
    ];
    for (const url of urls) {
      try {
        const text = execSync("curl -fsSL " + JSON.stringify(url), {
          encoding: "utf8",
          maxBuffer: 5 * 1024 * 1024,
        });
        if (text.includes("export default function BossBattleScene") && text.length > 20000) {
          content = text;
          console.log("restore-boss: network", text.length, url);
          break;
        }
      } catch (e) {
        console.warn("restore-boss net fail", url, String(e));
      }
    }
  }

  if (!content) {
    console.error("restore-boss FAILED: no full file, plain parts, gz, or network");
    process.exit(1);
  }

  if (!content.includes("per-hero procedural")) {
    // FAST cinematic: fight ~4s instead of ~13s
    content = content.replace("if (phaseTime > 8.5) { cinematicPhase = 2;", "if (phaseTime > 3.2) { cinematicPhase = 2;");
    content = content.replace("if (phaseTime > 2.5) { cinematicPhase = 3;", "if (phaseTime > 1.2) { cinematicPhase = 3;");
    content = content.replace("if (phaseTime > 2.0) { cinematicPhase = 4;", "if (phaseTime > 0.9) { cinematicPhase = 4;");

    // Allow shooting from phase 3+
    content = content.replace(
      "if (!m.walking && active && !dead && cinematicPhase >= 4)",
      "if (!m.walking && active && !dead && cinematicPhase >= 3)"
    );

    content = content.replace("const PARTICLE_COUNT = 16;", "const PARTICLE_COUNT = 48;");
    content = content.replace(
      "const orbGeo = new THREE.SphereGeometry(0.06, 10, 10);",
      "const orbGeo = new THREE.SphereGeometry(0.14, 12, 12);"
    );
    content = content.replace("emissiveIntensity: 2.8,", "emissiveIntensity: 5.5,");

    content = content.replace(
      "p.vel.copy(to.clone().sub(from).normalize()).multiplyScalar(3.6 + Math.random() * 1.5);\n      p.vel.x += (Math.random() - 0.5) * 0.3;\n      p.vel.y += 0.4 + Math.random() * 0.5;\n      p.life = 0;\n      p.maxLife = 0.48 + Math.random() * 0.35;\n      p.scale = 0.7 + Math.random() * 0.8;\n      p.color.copy(color);",
      "const dir = to.clone().sub(from);\n      const dist = Math.max(0.5, dir.length());\n      dir.normalize();\n      p.vel.copy(dir).multiplyScalar(6.5 + Math.random() * 1.5);\n      p.vel.y += 0.9 + dist * 0.06;\n      p.life = 0;\n      p.maxLife = 0.7;\n      p.scale = 1.4 + Math.random() * 0.5;\n      p.color.copy(color);\n      (p as any).home = to.clone();"
    );

    content = content.replace(
      "p.pos.addScaledVector(p.vel, dt);\n        p.vel.y -= 1.15 * dt;",
      "p.pos.addScaledVector(p.vel, dt);\n        p.vel.y -= 0.25 * dt;\n        const home = (p as any).home as THREE.Vector3 | undefined;\n        if (home) {\n          const toH = home.clone().sub(p.pos);\n          if (toH.lengthSq() > 0.04) {\n            p.vel.add(toH.normalize().multiplyScalar(3.2 * dt));\n          }\n        }"
    );
    content = content.replace("p.pos.distanceTo(hitTarget) < 0.55", "p.pos.distanceTo(hitTarget) < 0.9");
    content = content.replace("for (let i = 0; i < 8; i++) {", "for (let i = 0; i < 16; i++) {");

    content = content.replace(
      "root.position.y = Math.abs(Math.sin(t * 9 + idx)) * 0.05;",
      "const wc = t * 10 + idx * 1.7;\n            root.position.y = Math.abs(Math.sin(wc)) * 0.12;\n            root.rotation.z = Math.sin(wc) * 0.12;\n            root.rotation.x = 0.1;"
    );

    content = content.replace(
      "if (m.attackT > 0) {\n            m.attackT = Math.max(0, m.attackT - dt);\n            const k = Math.sin((1 - m.attackT / 0.28) * Math.PI);\n            root.position.z -= k * 0.12;\n          }",
      "if (m.attackT > 0) {\n            m.attackT = Math.max(0, m.attackT - dt);\n            const k = Math.sin((1 - m.attackT / 0.35) * Math.PI);\n            root.position.z = m.targetPos.z - k * 0.28;\n            root.rotation.x = -k * 0.25;\n            m.light.intensity = 3.5 + k * 4;\n          }"
    );

    // Direct spawnOrb every shot (no boltPending lag)
    content = content.replace(
      "m.attackT = 0.28;\n            const from = root.position.clone().add(new THREE.Vector3(0, 1.05, -0.05));\n            spawnOrb(from, hitTarget, m.color);\n            m.nextShot = now + Math.max(200, 850 / Math.max(1, store.battle.totalDps / 22));",
      "m.attackT = 0.35;\n            const from = root.position.clone().add(new THREE.Vector3(0, 1.25, -0.25));\n            spawnOrb(from, hitTarget, m.color);\n            m.nextShot = now + Math.max(280, 520 / Math.max(1, store.battle.totalDps / 30));"
    );

    content = content.replace(
      "nextShot: performance.now() + 1200 + i * 280,",
      "nextShot: performance.now() + 400 + i * 180,"
    );

    content = content.replace(
      "BossBattleScene - 3D photo-accurate",
      "BossBattleScene - 3D photo-accurate (per-hero procedural)"
    );
    content = content.replace(
      "BossBattleScene \u2014 3D photo-accurate",
      "BossBattleScene - 3D photo-accurate (per-hero procedural)"
    );
    console.log("restore-boss: applied FAST cinematic + visible magic patches");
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
  console.log("restore-boss: wrote", content.length, "bytes (perf + anim + magic patches)");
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
