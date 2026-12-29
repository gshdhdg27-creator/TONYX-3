/** Temporary restore marker - full file follows in next push */
import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../../store/gameStore";
import { BOSSES } from "../../constants/bosses";
import { useLang } from "../../lib/LanguageContext";
import { bossName } from "../../lib/i18nExtra";

export function areModelsReady() { return (window as any).__modelsReady === true; }

export default function BossBattleScene() {
  const mountRef = useRef(null);
  const { lang } = useLang();
  const selectedLevel = useGameStore((s) => s.selectedBossLevel);
  const battleActive = useGameStore((s) => s.battle.active);
  const battleBossLevel = useGameStore((s) => s.battleBossLevel);
  const bossLevel = (battleActive && battleBossLevel) ? battleBossLevel : selectedLevel;
  const boss = BOSSES[bossLevel];
  const bossHpPercent = useGameStore((s) => s.battle.bossHpPercent);
  const totalDps = useGameStore((s) => s.battle.totalDps);
  const fightingHere = battleActive && battleBossLevel === bossLevel;

  return (
    <div className="boss-arena boss-arena-webgl" style={{ position: "relative" }}>
      <div className="boss-name">{bossName(lang, bossLevel, boss.name)}{fightingHere ? " ⚔️" : ""}</div>
      <div ref={mountRef} className="boss-webgl-mount" style={{ height: 320, minHeight: 320, background: "#1a1a22", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
        Loading arena...
      </div>
      {fightingHere && (
        <div className="boss-fight-hud">
          <span>{Math.round(bossHpPercent)}% HP</span>
          <span>⚔️ {Math.round(totalDps).toLocaleString()} DPS</span>
        </div>
      )}
    </div>
  );
}
