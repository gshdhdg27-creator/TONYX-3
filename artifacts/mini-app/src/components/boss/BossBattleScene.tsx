/**
 * BossBattleScene — WebGL mage-vs-boss fight
 * 1) Procedural instancing (spell orbs / sparks)
 * 2) PBR materials (MeshStandardMaterial)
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

const PARTICLE_COUNT = 96;
const HEX = (c: string) => new THREE.Color(c);

const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uContrast: { value: 1.12 },
    uSaturation: { value: 1.18 },
    uVignette: { value: 0.45 },
    uTint: { value: new THREE.Color(0.08, 0.02, 0.14) },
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
      c.rgb *= smoothstep(0.95, 0.25, d * (0.55 + uVignette));
      gl_FragColor = c;
    }
  `,
};

type MagePlane = {
  mesh: THREE.Mesh;
  light: THREE.PointLight;
  id: string;
  color: THREE.Color;
  nextShot: number;
};

export default function BossBattleScene() {
  const mountRef = useRef<HTMLDivElement>(null);
  const { lang } = useLang();
  const bossLevel = useGameStore((s) => s.selectedBossLevel);
  const battleActive = useGameStore((s) => s.battle.active);
  const battleBossLevel = useGameStore((s) => s.battleBossLevel);
  const bossAnimState = useGameStore((s) => s.bossAnimState);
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
    const h = Math.max(el.clientHeight || 240, 200);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a0614, 0.045);

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 80);
    camera.position.set(0, 1.35, 6.2);
    camera.lookAt(0, 1.1, 0);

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
    scene.add(new THREE.AmbientLight(0x6b5cff, 0.35));
    const key = new THREE.DirectionalLight(0xffe6c8, 1.35);
    key.position.set(3.5, 6, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7c3aed, 0.55);
    rim.position.set(-4, 3, -2);
    scene.add(rim);
    const bossLight = new THREE.PointLight(HEX(boss.color), 1.8, 12);
    bossLight.position.set(0, 2.2, 0.5);
    scene.add(bossLight);

    // PBR floor + planar reflection
    const floorGeo = new THREE.CircleGeometry(5.5, 64);
    const reflector = new Reflector(floorGeo, {
      clipBias: 0.003,
      textureWidth: Math.min(1024, w * 2),
      textureHeight: Math.min(1024, h * 2),
      color: 0x1a1028,
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.y = 0;
    scene.add(reflector);

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x2a1848,
      metalness: 0.85,
      roughness: 0.28,
      emissive: HEX(boss.color),
      emissiveIntensity: 0.15,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.35, 64), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    scene.add(ring);

    // Boss billboard (PBR-ish frame + texture)
    const texLoader = new THREE.TextureLoader();
    const bossTex = texLoader.load(BOSS_IMAGES[bossLevel]);
    bossTex.colorSpace = THREE.SRGBColorSpace;
    const bossMat = new THREE.MeshStandardMaterial({
      map: bossTex,
      metalness: 0.2,
      roughness: 0.55,
      emissive: HEX(boss.color),
      emissiveIntensity: bossIsDead ? 0.05 : 0.35,
      transparent: true,
      opacity: bossIsDead ? 0.55 : 1,
    });
    const bossMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), bossMat);
    bossMesh.position.set(0, 1.55, 0);
    bossMesh.castShadow = true;
    scene.add(bossMesh);

    // Soft pedestal under boss
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.1, 0.12, 32),
      new THREE.MeshStandardMaterial({
        color: 0x120a1e,
        metalness: 0.7,
        roughness: 0.35,
        emissive: HEX(boss.color),
        emissiveIntensity: 0.25,
      }),
    );
    pedestal.position.set(0, 0.06, 0);
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    // Mage planes (equipped)
    const magePlanes: MagePlane[] = [];
    const slotIds = equippedSlots.filter(Boolean) as string[];
    const n = Math.min(slotIds.length, 5);
    for (let i = 0; i < n; i++) {
      const mid = slotIds[i];
      const cfg = MAGES.find((m) => m.id === mid);
      if (!cfg) continue;
      const img = cfg.image || "/mages/frost-weaver.jpg";
      const mtex = texLoader.load(img);
      mtex.colorSpace = THREE.SRGBColorSpace;
      const col = HEX(cfg.attackColor || "#a78bfa");
      const mat = new THREE.MeshStandardMaterial({
        map: mtex,
        metalness: 0.25,
        roughness: 0.5,
        emissive: col,
        emissiveIntensity: fightingHere ? 0.55 : 0.2,
        transparent: true,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), mat);
      const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
      mesh.position.set(t * 2.1, 0.7, 2.4);
      mesh.lookAt(0, 1.4, 0);
      scene.add(mesh);
      const light = new THREE.PointLight(col, fightingHere ? 1.2 : 0.35, 4);
      light.position.copy(mesh.position).add(new THREE.Vector3(0, 0.3, 0.2));
      scene.add(light);
      magePlanes.push({
        mesh,
        light,
        id: mid,
        color: col,
        nextShot: performance.now() + 200 + i * 180,
      });
    }

    // Procedural instancing — spell orbs
    const orbGeo = new THREE.SphereGeometry(0.06, 10, 10);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 2.5,
      metalness: 0.1,
      roughness: 0.2,
      transparent: true,
      opacity: 0.95,
    });
    const instanced = new THREE.InstancedMesh(orbGeo, orbMat, PARTICLE_COUNT);
    instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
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
    const colorArr = new Float32Array(PARTICLE_COUNT * 3);
    instanced.instanceColor = new THREE.InstancedBufferAttribute(colorArr, 3);

    function spawnOrb(from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color) {
      const p = particles.find((x) => !x.active);
      if (!p) return;
      p.active = true;
      p.pos.copy(from);
      const dir = to.clone().sub(from).normalize();
      const speed = 3.2 + Math.random() * 1.4;
      p.vel.copy(dir).multiplyScalar(speed);
      p.vel.x += (Math.random() - 0.5) * 0.4;
      p.vel.y += 0.4 + Math.random() * 0.6;
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.35;
      p.scale = 0.7 + Math.random() * 0.8;
      p.color.copy(color);
    }

    function spawnHitBurst(at: THREE.Vector3, color: THREE.Color) {
      for (let i = 0; i < 6; i++) {
        const p = particles.find((x) => !x.active);
        if (!p) break;
        p.active = true;
        p.pos.copy(at);
        p.vel.set(
          (Math.random() - 0.5) * 2.5,
          1 + Math.random() * 2,
          (Math.random() - 0.5) * 2.5,
        );
        p.life = 0;
        p.maxLife = 0.35 + Math.random() * 0.25;
        p.scale = 0.4 + Math.random() * 0.5;
        p.color.copy(color);
      }
    }

    // Post: bloom + color grading
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.85, 0.55, 0.22);
    composer.addPass(bloom);
    const grade = new ShaderPass(ColorGradeShader);
    composer.addPass(grade);

    let raf = 0;
    let last = performance.now();
    const hitTarget = new THREE.Vector3(0, 1.5, 0);

    const onResize = () => {
      if (!el) return;
      const nw = el.clientWidth || 320;
      const nh = Math.max(el.clientHeight || 240, 200);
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
      const dead =
        !!(store.bossRespawnAt[bossLevel] && Date.now() < store.bossRespawnAt[bossLevel]!);
      const hp = store.battle.bossHpPercent;
      const anim = store.bossAnimState;

      // Boss idle / combat motion
      const bob = Math.sin(t * (active ? 3.2 : 1.6)) * (active ? 0.06 : 0.04);
      let shakeX = 0;
      if (active && (anim === "rage" || anim === "roar" || anim === "stomp")) {
        shakeX = Math.sin(t * 28) * 0.05;
      }
      bossMesh.position.x = shakeX;
      bossMesh.position.y = 1.55 + bob;
      const pulse = active ? 1 + Math.sin(t * 6) * 0.02 : 1;
      bossMesh.scale.setScalar(dead ? 0.95 : pulse);
      bossMat.emissiveIntensity = dead ? 0.05 : active ? 0.45 + Math.sin(t * 5) * 0.15 : 0.3;
      bossMat.opacity = dead ? 0.5 : 1;
      bossLight.intensity = dead ? 0.3 : active ? 2.2 + Math.sin(t * 4) * 0.4 : 1.4;
      bossLight.color.lerp(HEX(boss.color), 0.1);

      grade.uniforms.uBoost.value = THREE.MathUtils.lerp(
        grade.uniforms.uBoost.value,
        active ? 0.35 : 0.0,
        0.05,
      );
      bloom.strength = active ? 1.05 : 0.7;

      // Mage attacks — procedural instanced projectiles
      if (active && !dead) {
        for (const m of magePlanes) {
          m.mesh.position.y = 0.7 + Math.sin(t * 3 + m.mesh.position.x) * 0.05;
          (m.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity =
            0.55 + Math.sin(t * 8 + m.mesh.position.x) * 0.2;
          m.light.intensity = 1.0 + Math.sin(t * 6) * 0.3;
          if (now >= m.nextShot) {
            const from = m.mesh.position.clone().add(new THREE.Vector3(0, 0.2, -0.1));
            spawnOrb(from, hitTarget, m.color);
            m.nextShot = now + Math.max(180, 900 / Math.max(1, store.battle.totalDps / 20));
          }
        }
      } else {
        for (const m of magePlanes) {
          m.light.intensity = 0.35;
          (m.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.2;
        }
      }

      // Integrate particles + instancing
      let anyHit = false;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        if (!p.active) {
          dummy.scale.setScalar(0);
          dummy.position.set(0, -10, 0);
          dummy.updateMatrix();
          instanced.setMatrixAt(i, dummy.matrix);
          continue;
        }
        p.life += dt;
        p.pos.addScaledVector(p.vel, dt);
        p.vel.y -= 1.2 * dt;
        if (p.pos.distanceTo(hitTarget) < 0.45 && p.vel.z < 0) {
          anyHit = true;
          p.active = false;
          spawnHitBurst(hitTarget, p.color);
        }
        if (p.life >= p.maxLife || p.pos.y < 0) {
          p.active = false;
        }
        const lifeK = 1 - p.life / p.maxLife;
        dummy.position.copy(p.pos);
        dummy.scale.setScalar(p.scale * lifeK);
        dummy.updateMatrix();
        instanced.setMatrixAt(i, dummy.matrix);
        instanced.setColorAt(i, p.color);
      }
      instanced.instanceMatrix.needsUpdate = true;
      if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;

      if (anyHit && active) {
        bossMesh.position.x += (Math.random() - 0.5) * 0.08;
        bossMat.emissiveIntensity = 0.9;
      }

      // Low HP urgency grading
      if (active) {
        grade.uniforms.uContrast.value = 1.1 + (1 - hp / 100) * 0.15;
        grade.uniforms.uVignette.value = 0.4 + (1 - hp / 100) * 0.25;
      }

      ring.rotation.z = t * 0.15;
      composer.render();
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      composer.dispose();
      renderer.dispose();
      floorGeo.dispose();
      bossMat.dispose();
      orbGeo.dispose();
      orbMat.dispose();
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
