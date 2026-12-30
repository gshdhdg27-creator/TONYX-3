import { tr } from "../lib/tr";
import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../store/gameStore";
import { getMageDps } from "../constants/mages";
import { BOSSES, BOSS_REVIVE_COST } from "../constants/bosses";
import { BOOST_CONFIG } from "../lib/liveGameConfig";
import { showRewardedAd } from "../lib/adsgram";
import BossArena from "./boss/BossArena";
import HpBar from "./ui/HpBar";
import MageSlot from "./ui/MageSlot";
import BoostModal from "./BoostModal";
import { useLang } from "../lib/LanguageContext";
import { bossName, ui } from "../lib/i18nExtra";

/** Format seconds → "01:23" / "02:30:45" / "3д 02:30:15" */
function formatTimeLeft(sec: number): string {
  if (!isFinite(sec) || sec <= 0) return "00:00";
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (d > 0) return `${d}д ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  if (h > 0) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function HomeScreen() {
  const { lang } = useLang();
  const u = ui(lang);
  const selectedLevel = useGameStore((s) => s.selectedBossLevel);
  const battleBossLevel = useGameStore((s) => s.battleBossLevel);
  const battleActive = useGameStore((s) => s.battle.active);
  const bossLevel = (battleActive && battleBossLevel) ? battleBossLevel : selectedLevel;
  const bossRespawnAt    = useGameStore((s) => s.bossRespawnAt);
  const reviveAdProgress = useGameStore((s) => s.reviveAdProgress);
  const ownedMages       = useGameStore((s) => s.ownedMages);
  const equippedSlots    = useGameStore((s) => s.equippedSlots);
  const boost            = useGameStore((s) => s.boost);
  const balances         = useGameStore((s) => s.balances);
  const startBattle      = useGameStore((s) => s.startBattle);
  const bossHpPercent    = useGameStore((s) => s.battle.bossHpPercent);
  const battleTotalDps   = useGameStore((s) => s.battle.totalDps);
  const setView          = useGameStore((s) => s.setView);
  const clickSlot        = useGameStore((s) => s.clickSlot);
  const reviveBossWithTon  = useGameStore((s) => s.reviveBossWithTon);
  const watchAdForRevive   = useGameStore((s) => s.watchAdForRevive);

  const boss     = BOSSES[bossLevel];
  const canStart = equippedSlots.some(Boolean);
  const slots    = equippedSlots.map((id) =>
    id ? (ownedMages.find((m) => m.id === id) ?? null) : null
  );

  const adBoostActive  = !!(boost.boostExpiresAt && Date.now() < boost.boostExpiresAt);
  const tonBoostActive = !!(boost.tonBoostExpiresAt && Date.now() < boost.tonBoostExpiresAt);
  const adMult = adBoostActive ? (boost.dpsMultiplier ?? 1) : 1;
  const tonMult = tonBoostActive ? (boost.tonBoostMultiplier ?? 1) : 1;
  const speedMult = boost.speedMultiplier ?? 1;

  const rawDisplayDps = slots
    .filter((m): m is NonNullable<typeof m> => !!m)
    .reduce((sum, m) => sum + getMageDps(m), 0);
  const displayDps = (rawDisplayDps * adMult * tonMult * speedMult).toFixed(1);

  const remainingHp   = boss.maxHp * (bossHpPercent / 100);
  const secondsToKill = battleTotalDps > 0 ? remainingHp / battleTotalDps : Infinity;

  const [, setTick] = useState(0);
  useEffect(() => {
    // Only update once per second — 100ms was causing constant re-renders and lag
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const [showBoostModal, setShowBoostModal] = useState(false);
  const [adReviveLoading, setAdReviveLoading] = useState(false);
  const bodySnapshotRef = useRef<Set<Element>>(new Set());
  void bodySnapshotRef;

  const boostLabel = (() => {
    const mult2 = 1 + BOOST_CONFIG.tonBoostPct2 / 100;
    const mult1 = 1 + BOOST_CONFIG.tonBoostPct1 / 100;
    if (tonBoostActive && tonMult >= mult2) return `+${BOOST_CONFIG.tonBoostPct2}% BOOST`;
    if (tonBoostActive && tonMult >= mult1) return `+${BOOST_CONFIG.tonBoostPct1}% BOOST`;
    if (adBoostActive) return `+${BOOST_CONFIG.adBoostPct}% BOOST`;
    return null;
  })();

  const respawnTimestamp = bossRespawnAt[bossLevel];
  const bossIsDead       = !!(respawnTimestamp && Date.now() < respawnTimestamp);
  const respawnSecsLeft  = bossIsDead ? Math.max(0, ((respawnTimestamp ?? 0) - Date.now()) / 1000) : 0;
  const reviveCost       = BOSS_REVIVE_COST[bossLevel];
  const adsWatched       = reviveAdProgress[bossLevel] ?? 0;
  const adsNeeded        = reviveCost.ads ?? 0;
  const canAffordTon     = balances.ton >= reviveCost.ton;

  const battleIsOnOtherBoss = battleActive && battleBossLevel !== null && bossLevel !== battleBossLevel;
  const battleIsHere        = battleActive && battleBossLevel === bossLevel;

  const handleAdRevive = () => {
    if (adReviveLoading) return;
    setAdReviveLoading(true);
    showRewardedAd({
      onReward: () => { watchAdForRevive(bossLevel); setAdReviveLoading(false); },
      onError:  () => setAdReviveLoading(false),
      onSkip:   () => setAdReviveLoading(false),
    });
  };

  return (
    <>
      <div className="game-root">
        {/* 3D scene only during active battle — static art on select screen (fast open, less lag) */}
        {battleActive ? (
          <BossArena />
        ) : (
          <div
            style={{
              height: 220,
              margin: "0 12px",
              borderRadius: 16,
              overflow: "hidden",
              background: "linear-gradient(180deg,#1a1030 0%,#0a0612 100%)",
              border: "1px solid rgba(255,255,255,0.08)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <img
              src={`/cases/boss_${bossLevel}.jpg`}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover", opacity: 0.92 }}
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          </div>
        )}

        <div style={{ padding: "4px 16px 2px" }}>
          <HpBar
            hp={bossIsDead ? 0 : battleIsHere ? ((window as any).__cinematicDone ? bossHpPercent : 100) : 100}
            maxHp={boss.maxHp}
            bossName={bossName(lang, bossLevel, boss.name)}
          />
        </div>

        <div className="dps-display">
          ⚔️ <span>{displayDps}</span> {u.bosses.dpsPerSec}
          {boostLabel && (
            <span className="tag tag-boost" style={{ marginLeft: 8 }}>{boostLabel}</span>
          )}
        </div>

        <div className="mage-slots">
          {slots.map((mage, i) => (
            <MageSlot
              key={mage ? mage.id : `empty-${i}`}
              mage={mage}
              isEmpty={!mage}
              slotIndex={i}
              onClick={clickSlot}
            />
          ))}
        </div>

        {!adBoostActive && !tonBoostActive && (
          <div style={{ padding: "2px 16px 4px", fontSize: 11, color: "var(--game-text3)", textAlign: "center" }}>
            {`📺 ${u.bosses.adsBoost(boost.adWatchedCount, 10)}`}
          </div>
        )}

        {bossIsDead ? (
          <div className="action-panel">
            <div style={{
              background: "rgba(100,0,0,0.22)",
              border: "1px solid rgba(180,40,40,0.35)",
              borderRadius: 16, padding: "14px",
              marginBottom: 6,
            }}>
              <div style={{ textAlign: "center", marginBottom: 10 }}>
                <div style={{ fontSize: 28, marginBottom: 4 }}>💀</div>
                <div style={{ fontSize: 14, fontWeight: 900, color: "#f87171", marginBottom: 2 }}>
                  {u.bosses.dead(bossName(lang, bossLevel, boss.name))}
                </div>
                <div style={{ fontSize: 12, color: "rgba(248,113,113,0.65)" }}>
                  {u.bosses.reviveIn}&nbsp;
                  <span style={{ fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
                    {formatTimeLeft(respawnSecsLeft)}
                  </span>
                </div>
              </div>

              <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center", marginBottom: 8 }}>
                {u.bosses.orReviveNow}
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  onClick={() => reviveBossWithTon(bossLevel)}
                  disabled={!canAffordTon}
                  style={{
                    flex: 1, padding: "11px 0", borderRadius: 12, border: "none",
                    cursor: canAffordTon ? "pointer" : "not-allowed",
                    background: canAffordTon
                      ? "linear-gradient(135deg,#0ea5e9,#0369a1)"
                      : "rgba(255,255,255,0.05)",
                    color: canAffordTon ? "#fff" : "#374151",
                    fontSize: 13, fontWeight: 800,
                    boxShadow: canAffordTon ? "0 2px 12px rgba(14,165,233,0.35)" : "none",
                  }}
                >
                  💎 {reviveCost.ton} TON
                </button>

                {reviveCost.ads !== null && (
                  <button
                    onClick={handleAdRevive}
                    disabled={adReviveLoading}
                    style={{
                      flex: 1, padding: "11px 0", borderRadius: 12, border: "none",
                      cursor: adReviveLoading ? "wait" : "pointer",
                      background: adReviveLoading
                        ? "rgba(124,58,237,0.4)"
                        : "linear-gradient(135deg,#7c3aed,#4c1d95)",
                      color: "#fff", fontSize: 12, fontWeight: 800,
                      boxShadow: "0 2px 12px rgba(124,58,237,0.35)",
                    }}
                  >
                    {adReviveLoading
                      ? u.bosses.loading
                      : `📺 ${adsWatched}/${adsNeeded}`}
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="action-panel">
            <div className="action-row">
              <button
                className="btn btn-primary"
                style={{ flex: 2 }}
                onClick={!battleActive && canStart ? startBattle : undefined}
                disabled={!canStart || battleActive}
              >
                {battleIsOnOtherBoss
                  ? u.bosses.fightRunning
                  : battleIsHere
                  ? `⚔️ ${formatTimeLeft(secondsToKill)}`
                  : u.bosses.startFight}
              </button>
              <button
                className="btn btn-boost"
                style={{ flex: 1 }}
                onClick={() => setShowBoostModal(true)}
              >
                🚀 Boost
              </button>
              {battleActive && (
                <button
                  className="btn"
                  style={{ flex: 0.8, background: "#7f1d1d", color: "#fecaca", fontSize: 12 }}
                  onClick={() => useGameStore.getState().resetBattle()}
                >
                  Сброс
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {showBoostModal && <BoostModal onClose={() => setShowBoostModal(false)} />}
    </>
  );
}
