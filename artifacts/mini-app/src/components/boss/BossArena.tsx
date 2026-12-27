/**
 * BossArena — video fight:
 * - loop battle video while boss is alive / fight active
 * - play death video once when boss dies
 */
import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../../store/gameStore";
import { BOSSES } from "../../constants/bosses";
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

const FIGHT_LOOP = "/battle/boss_fight_loop.mp4";
const DEATH_CLIP = "/battle/boss_death.mp4";

export default function BossArena() {
  const { lang } = useLang();
  const bossLevel = useGameStore((s) => s.selectedBossLevel);
  const battleActive = useGameStore((s) => s.battle.active);
  const battleBossLevel = useGameStore((s) => s.battleBossLevel);
  const bossRespawnAt = useGameStore((s) => s.bossRespawnAt);
  const bossHpPercent = useGameStore((s) => s.battle.bossHpPercent);

  const boss = BOSSES[bossLevel];
  const respawnTs = bossRespawnAt[bossLevel];
  const bossIsDead = !!(respawnTs && Date.now() < respawnTs);
  const fightingHere = battleActive && battleBossLevel === bossLevel;

  const videoRef = useRef<HTMLVideoElement>(null);
  const [mode, setMode] = useState<"idle" | "fight" | "death">("idle");
  const prevDead = useRef(bossIsDead);

  // Detect transition alive -> dead → play death once
  useEffect(() => {
    if (!prevDead.current && bossIsDead) {
      setMode("death");
    } else if (bossIsDead) {
      setMode("death");
    } else if (fightingHere) {
      setMode("fight");
    } else {
      setMode("idle");
    }
    prevDead.current = bossIsDead;
  }, [bossIsDead, fightingHere, bossLevel]);

  // When HP hits 0 during fight, switch to death
  useEffect(() => {
    if (fightingHere && bossHpPercent <= 0.5) {
      setMode("death");
    }
  }, [fightingHere, bossHpPercent]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (mode === "fight") {
      v.src = FIGHT_LOOP;
      v.loop = true;
      v.currentTime = 0;
      void v.play().catch(() => {});
    } else if (mode === "death") {
      v.src = DEATH_CLIP;
      v.loop = false;
      v.currentTime = 0;
      void v.play().catch(() => {});
    } else {
      v.pause();
      v.removeAttribute("src");
      v.load();
    }
  }, [mode, bossLevel]);

  return (
    <div className="boss-arena boss-arena-video">
      <div className="boss-name" style={bossIsDead ? { color: "#f87171", opacity: 0.75 } : undefined}>
        {bossName(lang, bossLevel, boss.name)}
        {bossIsDead ? " 💀" : fightingHere ? " ⚔️" : ""}
      </div>

      <div className="boss-video-wrap">
        {(mode === "fight" || mode === "death") && (
          <video
            ref={videoRef}
            className="boss-video"
            playsInline
            muted
            autoPlay
            poster={BOSS_IMAGES[bossLevel]}
          />
        )}

        {mode === "idle" && (
          <img
            className="boss-img"
            src={BOSS_IMAGES[bossLevel]}
            alt={bossName(lang, bossLevel, boss.name)}
            style={{
              filter: `drop-shadow(0 0 28px ${boss.color}aa)`,
            }}
          />
        )}

        {mode === "death" && (
          <div className="boss-death-banner">🏆 Victory</div>
        )}
      </div>
    </div>
  );
}
