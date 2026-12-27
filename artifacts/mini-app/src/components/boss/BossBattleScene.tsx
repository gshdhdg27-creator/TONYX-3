/**
 * BossBattleScene — WebGL mage-vs-boss fight with HAND-BUILT characters
 * 1) Procedural instancing (spell orbs)
 * 2) PBR materials
 * 3) Planar reflections
 * 4) Emissive bloom
 * 5) Color grading
 */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { useGameStore } from "../../store/gameStore";
import { BOSSES } from "../../constants/bosses";
import { MAGES } from "../../constants/mages";
import { useLang } from "../../lib/LanguageContext";
import { bossName } from "../../lib/i18nExtra";

const PARTICLE_COUNT = 120;
const HEX = (c: string) => new THREE.Color(c);

const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uContrast: { value: 1.14 },
    uSaturation: { value: 1.22 },
    uVignette: { value: 0.48 },
    uTint: { value: new THREE.Color(0.07, 0.02, 0.12) },
    uBoost: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform vec3 uTint;
    uniform float uBoost;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      c.rgb = (c.rgb - 0.5) * uContrast + 0.5;
      float luma = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(luma), c.rgb, uSaturation);
      c.rgb += uTint * 0.4;
      c.rgb += vec3(0.14, 0.05, 0.2) * uBoost;
      float d = distance(vUv, vec2(0.5));
      c.rgb *= smoothstep(0.98, 0.22, d * (0.5 + uVignette));
      gl_FragColor = c;
    }
  `,
};

function mat(opts: {
  color: number | string;
  metalness?: number;
  roughness?: number;
  emissive?: number | string;
  emissiveIntensity?: number;
}) {
  return new THREE.MeshStandardMaterial({
    color: opts.color,
    metalness: opts.metalness ?? 0.35,
    roughness: opts.roughness ?? 0.45,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
}

/** Procedural stylized mage — hood, robe, staff, glowing core */
function createMageCharacter(type: string, accent: string): THREE.Group {
  const g = new THREE.Group();
  const col = HEX(accent);
  const dark = col.clone().multiplyScalar(0.25);
  const mid = col.clone().multiplyScalar(0.55);

  // Robe body
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.22, 0.55, 6, 12),
    mat({ color: dark, metalness: 0.15, roughness: 0.7, emissive: accent, emissiveIntensity: 0.12 }),
  );
  body.position.y = 0.55;
  body.castShadow = true;
  g.add(body);

  // Hood
  const hood = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.38, 10),
    mat({ color: mid, metalness: 0.2, roughness: 0.55, emissive: accent, emissiveIntensity: 0.18 }),
  );
  hood.position.y = 1.12;
  hood.castShadow = true;
  g.add(hood);

  // Head / face plate
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 12),
    mat({ color: 0x1e1230, metalness: 0.4, roughness: 0.4, emissive: accent, emissiveIntensity: 0.35 }),
  );
  head.position.y = 0.98;
  g.add(head);

  // Eyes
  const eyeMat = mat({ color: 0xffffff, emissive: accent, emissiveIntensity: 2.2, metalness: 0, roughness: 0.25 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat);
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.05, 1.0, 0.12);
  eyeR.position.set(0.05, 1.0, 0.12);
  g.add(eyeL, eyeR);

  // Shoulders
  const shoulderGeo = new THREE.SphereGeometry(0.1, 8, 8);
  const shMat = mat({ color: mid, metalness: 0.5, roughness: 0.35, emissive: accent, emissiveIntensity: 0.25 });
  const shL = new THREE.Mesh(shoulderGeo, shMat);
  const shR = new THREE.Mesh(shoulderGeo, shMat);
  shL.position.set(-0.28, 0.78, 0);
  shR.position.set(0.28, 0.78, 0);
  g.add(shL, shR);

  // Arms
  const armGeo = new THREE.CapsuleGeometry(0.05, 0.28, 4, 8);
  const armMat = mat({ color: dark, metalness: 0.2, roughness: 0.6 });
  const armL = new THREE.Mesh(armGeo, armMat);
  const armR = new THREE.Mesh(armGeo, armMat);
  armL.position.set(-0.34, 0.55, 0.05);
  armR.position.set(0.34, 0.55, 0.05);
  armL.rotation.z = 0.35;
  armR.rotation.z = -0.35;
  g.add(armL, armR);

  // Staff
  const staff = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.03, 1.15, 8),
    mat({ color: 0x3b2a1a, metalness: 0.6, roughness: 0.4 }),
  );
  pole.position.y = 0.55;
  staff.add(pole);
  const gem = new THREE.Mesh(
    type === "lightning" || type === "fire"
      ? new THREE.OctahedronGeometry(0.11, 0)
      : new THREE.IcosahedronGeometry(0.1, 0),
    mat({ color: accent, metalness: 0.3, roughness: 0.2, emissive: accent, emissiveIntensity: 2.8 }),
  );
  gem.position.y = 1.2;
  gem.name = "gem";
  staff.add(gem);
  // orbit rings around gem
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.015, 6, 20),
    mat({ color: accent, metalness: 0.8, roughness: 0.2, emissive: accent, emissiveIntensity: 1.4 }),
  );
  ring.position.y = 1.2;
  ring.rotation.x = Math.PI / 2.4;
  ring.name = "ring";
  staff.add(ring);
  staff.position.set(0.42, 0.15, 0.05);
  staff.name = "staff";
  g.add(staff);

  // Element accent on chest
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 10, 10),
    mat({ color: 0xffffff, metalness: 0.2, roughness: 0.25, emissive: accent, emissiveIntensity: 1.8 }),
  );
  core.position.set(0, 0.62, 0.2);
  core.name = "core";
  g.add(core);

  g.userData.accent = accent;
  g.userData.type = type;
  return g;
}

/** Procedural boss dogg — body, head, jaws, horns, glowing eyes, elemental aura */
function createBossCharacter(level: number, accent: string): THREE.Group {
  const g = new THREE.Group();
  const col = HEX(accent);
  const dark = col.clone().multiplyScalar(0.18);
  const mid = col.clone().multiplyScalar(0.4);
  const scale = 0.95 + level * 0.08;

  // Torso
  const torso = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 20, 16),
    mat({ color: dark, metalness: 0.25, roughness: 0.55, emissive: accent, emissiveIntensity: 0.2 }),
  );
  torso.scale.set(1.15, 0.95, 0.9);
  torso.position.y = 1.05;
  torso.castShadow = true;
  g.add(torso);

  // Chest plate
  const chest = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 16, 12),
    mat({ color: mid, metalness: 0.7, roughness: 0.3, emissive: accent, emissiveIntensity: 0.45 }),
  );
  chest.scale.set(1.1, 0.85, 0.5);
  chest.position.set(0, 1.05, 0.35);
  g.add(chest);

  // Head
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 16, 14),
    mat({ color: dark, metalness: 0.2, roughness: 0.5, emissive: accent, emissiveIntensity: 0.25 }),
  );
  head.scale.set(1.05, 0.9, 1.15);
  head.position.set(0, 1.75, 0.35);
  head.castShadow = true;
  head.name = "head";
  g.add(head);

  // Snout
  const snout = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.45, 10),
    mat({ color: mid, metalness: 0.3, roughness: 0.45, emissive: accent, emissiveIntensity: 0.2 }),
  );
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 1.62, 0.72);
  g.add(snout);

  // Jaw
  const jaw = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.12, 0.35),
    mat({ color: 0x1a0a12, metalness: 0.4, roughness: 0.4, emissive: accent, emissiveIntensity: 0.15 }),
  );
  jaw.position.set(0, 1.45, 0.65);
  jaw.name = "jaw";
  g.add(jaw);

  // Fangs
  const fangMat = mat({ color: 0xf8fafc, metalness: 0.5, roughness: 0.25, emissive: 0xffe4e6, emissiveIntensity: 0.3 });
  for (const x of [-0.1, 0.1]) {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 6), fangMat);
    fang.position.set(x, 1.42, 0.82);
    fang.rotation.x = Math.PI;
    g.add(fang);
  }

  // Eyes
  const eyeMat = mat({ color: 0xffffff, emissive: accent, emissiveIntensity: 3.5, metalness: 0, roughness: 0.15 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), eyeMat);
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.16, 1.82, 0.62);
  eyeR.position.set(0.16, 1.82, 0.62);
  eyeL.name = "eyeL";
  eyeR.name = "eyeR";
  g.add(eyeL, eyeR);

  // Horns — more on higher levels
  const hornMat = mat({ color: 0x2a1520, metalness: 0.65, roughness: 0.3, emissive: accent, emissiveIntensity: 0.5 });
  const hornCount = Math.min(2 + level, 6);
  for (let i = 0; i < hornCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07 - row * 0.01, 0.45 + row * 0.08, 7), hornMat);
    horn.position.set(side * (0.28 + row * 0.05), 2.05 + row * 0.08, 0.15 - row * 0.05);
    horn.rotation.z = side * (0.35 + row * 0.1);
    horn.rotation.x = -0.25;
    g.add(horn);
  }

  // Legs
  const legGeo = new THREE.CapsuleGeometry(0.12, 0.35, 4, 8);
  const legMat = mat({ color: dark, metalness: 0.25, roughness: 0.55 });
  for (const x of [-0.35, 0.35]) {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(x, 0.35, 0.1);
    leg.castShadow = true;
    g.add(leg);
    const paw = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      mat({ color: mid, metalness: 0.3, roughness: 0.5, emissive: accent, emissiveIntensity: 0.15 }),
    );
    paw.scale.set(1.2, 0.55, 1.3);
    paw.position.set(x, 0.08, 0.18);
    g.add(paw);
  }

  // Back spines
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.28, 6),
      mat({ color: mid, metalness: 0.5, roughness: 0.35, emissive: accent, emissiveIntensity: 0.6 }),
    );
    sp.position.set(0, 1.35 + i * 0.12, -0.55);
    sp.rotation.x = -0.9;
    g.add(sp);
  }

  // Elemental crown / aura core above head
  const aura = new THREE.Mesh(
    level >= 4 ? new THREE.OctahedronGeometry(0.2, 0) : new THREE.IcosahedronGeometry(0.16, 0),
    mat({ color: 0xffffff, metalness: 0.2, roughness: 0.2, emissive: accent, emissiveIntensity: 2.4 }),
  );
  aura.position.set(0, 2.35, 0.2);
  aura.name = "aura";
  g.add(aura);

  // Shoulder armor plates for high levels
  if (level >= 3) {
    for (const x of [-1, 1]) {
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.18, 0.35),
        mat({ color: mid, metalness: 0.8, roughness: 0.25, emissive: accent, emissiveIntensity: 0.35 }),
      );
      plate.position.set(x * 0.7, 1.25, 0.1);
      plate.rotation.z = x * -0.4;
      g.add(plate);
    }
  }

  g.scale.setScalar(scale);
  g.userData.accent = accent;
  g.userData.level = level;
  return g;
}

type MageRig = {
  root: THREE.Group;
  color: THREE.Color;
  nextShot: number;
  light: THREE.PointLight;
};

export default function BossBattleScene() {
  const mountRef = useRef<HTMLDivElement>(null);
  const { lang } = useLang();
  const bossLevel = useGameStore((s) => s.selectedBossLevel);
  const battleActive = useGameStore((s) => s.battle.active);
  const battleBossLevel = useGameStore((s) => s.battleBossLevel);
  const bossRespawnAt = useGameStore((s) => s.bossRespawnAt);
  const equippedSlots = useGameStore((s) => s.equippedSlots);
  const bossHpPercent = useGameStore((s) => s.battle.bossHpPercent);
  const totalDps = useGameStore((s) => s.battle.totalDps);

  const boss = BOSSES[bossLevel];
  const respawnTs = bossRespawnAt[bossLevel];
  const bossIsDead = !!(respawnTs && Date.now() < respawnTs);
  const fightingHere = battleActive && battleBossLevel === bossLevel;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const w = el.clientWidth || 320;
    const h = Math.max(el.clientHeight || 260, 220);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x09050f, 0.04);

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 80);
    camera.position.set(0, 2.0, 7.2);
    camera.lookAt(0, 1.2, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x6b5cff, 0.32));
    const key = new THREE.DirectionalLight(0xffe6c8, 1.4);
    key.position.set(4, 7, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7c3aed, 0.6);
    rim.position.set(-5, 3, -3);
    scene.add(rim);
    const bossLight = new THREE.PointLight(HEX(boss.color), 2.0, 14);
    bossLight.position.set(0, 2.4, 1);
    scene.add(bossLight);

    // Floor reflection + PBR ring
    const floorGeo = new THREE.CircleGeometry(6, 64);
    const reflector = new Reflector(floorGeo, {
      clipBias: 0.003,
      textureWidth: Math.min(1024, w * 2),
      textureHeight: Math.min(1024, h * 2),
      color: 0x140c22,
    });
    reflector.rotation.x = -Math.PI / 2;
    scene.add(reflector);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 2.5, 64),
      mat({ color: 0x2a1848, metalness: 0.9, roughness: 0.22, emissive: boss.color, emissiveIntensity: 0.25 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    scene.add(ring);

    // —— Boss character (procedural) ——
    const bossRoot = createBossCharacter(bossLevel, boss.color);
    bossRoot.position.set(0, 0, -0.3);
    scene.add(bossRoot);
    if (bossIsDead) {
      bossRoot.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
          o.material.emissiveIntensity *= 0.15;
          o.material.color.multiplyScalar(0.4);
        }
      });
    }

    // —— Mage characters (procedural) ——
    const mageRigs: MageRig[] = [];
    const slotIds = equippedSlots.filter(Boolean) as string[];
    const n = Math.min(slotIds.length, 5);
    for (let i = 0; i < n; i++) {
      const mid = slotIds[i];
      const cfg = MAGES.find((m) => m.id === mid);
      if (!cfg) continue;
      const accent = cfg.attackColor || "#a78bfa";
      const root = createMageCharacter(cfg.type || "wind", accent);
      const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
      root.position.set(t * 2.15, 0, 2.55);
      root.lookAt(0, 1.2, 0);
      // face boss: adjust after lookAt
      root.rotation.y += Math.PI;
      scene.add(root);
      const light = new THREE.PointLight(HEX(accent), 0.9, 4.5);
      light.position.set(t * 2.15, 1.2, 2.4);
      scene.add(light);
      mageRigs.push({
        root,
        color: HEX(accent),
        nextShot: performance.now() + 250 + i * 160,
        light,
      });
    }

    // Instanced spell orbs
    const orbGeo = new THREE.SphereGeometry(0.07, 10, 10);
    const orbMat = mat({ color: 0xffffff, metalness: 0.15, roughness: 0.2, emissive: 0xffffff, emissiveIntensity: 2.8 });
    const instanced = new THREE.InstancedMesh(orbGeo, orbMat, PARTICLE_COUNT);
    instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const colorArr = new Float32Array(PARTICLE_COUNT * 3);
    instanced.instanceColor = new THREE.InstancedBufferAttribute(colorArr, 3);
    scene.add(instanced);

    type Particle = {
      active: boolean;
      pos: THREE.Vector3;
      vel: THREE.Vector3;
      life: number;
      maxLife: number;
      scale: number;
      color: THREE.Color;
    };
    const particles: Particle[] = Array.from({ length: PARTICLE_COUNT }, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
      scale: 1,
      color: new THREE.Color(1, 1, 1),
    }));
    const dummy = new THREE.Object3D();
    const hitTarget = new THREE.Vector3(0, 1.6, -0.2);

    function spawnOrb(from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color) {
      const p = particles.find((x) => !x.active);
      if (!p) return;
      p.active = true;
      p.pos.copy(from);
      const dir = to.clone().sub(from).normalize();
      p.vel.copy(dir).multiplyScalar(3.4 + Math.random() * 1.5);
      p.vel.x += (Math.random() - 0.5) * 0.35;
      p.vel.y += 0.5 + Math.random() * 0.5;
      p.life = 0;
      p.maxLife = 0.5 + Math.random() * 0.35;
      p.scale = 0.75 + Math.random() * 0.7;
      p.color.copy(color);
    }

    function spawnBurst(at: THREE.Vector3, color: THREE.Color) {
      for (let i = 0; i < 7; i++) {
        const p = particles.find((x) => !x.active);
        if (!p) break;
        p.active = true;
        p.pos.copy(at);
        p.vel.set((Math.random() - 0.5) * 3, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 3);
        p.life = 0;
        p.maxLife = 0.3 + Math.random() * 0.25;
        p.scale = 0.35 + Math.random() * 0.45;
        p.color.copy(color);
      }
    }

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.95, 0.5, 0.2);
    composer.addPass(bloom);
    const grade = new ShaderPass(ColorGradeShader);
    composer.addPass(grade);

    let raf = 0;
    let last = performance.now();

    const onResize = () => {
      const nw = el.clientWidth || 320;
      const nh = Math.max(el.clientHeight || 260, 220);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      composer.setSize(nw, nh);
      bloom.resolution.set(nw, nh);
    };
    window.addEventListener("resize", onResize);

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;

      const store = useGameStore.getState();
      const active = store.battle.active && store.battleBossLevel === bossLevel;
      const dead = !!(store.bossRespawnAt[bossLevel] && Date.now() < store.bossRespawnAt[bossLevel]!);
      const hp = store.battle.bossHpPercent;
      const anim = store.bossAnimState;

      // Boss animation
      const bob = Math.sin(t * (active ? 3.4 : 1.5)) * (active ? 0.05 : 0.03);
      bossRoot.position.y = bob;
      let shake = 0;
      if (active && (anim === "rage" || anim === "roar" || anim === "stomp" || anim === "fire_breath")) {
        shake = Math.sin(t * 30) * 0.07;
        bossRoot.rotation.y = Math.sin(t * 8) * 0.08;
      } else {
        bossRoot.rotation.y = Math.sin(t * 0.6) * 0.12;
      }
      bossRoot.position.x = shake;
      bossRoot.scale.setScalar((0.95 + bossLevel * 0.08) * (dead ? 0.92 : 1));

      const jaw = bossRoot.getObjectByName("jaw");
      if (jaw) jaw.rotation.x = active ? Math.sin(t * 6) * 0.25 : Math.sin(t * 1.5) * 0.08;
      const aura = bossRoot.getObjectByName("aura");
      if (aura) {
        aura.rotation.y = t * 1.5;
        aura.rotation.x = t * 0.7;
      }
      const eyeL = bossRoot.getObjectByName("eyeL") as THREE.Mesh | undefined;
      const eyeR = bossRoot.getObjectByName("eyeR") as THREE.Mesh | undefined;
      if (eyeL?.material instanceof THREE.MeshStandardMaterial) {
        eyeL.material.emissiveIntensity = dead ? 0.2 : 2.5 + Math.sin(t * 5) * 1.2;
      }
      if (eyeR?.material instanceof THREE.MeshStandardMaterial) {
        eyeR.material.emissiveIntensity = dead ? 0.2 : 2.5 + Math.sin(t * 5) * 1.2;
      }

      bossLight.intensity = dead ? 0.35 : active ? 2.4 + Math.sin(t * 4) * 0.5 : 1.5;
      grade.uniforms.uBoost.value = THREE.MathUtils.lerp(grade.uniforms.uBoost.value, active ? 0.4 : 0, 0.06);
      bloom.strength = active ? 1.15 : 0.75;

      // Mages animate + shoot
      for (const m of mageRigs) {
        m.root.position.y = Math.sin(t * 3.2 + m.root.position.x) * 0.06;
        const staff = m.root.getObjectByName("staff");
        if (staff) staff.rotation.z = Math.sin(t * 2.5 + m.root.position.x) * 0.15;
        const gem = m.root.getObjectByName("gem");
        if (gem) {
          gem.rotation.y = t * 2;
          gem.rotation.x = t * 1.3;
        }
        const ringObj = m.root.getObjectByName("ring");
        if (ringObj) ringObj.rotation.z = t * 3;
        const core = m.root.getObjectByName("core");
        if (core instanceof THREE.Mesh && core.material instanceof THREE.MeshStandardMaterial) {
          core.material.emissiveIntensity = active ? 1.6 + Math.sin(t * 8) * 0.6 : 0.8;
        }
        m.light.intensity = active ? 1.1 + Math.sin(t * 5) * 0.35 : 0.4;

        if (active && !dead && now >= m.nextShot) {
          const from = m.root.position.clone().add(new THREE.Vector3(0.35, 1.15, 0));
          spawnOrb(from, hitTarget, m.color);
          m.nextShot = now + Math.max(160, 850 / Math.max(1, store.battle.totalDps / 25));
        }
      }

      // Particles
      let anyHit = false;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        if (!p.active) {
          dummy.scale.setScalar(0);
          dummy.position.set(0, -20, 0);
          dummy.updateMatrix();
          instanced.setMatrixAt(i, dummy.matrix);
          continue;
        }
        p.life += dt;
        p.pos.addScaledVector(p.vel, dt);
        p.vel.y -= 1.1 * dt;
        if (p.pos.distanceTo(hitTarget) < 0.5 && p.vel.length() > 0.5) {
          // approaching boss
          const toBoss = hitTarget.clone().sub(p.pos);
          if (toBoss.length() < 0.55) {
            anyHit = true;
            p.active = false;
            spawnBurst(hitTarget, p.color);
          }
        }
        if (p.life >= p.maxLife || p.pos.y < 0) p.active = false;
        const lifeK = Math.max(0, 1 - p.life / p.maxLife);
        dummy.position.copy(p.pos);
        dummy.scale.setScalar(p.scale * lifeK);
        dummy.updateMatrix();
        instanced.setMatrixAt(i, dummy.matrix);
        instanced.setColorAt(i, p.color);
      }
      instanced.instanceMatrix.needsUpdate = true;
      if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;

      if (anyHit && active) {
        bossRoot.position.x += (Math.random() - 0.5) * 0.1;
        bossRoot.rotation.z = (Math.random() - 0.5) * 0.06;
      } else {
        bossRoot.rotation.z *= 0.9;
      }

      if (active) {
        grade.uniforms.uContrast.value = 1.1 + (1 - hp / 100) * 0.18;
        grade.uniforms.uVignette.value = 0.42 + (1 - hp / 100) * 0.28;
      }

      ring.rotation.z = t * 0.12;
      composer.render();
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      composer.dispose();
      renderer.dispose();
      floorGeo.dispose();
      orbGeo.dispose();
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bossLevel, equippedSlots.join("|")]);

  return (
    <div className="boss-arena boss-arena-webgl">
      <div className="boss-name" style={bossIsDead ? { color: "#f87171", opacity: 0.7 } : undefined}>
        {bossName(lang, bossLevel, boss.name)}
        {bossIsDead ? " 💀" : fightingHere ? " ⚔️" : ""}
      </div>
      <div ref={mountRef} className="boss-webgl-mount" />
      {fightingHere && (
        <div className="boss-fight-hud">
          <span>{Math.round(bossHpPercent)}% HP</span>
          <span>⚔️ {Math.round(totalDps).toLocaleString()} DPS</span>
        </div>
      )}
    </div>
  );
}
