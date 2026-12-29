/**
 * BossBattleScene — 3D photo-accurate mages vs boss, live combat
 * 1) Procedural instancing
 * 2) PBR textures (real character photos)
 * 3) Planar reflections
 * 4) Emissive bloom
 * 5) Color grading
 * 6) Volumetric light
 */
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { useGameStore } from "../../store/gameStore";
import { BOSSES } from "../../constants/bosses";
import { MAGES } from "../../constants/mages";
import { useLang } from "../../lib/LanguageContext";
import { bossName } from "../../lib/i18nExtra";

import { modelCache, getCachedModel, startCriticalPreload } from "../../lib/modelPreload";
startCriticalPreload();
export function areModelsReady() { return (window as any).__modelsReady === true; }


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

const PARTICLE_COUNT = 16;
const HEX = (c: string) => new THREE.Color(c);

const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.1 },
    uVignette: { value: 0.12 },
    uTint: { value: new THREE.Color(0.04, 0.02, 0.0) },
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
  return new THREE.MeshPhysicalMaterial({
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
      metalness: 0,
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
  targetPos: THREE.Vector3;
  walking: boolean;
};

export default function BossBattleScene() {
  const [cinePhase, setCinePhase] = useState(0);
  const mountRef = useRef<HTMLDivElement>(null);
  const { lang } = useLang();
  const selectedLevel = useGameStore((s) => s.selectedBossLevel);
  const battleActive = useGameStore((s) => s.battle.active);
  const battleBossLevel = useGameStore((s) => s.battleBossLevel);
  const bossLevel = (battleActive && battleBossLevel) ? battleBossLevel : selectedLevel;
  const bossRespawnAt = useGameStore((s) => s.bossRespawnAt);
  const equippedSlots = useGameStore((s) => s.equippedSlots);
  const bossHpPercent = useGameStore((s) => s.battle.bossHpPercent);
  const totalDps = useGameStore((s) => s.battle.totalDps);

  const boss = BOSSES[bossLevel];
  const respawnTs = bossRespawnAt[bossLevel];
  const bossIsDead = !!(respawnTs && Date.now() < respawnTs);
  const fightingHere = battleActive && battleBossLevel === bossLevel;

  useEffect(() => {
    const id = setInterval(() => {
      const p = (window as any).__cinePhase ?? 0;
      setCinePhase(p);
    }, 200);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    // Models preloaded into shared cache during splash

    const w = el.clientWidth || 320;
    const h = Math.max(el.clientHeight || 280, 240);

    const scene = new THREE.Scene();
    // Procedural stone texture (PBR-style albedo + roughness variation)
    function makeStoneTexture(size = 512) {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d")!;
      // Base
      ctx.fillStyle = "#b8a078";
      ctx.fillRect(0, 0, size, size);
      // Multi-scale noise blocks
      for (let layer = 0; layer < 3; layer++) {
        const count = 40 + layer * 30;
        const alpha = 0.18 - layer * 0.04;
        for (let i = 0; i < count; i++) {
          const x = Math.random() * size;
          const y = Math.random() * size;
          const w = 15 + Math.random() * (50 - layer * 10);
          const h = 10 + Math.random() * (35 - layer * 8);
          const n = 140 + Math.random() * 50 - layer * 10;
          ctx.fillStyle = `rgba(${n},${n-12},${n-28},${alpha})`;
          ctx.fillRect(x, y, w, h);
        }
      }
      // Mortar grid with offset
      ctx.strokeStyle = "rgba(70,55,40,0.55)";
      ctx.lineWidth = 2;
      const rowH = 32;
      for (let y = 0; y < size; y += rowH) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke();
        const offset = (y / rowH) % 2 === 0 ? 0 : 18;
        for (let x = offset; x < size; x += 42) {
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + rowH); ctx.stroke();
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 2.5);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    }
    const stoneMap = makeStoneTexture();

    scene.background = new THREE.Color(0xf0e6d0);
    scene.fog = new THREE.FogExp2(0xe8dcc8, 0.008);

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 50);
    camera.position.set(0, 3.5, 20.0);
    camera.lookAt(0, 2.0, 10.0);

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 1.2));
    const key = new THREE.DirectionalLight(0xfff8f0, 1.8);
    key.position.set(4, 16, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xe8f0ff, 0.7);
    fill.position.set(-8, 10, 4);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffe0c0, 0.9);
    rim.position.set(0, 6, -6);
    scene.add(rim);

    const bossLight = new THREE.PointLight(HEX(boss.color), 4.5, 14);
    bossLight.position.set(0, 2.6, 1.0);
    scene.add(bossLight);

    // ── Bright Coliseum floor ──
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(7.5, 64),
      new THREE.MeshPhysicalMaterial({
        map: stoneMap,
        color: 0xffffff,
        metalness: 0,
        roughness: 0.72, clearcoat: 0.12, clearcoatRoughness: 0.5, specularIntensity: 0.7,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Arena ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(5.2, 5.5, 64),
      new THREE.MeshPhysicalMaterial({
        color: 0xc9a227,
        metalness: 0.4,
        roughness: 0.45,
        emissive: 0x6a5010,
        emissiveIntensity: 0.15,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    scene.add(ring);

    // Outer wall (light stone coliseum)
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(12, 12, 5.5, 64, 1, true),
      new THREE.MeshPhysicalMaterial({
        map: stoneMap, color: 0xffffff,
        metalness: 0,
        roughness: 0.8,
        side: THREE.DoubleSide,
      }),
    );
    wall.position.y = 2.5;
    wall.receiveShadow = true;
    scene.add(wall);

    // Pillars
    const pillarMat = new THREE.MeshPhysicalMaterial({ color: 0xb8a888, roughness: 0.65 });
    for (let i = 0; i < 8; i++) {
      const a =  (i / 8) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 4.2, 8), pillarMat);
      p.position.set(Math.sin(a) * 11.5, 1.6, Math.cos(a) * 11.5);
      p.castShadow = false;
      scene.add(p);
      if (i % 2 === 0) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.08, 8, 12, Math.PI), pillarMat);
        arch.position.set(Math.sin(a) * 11.5, 3.4, Math.cos(a) * 11.5);
        arch.rotation.y = a;
        scene.add(arch);
      }
    }

    
    // Arched gate opening (ExtrudeGeometry)
    const gateShape = new THREE.Shape();
    gateShape.moveTo(-1.8, 0);
    gateShape.lineTo(-1.8, 2.2);
    gateShape.absarc(0, 2.2, 1.8, Math.PI, 0, false);
    gateShape.lineTo(1.8, 0);
    gateShape.lineTo(-1.8, 0);
    const gateGeo = new THREE.ExtrudeGeometry(gateShape, { depth: 0.4, bevelEnabled: false });
    const gateMesh = new THREE.Mesh(gateGeo, new THREE.MeshPhysicalMaterial({ color: 0x8a7050, roughness: 0.7 }));
    gateMesh.position.set(0, 0, 10.8);
    scene.add(gateMesh);

    // Gate frame + doors
    const frameMat = new THREE.MeshPhysicalMaterial({ color: 0x8a7048, roughness: 0.6 });
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.6, 0.3), frameMat);
    frameL.position.set(-1.9, 1.5, 12.5);
    scene.add(frameL);
    const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.6, 0.3), frameMat);
    frameR.position.set(1.9, 1.5, 12.5);
    scene.add(frameR);
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 0.3), frameMat);
    frameTop.position.set(0, 4.2, 12.5);
    scene.add(frameTop);
    const interior = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 4.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
    interior.position.set(0, 2.2, 12.0);
    scene.add(interior);

    // Double doors that open to both sides
    const doorMat = new THREE.MeshPhysicalMaterial({
      color: 0x5a3820,
      metalness: 0.15,
      roughness: 0.65,
      clearcoat: 0.1,
    });
    const bandMat = new THREE.MeshPhysicalMaterial({ color: 0x2a2a2a, metalness: 0.8, roughness: 0.3 });
    
    // Left door (hinge on left)
    const leftPivot = new THREE.Group();
    leftPivot.position.set(-2.1, 0, 12.8);
    scene.add(leftPivot);
    const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.8, 0.3), doorMat);
    leftDoor.position.set(1.0, 1.9, 0);
    leftPivot.add(leftDoor);
    for (let by = 0.8; by <= 3.0; by += 1.1) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.32), bandMat);
      band.position.set(1.0, by, 0);
      leftPivot.add(band);
    }
    
    // Right door (hinge on right)
    const rightPivot = new THREE.Group();
    rightPivot.position.set(2.1, 0, 12.8);
    scene.add(rightPivot);
    const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.8, 0.3), doorMat);
    rightDoor.position.set(-1.0, 1.9, 0);
    rightPivot.add(rightDoor);
    for (let by = 0.8; by <= 3.0; by += 1.1) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.32), bandMat);
      band.position.set(-1.0, by, 0);
      rightPivot.add(band);
    }

    const loader = new THREE.TextureLoader();
    const gltfLoader = new GLTFLoader();
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const BOSS_MODELS: Record<number, string> = {
      1: "/models/hero_16.glb",
      2: "/models/hero_17.glb",
      3: "/models/hero_18.glb",
      4: "/models/hero_19.glb",
      5: "/models/hero_20.glb",
    };

    const MAGE_MODELS: Record<string, string> = {
      "wind-whisperer": "/models/hero_1.glb",
      "storm-weaver": "/models/hero_2.glb",
      "frost-weaver": "/models/hero_3.glb",
      "pyreclastic-arcanist": "/models/hero_4.glb",
      "aether-scholar": "/models/hero_5.glb",
      "elara-void-weaver": "/models/hero_6.glb",
      "aethel-thunderlord": "/models/hero_7.glb",
      "korvin-thunderclap": "/models/hero_8.glb",
      "kaeleda-void-dancer": "/models/hero_9.glb",
      "kalen-inferno-blaze": "/models/hero_10.glb",
      "silas-starsinger": "/models/hero_11.glb",
      "lyra-cosmic-weaver": "/models/hero_12.glb",
      "aethel-abyss-weaver": "/models/hero_13.glb",
      "solaris-chronos-shaper": "/models/hero_14.glb",
      "lyra-emerald-chronomancer": "/models/hero_15.glb",
    };

    // Boss model — stands at the far side, facing the gate
    const bossModelPath = BOSS_MODELS[bossLevel] || "/models/hero_16.glb";
    const placeBoss = (src: THREE.Object3D) => {
      const model = src.clone(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z);
      const targetH = 3.2;
      model.scale.setScalar(targetH / maxDim);
      box.setFromObject(model);
      const center = new THREE.Vector3();
      box.getCenter(center);
      model.position.sub(center);
      model.position.y += (size.y * (targetH / maxDim)) * 0.5;
      model.position.set(0, model.position.y, -3.2);
      model.rotation.y = Math.PI;
      model.name = "bossModel";
      model.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          const mesh = c as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });
      scene.add(model);
    };
    (window as any).__currentBossModel = bossLevel;
    if (modelCache.has(bossModelPath)) {
      placeBoss(modelCache.get(bossModelPath)!);
    } else {
      gltfLoader.load(bossModelPath, (gltf) => {
        modelCache.set(bossModelPath, gltf.scene);
        placeBoss(gltf.scene);
      });
    }

    // Mages — start outside the gate, walk in when battle starts
    const mageRigs: MageRig[] = [];
    const slotIds = equippedSlots.filter(Boolean) as string[];
    const n = Math.min(slotIds.length, 5);

    for (let i = 0; i < n; i++) {
      const mid = slotIds[i];
      const cfg = MAGES.find((m) => m.id === mid);
      if (!cfg) continue;
      const accent = cfg.attackColor || "#ff6b35";

      // Spread across the gate entrance
      const spread = (i - (n - 1) / 2) * 1.15;
      const startX = spread;
      const startZ = 14.5; // outside the bigger coliseum
      const targetX = spread * 0.7;
      const targetZ = 0.6; // inside, facing boss

      const root = new THREE.Group();
      root.position.set(startX, 0, startZ);
      root.lookAt(0, 1.0, -3);
      // Visible placeholder so heroes are seen even before model loads
      const ph = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.25, 0.8, 4, 8),
        new THREE.MeshBasicMaterial({ color: 0x60a5fa })
      );
      ph.position.y = 0.9;
      ph.name = "placeholder";
      root.add(ph);
      scene.add(root);

      const modelPath = MAGE_MODELS[mid] || "/models/hero_1.glb";
      const placeMage = (src: THREE.Object3D) => {
        const model = src.clone(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z);
        const targetH = 1.8;
        model.scale.setScalar(targetH / maxDim);
        box.setFromObject(model);
        const center = new THREE.Vector3();
        box.getCenter(center);
        model.position.sub(center);
        model.position.y += (size.y * (targetH / maxDim)) * 0.5;
        model.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            const mesh = c as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
          }
        });
        root.add(model);
      };
      if (modelCache.has(modelPath)) {
        placeMage(modelCache.get(modelPath)!);
      } else {
        gltfLoader.load(modelPath, (gltf) => {
          modelCache.set(modelPath, gltf.scene);
          placeMage(gltf.scene);
        });
      }

      const light = new THREE.PointLight(HEX(accent), 2.4, 8);
      light.position.set(startX, 1.4, startZ);
      scene.add(light);

      mageRigs.push({
        root,
        color: HEX(accent),
        nextShot: performance.now() + 1200 + i * 280,
        attackT: 0,
        light,
        targetPos: new THREE.Vector3(targetX, 0, targetZ),
        walking: false,
      });
    }

    // 1) Procedural instancing
    const orbGeo = new THREE.SphereGeometry(0.06, 10, 10);
    const orbMat = pbr({
      color: 0xffffff,
      metalness: 0,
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
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.08, 0.4, 0.85);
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
    setTimeout(() => { onResize(); }, 300);

    let cinematicPhase = 0; // 0=outside, 1=gates+enter, 2=boss reveal, 3=side view, 4=fight
    let phaseTime = 0;

    // Always start from outside. Intro plays when battle becomes active.
    const initialActive = false;
    camera.position.set(0, 4.0, 22.0);
    camera.lookAt(0, 1.5, 12.0);

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;

      const store = useGameStore.getState();
      const currentBoss = (store.battle.active && store.battleBossLevel) ? store.battleBossLevel : bossLevel;
      const active = store.battle.active && store.battleBossLevel === currentBoss;
      
      // Swap boss model if the active boss changed (without remounting the scene)
      if ((window as any).__currentBossModel !== currentBoss) {
        (window as any).__currentBossModel = currentBoss;
        // Remove old boss
        const oldBoss = scene.getObjectByName("bossModel");
        if (oldBoss) scene.remove(oldBoss);
        const path = BOSS_MODELS[currentBoss] || "/models/hero_16.glb";
        const place = (src: THREE.Object3D) => {
          const model = src.clone(true);
          model.name = "bossModel";
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          box.getSize(size);
          const maxDim = Math.max(size.x, size.y, size.z);
          const targetH = 3.2;
          model.scale.setScalar(targetH / maxDim);
          box.setFromObject(model);
          const center = new THREE.Vector3();
          box.getCenter(center);
          model.position.sub(center);
          model.position.y += (size.y * (targetH / maxDim)) * 0.5;
          model.position.set(0, model.position.y, -3.2);
          model.rotation.y = Math.PI;
          scene.add(model);
        };
        if (modelCache.has(path)) place(modelCache.get(path)!);
        else gltfLoader.load(path, (g) => { modelCache.set(path, g.scene); place(g.scene); });
      }
      const dead = !!(store.bossRespawnAt[bossLevel] && Date.now() < store.bossRespawnAt[bossLevel]!);

      // Cinematic phases
      if (active && cinematicPhase === 0) {
        cinematicPhase = 1;
        phaseTime = 0;
        // Reset heroes to outside so they walk in
        mageRigs.forEach((m) => {
          m.root.position.z = 14.5;
          m.walking = false;
        });
      }
      if (!active) { cinematicPhase = 0; phaseTime = 0; (window as any).__cinematicDone = false; }
      phaseTime += dt;
      (window as any).__cinePhase = cinematicPhase;

      // Gate open (smooth)
      const doorOpen = (cinematicPhase >= 1) ? Math.PI * 0.95 : 0;
      leftPivot.rotation.y = THREE.MathUtils.lerp(leftPivot.rotation.y, -doorOpen, 0.12);
      rightPivot.rotation.y = THREE.MathUtils.lerp(rightPivot.rotation.y, doorOpen, 0.12);
      const mat = interior.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.lerp(mat.opacity, (cinematicPhase >= 1 || initialActive) ? 1 : 0.3, 0.06);

      // Camera sequence
      if (cinematicPhase === 0) {
        // Outside, behind heroes, looking at closed gate
        camera.position.lerp(new THREE.Vector3(0, 3.2, 18.5), 0.08);
        camera.lookAt(0, 1.8, 11.5);
      } else if (cinematicPhase === 1) {
        // Gates open, follow heroes as they walk in
        const followZ = THREE.MathUtils.lerp(16.5, 6.0, Math.min(1, phaseTime / 2.8));
        camera.position.lerp(new THREE.Vector3(0, 2.6, followZ), 0.15);
        camera.lookAt(0, 1.4, followZ - 6);
        // Wait until heroes have had time to enter
        if (phaseTime > 4.5) { cinematicPhase = 2; phaseTime = 0; }
      } else if (cinematicPhase === 2) {
        // Reveal the boss: camera looks at the boss
        camera.position.lerp(new THREE.Vector3(0, 2.8, 4.5), 0.07);
        camera.lookAt(0, 1.6, -3.2);
        if (phaseTime > 1.6) { cinematicPhase = 3; phaseTime = 0; }
      } else if (cinematicPhase === 3) {
        // Move to side view of the heroes
        camera.position.lerp(new THREE.Vector3(-4.5, 2.4, 1.5), 0.06);
        camera.lookAt(0.6, 1.2, -1.0);
        if (phaseTime > 1.2) { cinematicPhase = 4; phaseTime = 0; (window as any).__cinematicDone = true; }
      } else {
        // Fight view: side, heroes left, boss right
        camera.position.lerp(new THREE.Vector3(-4.2, 2.3, 1.8), 0.04);
        camera.lookAt(0.8, 1.2, -0.5);
      }

      // No flash — keep the screen clear
      grade.uniforms.uBoost.value = 0;
      grade.uniforms.uTint.value.set(0.04, 0.02, 0);

      // —— Mage combat animation (sequential entry) ——
      mageRigs.forEach((m, idx) => {
        const root = m.root;
        const entryDelay = idx * 0.45;

        // Sequential walk in during phase 1
        if (cinematicPhase >= 1 && phaseTime > entryDelay * 0.3 && !m.walking && root.position.distanceTo(m.targetPos) > 0.25) {
          m.walking = true;
        }
        if (m.walking) {
          const dist = root.position.distanceTo(m.targetPos);
          if (dist > 0.12) {
            const dir = m.targetPos.clone().sub(root.position).normalize();
            root.position.addScaledVector(dir, 3.5 * dt);
            root.lookAt(0, 1.0, -3);
            root.position.y = Math.abs(Math.sin(t * 9 + idx)) * 0.05;
          } else {
            m.walking = false;
            root.position.copy(m.targetPos);
            root.lookAt(0, 1.0, -3);
          }
        } else if (cinematicPhase === 0) {
          root.position.y = Math.sin(t * 1.4 + idx) * 0.025;
        }

        if (!m.walking && active && !dead && cinematicPhase >= 4) {
          root.position.y = Math.sin(t * 2.6 + root.position.x * 0.4) * 0.035;

          if (m.attackT > 0) {
            m.attackT = Math.max(0, m.attackT - dt);
            const k = Math.sin((1 - m.attackT / 0.28) * Math.PI);
            root.position.z -= k * 0.12;
          }

          if (now >= m.nextShot) {
            m.attackT = 0.28;
            const from = root.position.clone().add(new THREE.Vector3(0, 1.05, -0.05));
            spawnOrb(from, hitTarget, m.color);
            m.nextShot = now + Math.max(200, 850 / Math.max(1, store.battle.totalDps / 22));
          }
        }

        m.light.intensity = active ? 2.8 + Math.sin(t * 4) * 0.4 : 0.7;
      });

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
        const hp = store.battle.bossHpPercent ?? 100;
        grade.uniforms.uContrast.value = 1.12 + (1 - hp / 100) * 0.18;
        grade.uniforms.uVignette.value = 0.15 + (1 - hp / 100) * 0.1;
      }

      ring.rotation.z = t * 0.12;
      renderer.render(scene, camera); // fallback, skip composer for now
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      composer.dispose();
      renderer.dispose();
      orbGeo.dispose();
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [equippedSlots.join("|")]); // do not remount on bossLevel change

  return (
    <div className="boss-arena boss-arena-webgl" style={{ position: "relative" }}>
      <div style={{ position: "absolute", top: 40, left: "50%", transform: "translateX(-50%)", zIndex: 100, background: "#dc2626", color: "#fff", fontSize: 16, fontWeight: 900, padding: "8px 16px", borderRadius: 10, pointerEvents: "none" }}>
        {cinePhase===0?"ОЖИДАНИЕ":cinePhase===1?"ДВЕРИ + ВХОД":cinePhase===2?"БОСС":cinePhase===3?"КАМЕРА":"БОЙ"}
      </div>
      <div className="boss-name" style={bossIsDead ? { color: "#f87171", opacity: 0.7 } : undefined}>
        {bossName(lang, bossLevel, boss.name)}
        {bossIsDead ? " 💀" : fightingHere ? " ⚔️" : ""}
      </div>
      <div ref={mountRef} className="boss-webgl-mount" style={{ height: 320, minHeight: 320, background: "#1a1a22" }} />
      {fightingHere && (
        <div className="boss-fight-hud">
          <span>{Math.round(bossHpPercent)}% HP</span>
          <span>⚔️ {Math.round(totalDps).toLocaleString()} DPS</span>
        </div>
      )}
    </div>
  );
}
