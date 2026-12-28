/**
 * BossBattleScene — 3D photo-accurate mages vs boss, live combat
 * 1) Procedural instancing
 * 2) PBR textures (real character photos)
 * 3) Planar reflections
 * 4) Emissive bloom
 * 5) Color grading
 * 6) Volumetric light
 */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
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

import shadowDogg from "@assets/v4d96_1782562379031.jpg";
import rageDogg from "@assets/E0PG6_1782562379030.jpg";
import infernoDogg from "@assets/N9BAm_1782562379029.jpg";
import stormDogg from "@assets/W1jh3_1782562379027.jpg";
import bossDoggPrime from "@assets/Hshpb_1782562379024.jpg";

const BOSS_IMAGES: Record<number, string> = {
  1: shadowDogg,
  2: rageDogg,
  3: infernoDogg,
  4: stormDogg,
  5: bossDoggPrime,
};

const PARTICLE_COUNT = 80;
const HEX = (c: string) => new THREE.Color(c);

const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uContrast: { value: 1.14 },
    uSaturation: { value: 1.22 },
    uVignette: { value: 0.18 },
    uTint: { value: new THREE.Color(0.06, 0.02, 0.11) },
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
      c.rgb += uTint * 0.38;
      c.rgb += vec3(0.13, 0.05, 0.2) * uBoost;
      float d = distance(vUv, vec2(0.5));
      c.rgb *= smoothstep(0.98, 0.26, d * (0.48 + uVignette));
      gl_FragColor = c;
    }
  `,
};

function pbr(opts: {
  map?: THREE.Texture | null;
  color?: number | string;
  metalness?: number;
  roughness?: number;
  emissive?: number | string;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  side?: THREE.Side;
}) {
  return new THREE.MeshStandardMaterial({
    map: opts.map ?? null,
    color: opts.color ?? 0xffffff,
    metalness: opts.metalness ?? 0.3,
    roughness: opts.roughness ?? 0.48,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    depthWrite: opts.depthWrite ?? true,
    side: opts.side ?? THREE.FrontSide,
  });
}

/** Soft volumetric light shaft (cone) */
function createVolumetricShaft(color: string, length: number, radius: number): THREE.Mesh {
  const geo = new THREE.ConeGeometry(radius, length, 24, 1, true);
  const mat = new THREE.MeshBasicMaterial({
    color: HEX(color),
    transparent: true,
    opacity: 0.05,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  // cone points +Y by default; we orient in caller
  return mesh;
}

/**
 * 3D mage: body + arms + legs + head with PHOTO face (looks like the card art)
 */
function createMage3D(tex: THREE.Texture, type: string, accent: string): THREE.Group {
  const g = new THREE.Group();
  const col = HEX(accent);
  const dark = col.clone().multiplyScalar(0.2);

  // Full character art as main 3D plane (looks like the card)
  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.55),
    pbr({
      map: tex,
      metalness: 0.05,
      roughness: 0.65,
      emissive: accent,
      emissiveIntensity: 0.04,
      transparent: true,
      side: THREE.DoubleSide,
    }),
  );
  art.position.set(0, 0.85, 0.05);
  art.name = "headPhoto";
  art.castShadow = true;
  g.add(art);

  // Slight depth plate behind art
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 1.6),
    pbr({ color: 0x0c0614, metalness: 0.4, roughness: 0.5, emissive: accent, emissiveIntensity: 0.06 }),
  );
  back.position.set(0, 0.85, 0.0);
  g.add(back);

  // Simple legs under the art for ground contact
  const legMat = pbr({ color: dark, metalness: 0.3, roughness: 0.55 });
  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.22, 4, 6), legMat);
  const legR = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.22, 4, 6), legMat);
  legL.position.set(-0.12, 0.15, 0);
  legR.position.set(0.12, 0.15, 0);
  g.add(legL, legR);

  // Type-specific weapon / focus
  const weapon = new THREE.Group();
  weapon.name = "staff";
  if (type === "fire") {
    // flaming sword
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.55, 0.02),
      pbr({ color: 0xff6a00, metalness: 0.3, roughness: 0.3, emissive: 0xff4500, emissiveIntensity: 1.4 }),
    );
    blade.position.y = 0.35;
    weapon.add(blade);
    const hilt = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.08, 0.03),
      pbr({ color: 0x222, metalness: 0.7, roughness: 0.4 }),
    );
    hilt.position.y = 0.05;
    weapon.add(hilt);
  } else if (type === "lightning") {
    // lightning staff
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.025, 0.9, 6),
      pbr({ color: 0x334, metalness: 0.6, roughness: 0.35 }),
    );
    pole.position.y = 0.4;
    weapon.add(pole);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.1, 0),
      pbr({ color: 0xffffaa, metalness: 0.2, roughness: 0.2, emissive: accent, emissiveIntensity: 2.0 }),
    );
    orb.position.y = 0.9;
    orb.name = "gem";
    weapon.add(orb);
  } else if (type === "ice") {
    // ice crystal focus
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12, 0),
      pbr({ color: 0x99eeff, metalness: 0.1, roughness: 0.15, emissive: 0x66ccff, emissiveIntensity: 1.6 }),
    );
    crystal.position.y = 0.5;
    crystal.name = "gem";
    weapon.add(crystal);
  } else {
    // wind / generic orb staff
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.022, 0.85, 6),
      pbr({ color: 0x3a2a1a, metalness: 0.5, roughness: 0.4 }),
    );
    pole.position.y = 0.35;
    weapon.add(pole);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 10),
      pbr({ color: accent, metalness: 0.2, roughness: 0.25, emissive: accent, emissiveIntensity: 1.5 }),
    );
    orb.position.y = 0.85;
    orb.name = "gem";
    weapon.add(orb);
  }
  weapon.position.set(0.45, 0.4, 0.1);
  g.add(weapon);

  // Chest core
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 8, 8),
    pbr({ color: 0xffffff, metalness: 0.1, roughness: 0.3, emissive: accent, emissiveIntensity: 1.2 }),
  );
  core.position.set(0, 0.75, 0.12);
  core.name = "core";
  g.add(core);

  g.userData.accent = accent;
  g.userData.type = type;
  return g;
}

/**
 * 3D boss: bulky body + PHOTO face/torso art + horns/jaw animation parts
 */
function createBoss3D(tex: THREE.Texture, level: number, accent: string, dead: boolean): THREE.Group {
  const g = new THREE.Group();
  const col = HEX(accent);
  const dark = col.clone().multiplyScalar(0.18);
  const mid = col.clone().multiplyScalar(0.42);
  const s = 0.92 + level * 0.07;

  // Legs
  const legMat = pbr({ color: dark, metalness: 0.3, roughness: 0.55 });
  for (const x of [-0.38, 0.38]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.4, 4, 8), legMat);
    leg.position.set(x, 0.4, 0.05);
    leg.castShadow = true;
    g.add(leg);
    const paw = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      pbr({ color: mid, metalness: 0.35, roughness: 0.45, emissive: accent, emissiveIntensity: 0.2 }),
    );
    paw.scale.set(1.3, 0.55, 1.4);
    paw.position.set(x, 0.1, 0.2);
    g.add(paw);
  }

  // Body mass
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.75, 20, 16),
    pbr({
      color: dark,
      metalness: 0.28,
      roughness: 0.52,
      emissive: accent,
      emissiveIntensity: dead ? 0.05 : 0.22,
    }),
  );
  body.scale.set(1.2, 1.0, 0.95);
  body.position.y = 1.15;
  body.castShadow = true;
  body.name = "body";
  g.add(body);

  // PHOTO plate on chest/face — looks like boss art
  const photo = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 2.1),
    pbr({
      map: tex,
      metalness: 0.12,
      roughness: 0.48,
      emissive: accent,
      emissiveIntensity: dead ? 0.05 : 0.32,
      transparent: true,
      opacity: dead ? 0.5 : 1,
    }),
  );
  photo.position.set(0, 1.65, 0.85);
  photo.name = "bossPhoto";
  photo.castShadow = true;
  g.add(photo);

  // Frame around photo
  const frame = new THREE.Mesh(
    new THREE.PlaneGeometry(2.22, 2.22),
    pbr({
      color: 0x0c0614,
      metalness: 0.7,
      roughness: 0.3,
      emissive: accent,
      emissiveIntensity: dead ? 0.06 : 0.25,
    }),
  );
  frame.position.set(0, 1.65, 0.8);
  g.add(frame);

  // Head bulk behind photo top
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 14, 12),
    pbr({ color: dark, metalness: 0.25, roughness: 0.5, emissive: accent, emissiveIntensity: 0.2 }),
  );
  head.position.set(0, 2.0, 0.15);
  head.name = "head";
  g.add(head);

  // Jaw
  const jaw = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.14, 0.4),
    pbr({ color: 0x1a0a14, metalness: 0.4, roughness: 0.4, emissive: accent, emissiveIntensity: 0.2 }),
  );
  jaw.position.set(0, 1.05, 0.85);
  jaw.name = "jaw";
  g.add(jaw);

  // Eyes glow
  const eyeMat = pbr({ color: 0xffffff, metalness: 0, roughness: 0.2, emissive: accent, emissiveIntensity: 3.2 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), eyeMat);
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.28, 1.85, 0.85);
  eyeR.position.set(0.28, 1.85, 0.85);
  eyeL.name = "eyeL";
  eyeR.name = "eyeR";
  g.add(eyeL, eyeR);

  // Horns
  const hornMat = pbr({ color: 0x2a1520, metalness: 0.7, roughness: 0.28, emissive: accent, emissiveIntensity: 0.55 });
  const horns = Math.min(2 + level, 6);
  for (let i = 0; i < horns; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.08 - row * 0.01, 0.5 + row * 0.1, 7), hornMat);
    horn.position.set(side * (0.35 + row * 0.06), 2.25 + row * 0.1, 0.05);
    horn.rotation.z = side * (0.4 + row * 0.12);
    horn.rotation.x = -0.3;
    g.add(horn);
  }

  // Shoulder armor
  if (level >= 2) {
    for (const x of [-1, 1]) {
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.2, 0.4),
        pbr({ color: mid, metalness: 0.85, roughness: 0.22, emissive: accent, emissiveIntensity: 0.35 }),
      );
      plate.position.set(x * 0.85, 1.35, 0.1);
      plate.rotation.z = x * -0.45;
      g.add(plate);
    }
  }

  // Aura gem
  const aura = new THREE.Mesh(
    level >= 4 ? new THREE.OctahedronGeometry(0.18, 0) : new THREE.IcosahedronGeometry(0.15, 0),
    pbr({ color: 0xffffff, metalness: 0.2, roughness: 0.2, emissive: accent, emissiveIntensity: 2.5 }),
  );
  aura.position.set(0, 2.55, 0.1);
  aura.name = "aura";
  g.add(aura);

  g.scale.setScalar(s);
  g.userData.level = level;
  g.userData.accent = accent;
  return g;
}

type MageRig = {
  root: THREE.Group;
  color: THREE.Color;
  nextShot: number;
  attackT: number;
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
    const h = Math.max(el.clientHeight || 280, 240);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x08040e, 0.036);

    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 80);
    camera.position.set(0, 2.15, 7.4);
    camera.lookAt(0, 1.35, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    // Lights
    scene.add(new THREE.AmbientLight(0x5b4dcc, 0.28));
    const key = new THREE.DirectionalLight(0xffe6c8, 1.25);
    key.position.set(4, 8, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x7c3aed, 0.5);
    fill.position.set(-5, 3, -2);
    scene.add(fill);
    const bossLight = new THREE.PointLight(HEX(boss.color), 1.1, 12);
    bossLight.position.set(0, 2.6, 1.2);
    scene.add(bossLight);

    // 6) Volumetric light shafts
    const volMain = createVolumetricShaft(boss.color, 5.5, 1.4);
    volMain.position.set(0, 4.2, 0.2);
    volMain.rotation.x = Math.PI; // point down
    scene.add(volMain);
    const volSide = createVolumetricShaft("#7c3aed", 4.2, 0.9);
    volSide.position.set(-2.2, 3.6, 1.5);
    volSide.rotation.x = Math.PI;
    volSide.rotation.z = 0.25;
    scene.add(volSide);
    const volSide2 = createVolumetricShaft("#c084fc", 4.0, 0.85);
    volSide2.position.set(2.2, 3.5, 1.5);
    volSide2.rotation.x = Math.PI;
    volSide2.rotation.z = -0.25;
    scene.add(volSide2);

    // 3) Planar reflections
    const floorGeo = new THREE.CircleGeometry(6.2, 64);
    const reflector = new Reflector(floorGeo, {
      clipBias: 0.003,
      textureWidth: Math.min(1024, w * 2),
      textureHeight: Math.min(1024, h * 2),
      color: 0x10081a,
    });
    reflector.rotation.x = -Math.PI / 2;
    scene.add(reflector);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.3, 2.55, 64),
      pbr({ color: 0x2a1848, metalness: 0.9, roughness: 0.22, emissive: boss.color, emissiveIntensity: 0.3 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    scene.add(ring);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.25, 0.16, 32),
      pbr({ color: 0x0e0818, metalness: 0.75, roughness: 0.28, emissive: boss.color, emissiveIntensity: 0.28 }),
    );
    pedestal.position.y = 0.08;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const loader = new THREE.TextureLoader();
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // Boss 3D + photo
    const bossTex = loader.load(BOSS_IMAGES[bossLevel]);
    bossTex.colorSpace = THREE.SRGBColorSpace;
    bossTex.anisotropy = maxAniso;
    const bossRoot = createBoss3D(bossTex, bossLevel, boss.color, bossIsDead);
    bossRoot.position.set(0, 0, -0.35);
    scene.add(bossRoot);

    // Mages 3D + photos + optional real GLB
    const mageRigs: MageRig[] = [];
    const slotIds = equippedSlots.filter(Boolean) as string[];
    const n = Math.min(slotIds.length, 5);
    const gltfLoader = new GLTFLoader();

    for (let i = 0; i < n; i++) {
      const mid = slotIds[i];
      const cfg = MAGES.find((m) => m.id === mid);
      if (!cfg) continue;
      const accent = cfg.attackColor || "#a78bfa";
      const mtex = loader.load(cfg.image || "/mages/frost-weaver.jpg");
      mtex.colorSpace = THREE.SRGBColorSpace;
      mtex.anisotropy = maxAniso;

      const tpos = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
      const root = new THREE.Group();
      root.position.set(tpos * 2.2, 0, 2.65);
      root.lookAt(0, 1.3, -0.3);
      root.rotation.y += Math.PI;
      scene.add(root);

      // Try real GLB for fire-type (the model we have)
      const isFire = (cfg.type || "").toLowerCase().includes("fire") || (cfg.type || "").toLowerCase().includes("inferno") || i === 0;
      if (isFire) {
        gltfLoader.load(
          "/models/fire_mage.glb",
          (gltf) => {
            const model = gltf.scene;
            model.scale.setScalar(0.85);
            model.position.set(0, 0, 0);
            model.traverse((c) => {
              if ((c as THREE.Mesh).isMesh) {
                const mesh = c as THREE.Mesh;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                if (mesh.material) {
                  const mat = mesh.material as THREE.MeshStandardMaterial;
                  if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
                  mat.needsUpdate = true;
                }
              }
            });
            root.add(model);
          },
          undefined,
          () => {
            // fallback to photo plane
            const fallback = createMage3D(mtex, cfg.type || "wind", accent);
            root.add(fallback);
          },
        );
      } else {
        const fallback = createMage3D(mtex, cfg.type || "wind", accent);
        root.add(fallback);
      }

      const light = new THREE.PointLight(HEX(accent), 1.0, 4.5);
      light.position.set(tpos * 2.2, 1.3, 2.5);
      scene.add(light);
      const shaft = createVolumetricShaft(accent, 1.6, 0.25);
      shaft.position.set(0.38, 2.0, 0.1);
      shaft.rotation.x = Math.PI;
      shaft.name = "mageVol";
      root.add(shaft);
      mageRigs.push({
        root,
        color: HEX(accent),
        nextShot: performance.now() + 200 + i * 140,
        attackT: 0,
        light,
      });
    }

    // 1) Procedural instancing
    const orbGeo = new THREE.SphereGeometry(0.06, 10, 10);
    const orbMat = pbr({
      color: 0xffffff,
      metalness: 0.15,
      roughness: 0.2,
      emissive: 0xffffff,
      emissiveIntensity: 2.8,
    });
    const instanced = new THREE.InstancedMesh(orbGeo, orbMat, PARTICLE_COUNT);
    instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    instanced.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(PARTICLE_COUNT * 3), 3);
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
      color: new THREE.Color(),
    }));
    const dummy = new THREE.Object3D();
    const hitTarget = new THREE.Vector3(0, 1.5, 0.2);

    function spawnOrb(from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color) {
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
    }

    function spawnBurst(at: THREE.Vector3, color: THREE.Color) {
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
    }

    // 4 + 5) Bloom + color grading
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.45, 0.35, 0.35);
    composer.addPass(bloom);
    const grade = new ShaderPass(ColorGradeShader);
    composer.addPass(grade);

    let raf = 0;
    let last = performance.now();
    let bossHitFlash = 0;

    const onResize = () => {
      const nw = el.clientWidth || 320;
      const nh = Math.max(el.clientHeight || 280, 240);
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

      // —— Boss fight animation ——
      const bob = Math.sin(t * (active ? 3.6 : 1.4)) * (active ? 0.06 : 0.03);
      let shake = 0;
      let lean = 0;
      if (active && !dead) {
        if (anim === "stomp") lean = Math.sin(t * 10) * 0.12;
        if (anim === "rage" || anim === "roar" || anim === "fire_breath") {
          shake = Math.sin(t * 26) * 0.08;
          lean = Math.sin(t * 5) * 0.1;
        }
      }
      bossRoot.position.x = shake + (bossHitFlash > 0 ? (Math.random() - 0.5) * 0.12 : 0);
      bossRoot.position.y = bob;
      bossRoot.rotation.x = lean;
      bossRoot.rotation.y = Math.sin(t * (active ? 1.2 : 0.5)) * (active ? 0.15 : 0.1);
      bossRoot.rotation.z = bossHitFlash > 0 ? (Math.random() - 0.5) * 0.08 : 0;
      bossHitFlash = Math.max(0, bossHitFlash - dt);

      const jaw = bossRoot.getObjectByName("jaw");
      if (jaw) jaw.rotation.x = active ? Math.sin(t * 7) * 0.35 : Math.sin(t * 1.4) * 0.08;
      const aura = bossRoot.getObjectByName("aura");
      if (aura) {
        aura.rotation.y = t * 1.8;
        aura.rotation.x = t * 0.9;
      }
      for (const name of ["eyeL", "eyeR"]) {
        const eye = bossRoot.getObjectByName(name) as THREE.Mesh | undefined;
        if (eye?.material instanceof THREE.MeshStandardMaterial) {
          eye.material.emissiveIntensity = dead ? 0.15 : 2.6 + Math.sin(t * 6) * 1.3;
        }
      }
      const bossPhoto = bossRoot.getObjectByName("bossPhoto") as THREE.Mesh | undefined;
      if (bossPhoto?.material instanceof THREE.MeshStandardMaterial) {
        bossPhoto.material.emissiveIntensity = dead ? 0.05 : active ? 0.4 + Math.sin(t * 4) * 0.15 : 0.28;
        bossPhoto.material.opacity = dead ? 0.45 : 1;
      }

      bossLight.intensity = dead ? 0.2 : active ? 1.3 + Math.sin(t * 4) * 0.25 : 0.9;
      // volumetric pulse
      for (const shaft of [volMain, volSide, volSide2]) {
        const m = shaft.material as THREE.MeshBasicMaterial;
        m.opacity = (active ? 0.06 : 0.03) + Math.sin(t * 2.5 + shaft.position.x) * 0.01;
      }
      grade.uniforms.uBoost.value = THREE.MathUtils.lerp(grade.uniforms.uBoost.value, active ? 0.42 : 0, 0.05);
      bloom.strength = active ? 0.55 : 0.32;

      // —— Mage combat animation ——
      for (const m of mageRigs) {
        const root = m.root;
        root.position.y = Math.sin(t * 3.2 + root.position.x) * 0.05;

        const armR = root.getObjectByName("armR") as THREE.Mesh | undefined;
        const armL = root.getObjectByName("armL") as THREE.Mesh | undefined;
        const staff = root.getObjectByName("staff") as THREE.Group | undefined;
        const gem = root.getObjectByName("gem");
        const core = root.getObjectByName("core") as THREE.Mesh | undefined;
        const head = root.getObjectByName("headPhoto") as THREE.Mesh | undefined;

        // attack wind-up
        if (m.attackT > 0) {
          m.attackT = Math.max(0, m.attackT - dt);
          const k = Math.sin((1 - m.attackT / 0.35) * Math.PI);
          if (armR) armR.rotation.x = -k * 1.1;
          if (staff) staff.rotation.x = -k * 0.9;
          root.position.z = 2.65 - k * 0.25;
        } else {
          if (armR) armR.rotation.x = Math.sin(t * 2.5) * 0.15;
          if (armL) armL.rotation.z = 0.25 + Math.sin(t * 2) * 0.1;
          if (staff) staff.rotation.x = Math.sin(t * 2.2) * 0.12;
          root.position.z = 2.65;
        }

        if (gem) {
          gem.rotation.y = t * 2.2;
          gem.rotation.x = t * 1.4;
        }
        if (core?.material instanceof THREE.MeshStandardMaterial) {
          core.material.emissiveIntensity = active ? 1.7 + Math.sin(t * 8) * 0.7 : 0.9;
        }
        if (head?.material instanceof THREE.MeshStandardMaterial) {
          head.material.emissiveIntensity = active ? 0.4 + Math.sin(t * 5) * 0.12 : 0.25;
        }
        m.light.intensity = active ? 1.2 + Math.sin(t * 5) * 0.35 : 0.4;

        const mageVol = root.getObjectByName("mageVol") as THREE.Mesh | undefined;
        if (mageVol?.material instanceof THREE.MeshBasicMaterial) {
          mageVol.material.opacity = active ? 0.06 + Math.sin(t * 4) * 0.02 : 0.02;
        }

        if (active && !dead && now >= m.nextShot) {
          m.attackT = 0.35;
          const from = root.position.clone().add(new THREE.Vector3(0.35, 1.2, -0.2));
          spawnOrb(from, hitTarget, m.color);
          m.nextShot = now + Math.max(150, 780 / Math.max(1, store.battle.totalDps / 25));
        }
      }

      // Particles
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        if (!p.active) {
          dummy.scale.setScalar(0);
          dummy.position.set(0, -25, 0);
          dummy.updateMatrix();
          instanced.setMatrixAt(i, dummy.matrix);
          continue;
        }
        p.life += dt;
        p.pos.addScaledVector(p.vel, dt);
        p.vel.y -= 1.15 * dt;
        if (p.pos.distanceTo(hitTarget) < 0.55) {
          p.active = false;
          spawnBurst(hitTarget, p.color);
          bossHitFlash = 0.25;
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

      if (active) {
        grade.uniforms.uContrast.value = 1.12 + (1 - hp / 100) * 0.18;
        grade.uniforms.uVignette.value = 0.15 + (1 - hp / 100) * 0.1;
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
