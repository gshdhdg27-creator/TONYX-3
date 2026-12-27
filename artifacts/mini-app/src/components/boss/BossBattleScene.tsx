/**
 * BossBattleScene — photo-accurate characters + cinematic WebGL
 * 1) Procedural instancing (spell orbs / sparks)
 * 2) PBR textures (photo maps on MeshStandardMaterial)
 * 3) Planar reflections (Reflector floor)
 * 4) Emissive bloom (UnrealBloomPass)
 * 5) Color grading (custom ShaderPass)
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

const PARTICLE_COUNT = 128;
const HEX = (c: string) => new THREE.Color(c);

const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uContrast: { value: 1.12 },
    uSaturation: { value: 1.2 },
    uVignette: { value: 0.42 },
    uTint: { value: new THREE.Color(0.06, 0.02, 0.12) },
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
      c.rgb += uTint * 0.35;
      c.rgb += vec3(0.12, 0.04, 0.18) * uBoost;
      float d = distance(vUv, vec2(0.5));
      c.rgb *= smoothstep(0.98, 0.28, d * (0.5 + uVignette));
      gl_FragColor = c;
    }
  `,
};

function pbrMat(opts: {
  map?: THREE.Texture | null;
  color?: number | string;
  metalness?: number;
  roughness?: number;
  emissive?: number | string;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
}) {
  return new THREE.MeshStandardMaterial({
    map: opts.map ?? null,
    color: opts.color ?? 0xffffff,
    metalness: opts.metalness ?? 0.25,
    roughness: opts.roughness ?? 0.5,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  });
}

/** Portrait card: photo (PBR map) + metallic frame + emissive rim */
function createPortrait(
  tex: THREE.Texture,
  w: number,
  h: number,
  accent: string,
  opts?: { dead?: boolean },
): THREE.Group {
  const g = new THREE.Group();
  const dead = !!opts?.dead;

  // Soft shadow plate behind
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.08, h * 1.08),
    pbrMat({
      color: 0x0a0612,
      metalness: 0.6,
      roughness: 0.4,
      emissive: accent,
      emissiveIntensity: dead ? 0.05 : 0.22,
    }),
  );
  back.position.z = -0.04;
  g.add(back);

  // Photo plane — looks like the real character art
  const photo = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    pbrMat({
      map: tex,
      metalness: 0.12,
      roughness: 0.55,
      emissive: accent,
      emissiveIntensity: dead ? 0.04 : 0.28,
      transparent: true,
      opacity: dead ? 0.55 : 1,
    }),
  );
  photo.name = "photo";
  photo.castShadow = true;
  g.add(photo);

  // Metal frame edges (top/bottom/left/right thin boxes)
  const frameMat = pbrMat({
    color: 0x1a1028,
    metalness: 0.9,
    roughness: 0.22,
    emissive: accent,
    emissiveIntensity: dead ? 0.08 : 0.4,
  });
  const t = 0.04;
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + t * 2, t, 0.06), frameMat);
  const bot = new THREE.Mesh(new THREE.BoxGeometry(w + t * 2, t, 0.06), frameMat);
  const left = new THREE.Mesh(new THREE.BoxGeometry(t, h, 0.06), frameMat);
  const right = new THREE.Mesh(new THREE.BoxGeometry(t, h, 0.06), frameMat);
  top.position.set(0, h / 2 + t / 2, 0.02);
  bot.position.set(0, -h / 2 - t / 2, 0.02);
  left.position.set(-w / 2 - t / 2, 0, 0.02);
  right.position.set(w / 2 + t / 2, 0, 0.02);
  g.add(top, bot, left, right);

  // Emissive corner gems
  const gemMat = pbrMat({
    color: 0xffffff,
    metalness: 0.2,
    roughness: 0.2,
    emissive: accent,
    emissiveIntensity: 2.2,
  });
  for (const [x, y] of [
    [-w / 2, h / 2],
    [w / 2, h / 2],
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
  ] as const) {
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), gemMat.clone());
    gem.position.set(x, y, 0.06);
    gem.name = "gem";
    g.add(gem);
  }

  g.userData.accent = accent;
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
    scene.fog = new THREE.FogExp2(0x09050f, 0.038);

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 80);
    camera.position.set(0, 1.85, 6.6);
    camera.lookAt(0, 1.25, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    // Lighting (PBR)
    scene.add(new THREE.AmbientLight(0x6b5cff, 0.34));
    const key = new THREE.DirectionalLight(0xffe6c8, 1.35);
    key.position.set(3.5, 6.5, 4.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x7c3aed, 0.55);
    fill.position.set(-4, 2.5, -2);
    scene.add(fill);
    const bossLight = new THREE.PointLight(HEX(boss.color), 1.9, 12);
    bossLight.position.set(0, 2.2, 0.8);
    scene.add(bossLight);

    // 3) Planar reflections
    const floorGeo = new THREE.CircleGeometry(5.8, 64);
    const reflector = new Reflector(floorGeo, {
      clipBias: 0.003,
      textureWidth: Math.min(1024, w * 2),
      textureHeight: Math.min(1024, h * 2),
      color: 0x120a1e,
    });
    reflector.rotation.x = -Math.PI / 2;
    scene.add(reflector);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.4, 64),
      pbrMat({
        color: 0x2a1848,
        metalness: 0.88,
        roughness: 0.24,
        emissive: boss.color,
        emissiveIntensity: 0.28,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    scene.add(ring);

    // Pedestal under boss portrait
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.15, 0.14, 32),
      pbrMat({
        color: 0x10081c,
        metalness: 0.75,
        roughness: 0.3,
        emissive: boss.color,
        emissiveIntensity: 0.3,
      }),
    );
    pedestal.position.y = 0.07;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const loader = new THREE.TextureLoader();

    // —— Boss photo (exact art) ——
    const bossTex = loader.load(BOSS_IMAGES[bossLevel]);
    bossTex.colorSpace = THREE.SRGBColorSpace;
    bossTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const bossRoot = createPortrait(bossTex, 2.55, 2.55, boss.color, { dead: bossIsDead });
    bossRoot.position.set(0, 1.55, 0);
    scene.add(bossRoot);

    // —— Mage photos (exact art) ——
    const mageRigs: MageRig[] = [];
    const slotIds = equippedSlots.filter(Boolean) as string[];
    const n = Math.min(slotIds.length, 5);
    for (let i = 0; i < n; i++) {
      const mid = slotIds[i];
      const cfg = MAGES.find((m) => m.id === mid);
      if (!cfg) continue;
      const accent = cfg.attackColor || "#a78bfa";
      const url = cfg.image || "/mages/frost-weaver.jpg";
      const mtex = loader.load(url);
      mtex.colorSpace = THREE.SRGBColorSpace;
      mtex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const root = createPortrait(mtex, 0.95, 0.95, accent);
      const tpos = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
      root.position.set(tpos * 2.15, 0.85, 2.5);
      root.lookAt(0, 1.4, 0);
      scene.add(root);
      const light = new THREE.PointLight(HEX(accent), 1.0, 4.2);
      light.position.set(tpos * 2.15, 1.15, 2.35);
      scene.add(light);
      mageRigs.push({
        root,
        color: HEX(accent),
        nextShot: performance.now() + 220 + i * 150,
        light,
      });
    }

    // 1) Procedural instancing — spell orbs
    const orbGeo = new THREE.SphereGeometry(0.065, 10, 10);
    const orbMat = pbrMat({
      color: 0xffffff,
      metalness: 0.15,
      roughness: 0.2,
      emissive: 0xffffff,
      emissiveIntensity: 2.6,
    });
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
    const hitTarget = new THREE.Vector3(0, 1.55, 0.1);

    function spawnOrb(from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color) {
      const p = particles.find((x) => !x.active);
      if (!p) return;
      p.active = true;
      p.pos.copy(from);
      const dir = to.clone().sub(from).normalize();
      p.vel.copy(dir).multiplyScalar(3.5 + Math.random() * 1.4);
      p.vel.x += (Math.random() - 0.5) * 0.35;
      p.vel.y += 0.45 + Math.random() * 0.55;
      p.life = 0;
      p.maxLife = 0.5 + Math.random() * 0.35;
      p.scale = 0.7 + Math.random() * 0.75;
      p.color.copy(color);
    }

    function spawnBurst(at: THREE.Vector3, color: THREE.Color) {
      for (let i = 0; i < 8; i++) {
        const p = particles.find((x) => !x.active);
        if (!p) break;
        p.active = true;
        p.pos.copy(at);
        p.vel.set((Math.random() - 0.5) * 2.8, 1 + Math.random() * 2.2, (Math.random() - 0.5) * 2.8);
        p.life = 0;
        p.maxLife = 0.28 + Math.random() * 0.25;
        p.scale = 0.35 + Math.random() * 0.5;
        p.color.copy(color);
      }
    }

    // 4 + 5) Bloom + color grading
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.9, 0.52, 0.2);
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

      // Boss motion — photo stays recognizable
      const bob = Math.sin(t * (active ? 3.0 : 1.5)) * (active ? 0.05 : 0.03);
      let shake = 0;
      if (active && (anim === "rage" || anim === "roar" || anim === "stomp" || anim === "fire_breath")) {
        shake = Math.sin(t * 28) * 0.06;
      }
      bossRoot.position.x = shake;
      bossRoot.position.y = 1.55 + bob;
      bossRoot.rotation.z = active ? Math.sin(t * 2.2) * 0.03 : 0;
      const pulse = dead ? 0.96 : active ? 1 + Math.sin(t * 5.5) * 0.015 : 1;
      bossRoot.scale.setScalar(pulse);

      const bossPhoto = bossRoot.getObjectByName("photo") as THREE.Mesh | undefined;
      if (bossPhoto?.material instanceof THREE.MeshStandardMaterial) {
        bossPhoto.material.emissiveIntensity = dead ? 0.04 : active ? 0.35 + Math.sin(t * 4) * 0.12 : 0.25;
        bossPhoto.material.opacity = dead ? 0.5 : 1;
      }
      bossRoot.traverse((o) => {
        if (o.name === "gem" && o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
          o.material.emissiveIntensity = dead ? 0.3 : 1.8 + Math.sin(t * 6) * 0.8;
        }
      });

      bossLight.intensity = dead ? 0.3 : active ? 2.3 + Math.sin(t * 4) * 0.45 : 1.5;
      grade.uniforms.uBoost.value = THREE.MathUtils.lerp(grade.uniforms.uBoost.value, active ? 0.38 : 0, 0.05);
      bloom.strength = active ? 1.1 : 0.72;

      // Mages float + cast
      for (const m of mageRigs) {
        m.root.position.y = 0.85 + Math.sin(t * 3.1 + m.root.position.x) * 0.05;
        m.root.rotation.z = Math.sin(t * 2 + m.root.position.x) * 0.04;
        m.root.traverse((o) => {
          if (o.name === "gem" && o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
            o.material.emissiveIntensity = active ? 2.2 + Math.sin(t * 7) * 0.7 : 1.2;
          }
          if (o.name === "photo" && o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
            o.material.emissiveIntensity = active ? 0.4 + Math.sin(t * 5) * 0.12 : 0.22;
          }
        });
        m.light.intensity = active ? 1.15 + Math.sin(t * 5) * 0.3 : 0.45;

        if (active && !dead && now >= m.nextShot) {
          const from = m.root.position.clone().add(new THREE.Vector3(0, 0.2, -0.15));
          spawnOrb(from, hitTarget, m.color);
          m.nextShot = now + Math.max(160, 820 / Math.max(1, store.battle.totalDps / 25));
        }
      }

      // Integrate instanced particles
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
        p.vel.y -= 1.15 * dt;
        if (p.pos.distanceTo(hitTarget) < 0.5) {
          anyHit = true;
          p.active = false;
          spawnBurst(hitTarget, p.color);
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
        bossRoot.position.x += (Math.random() - 0.5) * 0.09;
      }

      if (active) {
        grade.uniforms.uContrast.value = 1.1 + (1 - hp / 100) * 0.16;
        grade.uniforms.uVignette.value = 0.4 + (1 - hp / 100) * 0.26;
      }

      ring.rotation.z = t * 0.14;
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
