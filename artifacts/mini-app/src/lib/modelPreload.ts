/**
 * Fast preload: critical images only at startup.
 * GLB models load on demand when a battle starts (see ensureModel).
 * Splash waits for __preloadReady — keeps startup light on mobile.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export const modelCache = new Map<string, THREE.Group>();
const gltfLoader = new GLTFLoader();
const inflight = new Map<string, Promise<THREE.Group | null>>();

/** Optional warm models (small set). Empty = fastest splash. */
const CRITICAL_MODELS: string[] = [
  // Intentionally empty — battle loads only needed GLBs
];

const IMAGE_URLS = [
  "/tonyx-logo.jpg",
  "/toncoin.png",
  "/hero-frame.jpg",
  "/cases/boss_1.jpg",
  "/cases/boss_2.jpg",
  "/cases/boss_3.jpg",
  "/cases/boss_4.jpg",
  "/cases/boss_5.jpg",
  "/mages/wind-whisperer.jpg",
  "/mages/storm-weaver.jpg",
  "/mages/frost-weaver.jpg",
  "/game-cards/arena.svg",
  "/game-cards/coin.svg",
  "/game-cards/crash.svg",
  "/game-cards/mines.svg",
  "/game-cards/plinko.svg",
  "/game-cards/spin.svg",
  "/game-cards/upgrade.svg",
];

let started = false;
let loaded = 0;
let total = 0;

function updateProgress() {
  loaded++;
  const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 100;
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

  total = CRITICAL_MODELS.length + IMAGE_URLS.length;
  if (total === 0) {
    (window as any).__preloadProgress = 100;
    (window as any).__preloadReady = true;
    (window as any).__modelsReady = true;
    return;
  }

  CRITICAL_MODELS.forEach((url) => {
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
      () => updateProgress()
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

/** Load one GLB into cache (deduped). Safe to call from battle scene. */
export function ensureModel(url: string): Promise<THREE.Group | null> {
  const hit = modelCache.get(url);
  if (hit) return Promise.resolve(hit);
  const pending = inflight.get(url);
  if (pending) return pending;
  const p = new Promise<THREE.Group | null>((resolve) => {
    gltfLoader.load(
      url,
      (gltf) => {
        modelCache.set(url, gltf.scene);
        inflight.delete(url);
        resolve(gltf.scene);
      },
      undefined,
      () => {
        inflight.delete(url);
        resolve(null);
      }
    );
  });
  inflight.set(url, p);
  return p;
}

/** Warm a list of models in background (e.g. equipped mages + current boss). */
export function preloadModels(urls: string[]): void {
  for (const url of urls) {
    if (!url || modelCache.has(url)) continue;
    void ensureModel(url);
  }
}
