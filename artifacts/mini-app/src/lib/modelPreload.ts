/**
 * Shared model + critical image preload.
 * Starts as soon as the app loads. SplashScreen waits for __preloadReady.
 * BossBattleScene reads from the same modelCache so models appear instantly.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export const modelCache = new Map<string, THREE.Group>();
const gltfLoader = new GLTFLoader();

const MODEL_URLS = [
  "/models/hero_1.glb","/models/hero_2.glb","/models/hero_3.glb","/models/hero_4.glb",
  "/models/hero_5.glb","/models/hero_6.glb","/models/hero_7.glb","/models/hero_8.glb",
  "/models/hero_9.glb","/models/hero_10.glb","/models/hero_11.glb","/models/hero_12.glb",
  "/models/hero_13.glb","/models/hero_14.glb","/models/hero_15.glb",
  "/models/hero_16.glb","/models/hero_17.glb","/models/hero_18.glb","/models/hero_19.glb",
  "/models/hero_20.glb","/models/hero_21.glb","/models/fire_mage.glb",
];

const IMAGE_URLS = [
  "/tonyx-logo.jpg","/toncoin.png","/hero-frame.jpg",
  "/mages/wind-whisperer.jpg","/mages/storm-weaver.jpg","/mages/frost-weaver.jpg",
  "/mages/pyreclastic-arcanist.jpg","/mages/aether-scholar.jpg","/mages/elara-void-weaver.jpg",
  "/mages/aethel-thunderlord.jpg","/mages/korvin-thunderclap.jpg","/mages/kaeleda-void-dancer.jpg",
  "/mages/kalen-inferno-blaze.jpg","/mages/silas-starsinger.jpg","/mages/lyra-cosmic-weaver.jpg",
  "/mages/aethel-abyss-weaver.jpg","/mages/solaris-chronos-shaper.jpg","/mages/lyra-emerald-chronomancer.jpg",
  "/game-cards/arena.svg","/game-cards/coin.svg","/game-cards/crash.svg",
  "/game-cards/mines.svg","/game-cards/plinko.svg","/game-cards/spin.svg","/game-cards/upgrade.svg",
  "/cases/boss_1.jpg","/cases/boss_2.jpg","/cases/boss_3.jpg","/cases/boss_4.jpg","/cases/boss_5.jpg",
];

let started = false;
let loaded = 0;
const total = MODEL_URLS.length + IMAGE_URLS.length;

function updateProgress() {
  loaded++;
  const pct = Math.min(100, Math.round((loaded / total) * 100));
  (window as any).__preloadProgress = pct;
  if (loaded >= total) {
    (window as any).__preloadReady = true;
    (window as any).__modelsReady = true;
  }
}

export function startCriticalPreload() {
  if (started) return;
  started = true;
  (window as any).__preloadProgress = 0;
  (window as any).__preloadReady = false;
  (window as any).__modelsReady = false;

  MODEL_URLS.forEach((url) => {
    if (modelCache.has(url)) {
      updateProgress();
      return;
    }
    gltfLoader.load(
      url,
      (gltf) => {
        modelCache.set(url, gltf.scene);
        updateProgress();
      },
      undefined,
      () => updateProgress() // count errors so we don't hang
    );
  });

  IMAGE_URLS.forEach((url) => {
    const img = new Image();
    img.onload = updateProgress;
    img.onerror = updateProgress;
    img.src = url;
  });
}

export function getCachedModel(url: string): THREE.Group | undefined {
  return modelCache.get(url);
}
