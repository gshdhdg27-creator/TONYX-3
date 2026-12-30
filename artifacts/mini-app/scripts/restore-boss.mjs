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
    content = content.replace("const PARTICLE_COUNT = 16;", "const PARTICLE_COUNT = 48;");
    content = content.replace(
      "const orbGeo = new THREE.SphereGeometry(0.06, 10, 10);",
      "const orbGeo = new THREE.SphereGeometry(0.11, 12, 12);"
    );
    content = content.replace("emissiveIntensity: 2.8,", "emissiveIntensity: 4.5,");
    content = content.replace(
      "p.pos.distanceTo(hitTarget) < 0.55",
      "p.pos.distanceTo(hitTarget) < 0.75"
    );

    content = content.replace(
      `function spawnOrb(from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color) {
      const p = particles.find((x) => !x.active);
      if (!p) return;
      p.active = true;
      p.pos.copy(from);
      p.vel.copy(to.clone().sub(from).normalize()).multiplyScalar(3.6 + Math.random() * 1.5);
      p.vel.x += (Math.random() - 0.5) * 0.3;
      p.vel.y += 0.4 + Math.random() * 0.5;
      p.life = 0;
      p.maxLife = 0.48 + Math.random() * 0.35;
      p.scale = 0.7 + Math.random() * 0.8;
      p.color.copy(color);
    }`,
      `function spawnOrb(from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color) {
      const p = particles.find((x) => !x.active);
      if (!p) return;
      p.active = true;
      p.pos.copy(from);
      const dir = to.clone().sub(from);
      const dist = Math.max(0.5, dir.length());
      dir.normalize();
      p.vel.copy(dir).multiplyScalar(5.2 + Math.random() * 1.8);
      p.vel.y += 1.1 + dist * 0.08;
      p.vel.x += (Math.random() - 0.5) * 0.25;
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.25;
      p.scale = 1.1 + Math.random() * 0.6;
      p.color.copy(color);
      (p as any).home = to.clone();
    }`
    );

    content = content.replace(
      `function spawnBurst(at: THREE.Vector3, color: THREE.Color) {
      for (let i = 0; i < 8; i++) {
        const p = particles.find((x) => !x.active);
        if (!p) break;
        p.active = true;
        p.pos.copy(at);
        p.vel.set((Math.random() - 0.5) * 3, 1 + Math.random() * 2.4, (Math.random() - 0.5) * 3);
        p.life = 0;
        p.maxLife = 0.28 + Math.random() * 0.22;
        p.scale = 0.35 + Math.random() * 0.45;
        p.color.copy(color);
      }
    }`,
      `function spawnBurst(at: THREE.Vector3, color: THREE.Color) {
      for (let i = 0; i < 14; i++) {
        const p = particles.find((x) => !x.active);
        if (!p) break;
        p.active = true;
        p.pos.copy(at);
        p.vel.set((Math.random() - 0.5) * 4.5, 1.2 + Math.random() * 3.2, (Math.random() - 0.5) * 4.5);
        p.life = 0;
        p.maxLife = 0.35 + Math.random() * 0.28;
        p.scale = 0.45 + Math.random() * 0.55;
        p.color.copy(color);
        (p as any).home = null;
      }
    }`
    );

    content = content.replace(
      "p.pos.addScaledVector(p.vel, dt);\n        p.vel.y -= 1.15 * dt;",
      "p.pos.addScaledVector(p.vel, dt);\n        p.vel.y -= 0.35 * dt;\n        const home = (p as any).home as THREE.Vector3 | null | undefined;\n        if (home) {\n          const toH = home.clone().sub(p.pos);\n          if (toH.lengthSq() > 0.01) {\n            toH.normalize().multiplyScalar(2.4 * dt);\n            p.vel.add(toH);\n          }\n        }"
    );

    content = content.replace(
      "root.position.y = Math.abs(Math.sin(t * 9 + idx)) * 0.05;",
      "const wc = t * 10 + idx * 1.7;\n            root.position.y = Math.abs(Math.sin(wc)) * 0.12;\n            root.rotation.z = Math.sin(wc) * 0.14;\n            root.rotation.x = 0.12 + Math.sin(wc * 0.5) * 0.05;"
    );

    content = content.replace(
      "root.position.y = Math.sin(t * 1.4 + idx) * 0.025;",
      "const idle0 = t * 1.8 + idx * 1.3;\n          root.position.y = Math.sin(idle0) * 0.035;\n          root.rotation.z = Math.sin(idle0 * 0.7) * 0.06;\n          root.rotation.x = Math.sin(idle0 * 0.5) * 0.04;"
    );

    content = content.replace(
      `if (!m.walking && active && !dead && cinematicPhase >= 4) {
          root.position.y = Math.sin(t * 2.6 + root.position.x * 0.4) * 0.035;

          if (m.attackT > 0) {
            m.attackT = Math.max(0, m.attackT - dt);
            const k = Math.sin((1 - m.attackT / 0.28) * Math.PI);
            root.position.z -= k * 0.12;
          }

          if (now >= m.nextShot) {
            m.attackT = 0.28;
            const from = root.position.clone().add(new THREE.Vector3(0, 1.05, -0.05));
            spawnOrb(from, hitTarget, m.color);`,
      `if (!m.walking && active && !dead && cinematicPhase >= 4) {
          const ph = idx * 1.618;
          const idle = t * 2.2 + ph;
          let y = Math.sin(idle) * 0.05;
          let rz = Math.sin(idle * 0.85) * 0.06;
          let rx = Math.sin(idle * 0.55) * 0.035;
          const slotZ = m.targetPos.z;
          const slotX = m.targetPos.x;

          if (m.attackT > 0) {
            m.attackT = Math.max(0, m.attackT - dt);
            const total = 0.42;
            const u = 1 - m.attackT / total;
            if (u < 0.35) {
              const k = u / 0.35;
              root.position.z = slotZ + k * 0.12;
              root.position.x = slotX;
              y += k * 0.08;
              rx = k * 0.2;
              m.light.intensity = 2.8 + k * 4.5;
            } else {
              const k = Math.sin(((u - 0.35) / 0.65) * Math.PI);
              root.position.z = slotZ - k * 0.38;
              root.position.x = slotX;
              y += k * 0.1;
              rx = -k * 0.35;
              m.light.intensity = 2.8 + (1 - k) * 2.0;
            }
          } else {
            root.position.z = slotZ;
            root.position.x = slotX;
          }
          root.position.y = y;
          root.rotation.z = rz;
          root.rotation.x = rx;

          if ((m as any).boltPending && m.attackT > 0 && m.attackT <= 0.28) {
            (m as any).boltPending = false;
            const from = root.position.clone().add(new THREE.Vector3(0, 1.2, -0.2));
            spawnOrb(from, hitTarget, m.color);
            for (let kk = 0; kk < 3; kk++) {
              const q = particles.find((x) => !x.active);
              if (!q) break;
              q.active = true;
              q.pos.copy(from);
              q.vel.set((Math.random()-0.5)*1.2, 0.5+Math.random(), (Math.random()-0.5)*1.2-1.5);
              q.life = 0;
              q.maxLife = 0.18;
              q.scale = 0.5;
              q.color.copy(m.color);
              (q as any).home = null;
            }
          }

          if (now >= m.nextShot) {
            m.attackT = 0.42;
            (m as any).boltPending = true;`
    );

    content = content.replace("m.attackT = 0.28;", "m.attackT = 0.42;");
    content = content.replace(
      "BossBattleScene - 3D photo-accurate",
      "BossBattleScene - 3D photo-accurate (per-hero procedural)"
    );
    content = content.replace(
      "BossBattleScene \u2014 3D photo-accurate",
      "BossBattleScene - 3D photo-accurate (per-hero procedural)"
    );
    console.log("restore-boss: applied per-hero animation + magic patches");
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
