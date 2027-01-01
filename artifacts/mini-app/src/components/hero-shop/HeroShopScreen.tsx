import { tr } from "../../lib/tr";
import { useLang } from "../../lib/LanguageContext";
import { mageName, ui } from "../../lib/i18nExtra";
import { useState } from "react";
import { useGameStore } from "../../store/gameStore";
import { MAGES } from "../../constants/mages";
import type { MageConfig, MageRarity } from "../../types/game";

const RARITY_STYLE: Record<MageRarity, { label: string; border: string; glow: string; badge: string; text: string }> = {
  rare: {
    label: "RARE",
    border: "rgba(99,179,237,0.5)",
    glow: "0 0 18px rgba(99,179,237,0.25)",
    badge: "linear-gradient(135deg,#2563eb,#1e40af)",
    text: "#93c5fd",
  },
  epic: {
    label: "EPIC",
    border: "rgba(168,85,247,0.6)",
    glow: "0 0 22px rgba(168,85,247,0.3)",
    badge: "linear-gradient(135deg,#7c3aed,#4c1d95)",
    text: "#c084fc",
  },
  legendary: {
    label: "LEGENDARY",
    border: "rgba(251,191,36,0.7)",
    glow: "0 0 28px rgba(251,191,36,0.35)",
    badge: "linear-gradient(135deg,#d97706,#92400e)",
    text: "#fbbf24",
  },
};

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, flex: 1 }}>
      <span style={{ fontSize: 9, color: "#6b7280", fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase" }}>
        {label}
      </span>
      <span style={{ fontSize: 13, color: "#f1f5f9", fontWeight: 800 }}>{value}</span>
    </div>
  );
}

interface MageCardProps {
  mage: MageConfig;
  owned: boolean;
  equipped: boolean;
  selectMode: boolean;
  onBuy: () => void;
  onSelect: () => void;
}

function MageCard({ mage, owned, equipped, selectMode, onBuy, onSelect }: MageCardProps) {
  const { lang } = useLang();
  const u = ui(lang);
  const rs = RARITY_STYLE[mage.rarity];
  const free = mage.priceTon === 0;
  const isRareAchievement = mage.rarity === "rare" && mage.priceTon > 0;

  const renderButton = () => {
    if (selectMode) {
      if (!owned) {
        if (isRareAchievement) {
          return (
            <button disabled style={{
              width: "100%", padding: "9px 0", borderRadius: 10, border: "none",
              background: "rgba(168,85,247,0.2)", color: "#c084fc",
              fontSize: 12, fontWeight: 800, cursor: "default",
            }}>
              Получить в Заданиях
            </button>
          );
        }
        return (
          <button
            onClick={onBuy}
            style={{
              width: "100%", padding: "9px 0", borderRadius: 10, border: "none",
              background: free
                ? "linear-gradient(135deg,#059669,#10b981)"
                : "linear-gradient(135deg,#0ea5e9,#0284c7)",
              color: "#fff", fontSize: 12, fontWeight: 800, cursor: "pointer",
              letterSpacing: 0.3, boxShadow: "0 2px 12px rgba(14,165,233,0.3)", transition: "opacity 0.15s",
            }}
          >
            {free ? tr(lang, 'Получить бесплатно') : `Купить ${mage.priceTon} TON`}
          </button>
        );
      }
      if (equipped) {
        return (
          <button disabled style={{
            width: "100%", padding: "9px 0", borderRadius: 10, border: "none",
            background: "rgba(251,191,36,0.12)", color: "#fbbf24",
            fontSize: 12, fontWeight: 800, cursor: "default", letterSpacing: 0.3,
          }}>
            {u.cards.inSlot}
          </button>
        );
      }
      return (
        <button onClick={onSelect} style={{
          width: "100%", padding: "9px 0", borderRadius: 10, border: "none",
          background: "linear-gradient(135deg,#10b981,#059669)",
          color: "#fff", fontSize: 12, fontWeight: 800, cursor: "pointer",
          letterSpacing: 0.3, boxShadow: "0 2px 12px rgba(16,185,129,0.35)", transition: "opacity 0.15s",
        }}>
          {u.cards.select}
        </button>
      );
    }

    if (isRareAchievement && !owned) {
      return (
        <button disabled style={{
          width: "100%", padding: "9px 0", borderRadius: 10, border: "none",
          background: "rgba(168,85,247,0.2)", color: "#c084fc",
          fontSize: 12, fontWeight: 800, cursor: "default",
        }}>
          Получить в Заданиях
        </button>
      );
    }

    return (
      <button
        onClick={owned ? undefined : onBuy}
        disabled={owned}
        style={{
          width: "100%", padding: "9px 0", borderRadius: 10, border: "none",
          background: owned
            ? "rgba(16,185,129,0.15)"
            : free
            ? "linear-gradient(135deg,#059669,#10b981)"
            : "linear-gradient(135deg,#0ea5e9,#0284c7)",
          color: owned ? "#10b981" : "#fff",
          fontSize: 12, fontWeight: 800, cursor: owned ? "default" : "pointer",
          letterSpacing: 0.3,
          boxShadow: owned ? "none" : "0 2px 12px rgba(14,165,233,0.3)",
          transition: "opacity 0.15s",
        }}
      >
        {owned ? "✓ Уже куплен" : free ? tr(lang, 'Получить бесплатно') : `${mage.priceTon} TON`}
      </button>
    );
  };

  return (
    <div style={{
      position: "relative", borderRadius: 16, overflow: "hidden",
      border: `1.5px solid ${rs.border}`,
      boxShadow: owned ? rs.glow : "none",
      background: "#0d0d1a", display: "flex", flexDirection: "column",
      transition: "transform 0.18s, box-shadow 0.18s",
    }}>
      <div style={{ position: "relative", aspectRatio: "3/4", overflow: "hidden" }}>
        <img
          src={mage.image}
          alt={mageName(lang, mage.id, mage.name)}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          loading="lazy"
        />
        <div style={{ position: "absolute", top: 8, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
          <div style={{
            background: rs.badge, color: "#fff", fontSize: 9, fontWeight: 900,
            letterSpacing: 1.5, padding: "3px 10px", borderRadius: 20,
            boxShadow: "0 2px 8px rgba(0,0,0,0.5)",
          }}>
            {rs.label}
          </div>
        </div>
        {owned && (
          <div style={{
            position: "absolute", top: 8, right: 8,
            background: equipped ? "rgba(251,191,36,0.92)" : "rgba(16,185,129,0.92)",
            borderRadius: 20, padding: "3px 9px",
            fontSize: 9, fontWeight: 900, color: "#fff", letterSpacing: 0.5,
          }}>
            {equipped ? "⚔️" : u.cards.ownedBadge}
          </div>
        )}
        <div style={{
          position: "absolute", bottom: 0, left: 0, right: 0,
          background: "linear-gradient(transparent, rgba(0,0,0,0.85))",
          padding: "24px 10px 10px",
        }}>
          <div style={{
            fontSize: 12, fontWeight: 800, color: "#f1f5f9",
            textAlign: "center", lineHeight: 1.2, textShadow: "0 1px 4px rgba(0,0,0,0.8)",
          }}>
            {mageName(lang, mage.id, mage.name)}
          </div>
        </div>
      </div>

      <div style={{
        display: "flex", justifyContent: "space-around",
        padding: "8px 6px 6px", borderTop: `1px solid ${rs.border}`,
        background: "rgba(255,255,255,0.03)", gap: 4,
      }}>
        <StatPill label="ATK" value={String(mage.atk)} />
        <div style={{ width: 1, background: "rgba(255,255,255,0.08)", alignSelf: "stretch" }} />
        <StatPill label={u.cards.interval} value={u.cards.sec(mage.interval)} />
        <div style={{ width: 1, background: "rgba(255,255,255,0.08)", alignSelf: "stretch" }} />
        <StatPill label="DPS" value={String(mage.baseDps)} />
      </div>

      <div style={{ padding: "8px 10px 10px" }}>
        {renderButton()}
      </div>
    </div>
  );
}

function getHeroFilters(u: ReturnType<typeof ui>): { key: "all" | "owned" | "rare" | "epic" | "legendary"; label: string }[] {
  return [
    { key: "all", label: u.cards.filterAll },
    { key: "owned", label: u.cards.filterOwned },
    { key: "rare", label: "Rare" },
    { key: "epic", label: "Epic" },
    { key: "legendary", label: "Legendary" },
  ];
}

export default function HeroShopScreen() {
  const { lang } = useLang();
  const u = ui(lang);
  const FILTERS = getHeroFilters(u);
  const setView = useGameStore((s) => s.setView);
  const ownedMages = useGameStore((s) => s.ownedMages);
  const equippedSlots = useGameStore((s) => s.equippedSlots);
  const pendingSlotIndex = useGameStore((s) => s.pendingSlotIndex);
  const buyMage = useGameStore((s) => s.buyMage);
  const equipMageToSlot = useGameStore((s) => s.equipMageToSlot);

  const [filter, setFilter] = useState<"all" | "owned" | "rare" | "epic" | "legendary">(
    pendingSlotIndex !== null ? "owned" : "all"
  );

  const selectMode = pendingSlotIndex !== null;

  const ownedIds = new Set(ownedMages.map((m) => m.id));
  const equippedIds = new Set(equippedSlots.filter(Boolean) as string[]);

  const visible = (() => {
    if (filter === "owned") return MAGES.filter((m) => ownedIds.has(m.id));
    if (filter === "all") return MAGES;
    return MAGES.filter((m) => m.rarity === filter);
  })();

  const handleBack = () => {
    useGameStore.setState({ pendingSlotIndex: null });
    setView("home");
  };

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 40,
      display: "flex", flexDirection: "column",
      background: "#08080f",
      fontFamily: "'Space Grotesk','Inter',system-ui,sans-serif",
    }}>
      <div style={{
        display: "flex", alignItems: "center",
        padding: "16px 16px 12px",
        borderBottom: "1px solid rgba(255,255,255,0.07)",
        marginTop: 56, flexShrink: 0, background: "#08080f",
      }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 17, fontWeight: 900, color: "#f1f1f8", letterSpacing: 0.5 }}>
            {selectMode
              ? u.cards.slotPick((pendingSlotIndex ?? 0) + 1)
              : u.cards.shopTitle}
          </div>
          <div style={{ fontSize: 11, color: "#606080", marginTop: 2 }}>
            {selectMode
              ? u.cards.slotHint
              : u.cards.shopHint(MAGES.length)}
          </div>
        </div>
        <div style={{ fontSize: 11, color: "#fbbf24", fontWeight: 800 }}>
          {ownedIds.size}/{MAGES.length}
        </div>
      </div>

      {selectMode && (
        <div style={{
          background: "rgba(16,185,129,0.10)",
          borderBottom: "1px solid rgba(16,185,129,0.2)",
          padding: "8px 16px",
          fontSize: 12, color: "#10b981", fontWeight: 700,
          textAlign: "center", flexShrink: 0,
        }}>
          {u.cards.tip}
        </div>
      )}

      <div style={{
        display: "flex", gap: 6, padding: "10px 12px",
        borderBottom: "1px solid rgba(255,255,255,0.05)",
        flexShrink: 0, background: "#08080f", overflowX: "auto",
      }}>
        {FILTERS.map((f) => {
          const active = filter === f.key;
          const rs = (f.key !== "all" && f.key !== "owned") ? RARITY_STYLE[f.key as MageRarity] : null;
          return (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              style={{
                flexShrink: 0,
                padding: "7px 12px",
                borderRadius: 10,
                border: active
                  ? `1px solid ${rs?.border ?? "rgba(255,255,255,0.3)"}`
                  : "1px solid rgba(255,255,255,0.07)",
                background: active
                  ? rs?.badge ?? "rgba(255,255,255,0.1)"
                  : "rgba(255,255,255,0.03)",
                color: active ? "#fff" : "#606080",
                fontSize: 11, fontWeight: 800, cursor: "pointer",
                letterSpacing: 0.3, transition: "all 0.15s",
                whiteSpace: "nowrap",
              }}
            >
              {f.label}
              {f.key === "owned" && ownedIds.size > 0 && (
                <span style={{ marginLeft: 4, opacity: 0.7 }}>({ownedIds.size})</span>
              )}
            </button>
          );
        })}
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "12px 12px 120px", WebkitOverflowScrolling: "touch" }}>
        {visible.length === 0 ? (
          <div style={{
            display: "flex", flexDirection: "column", alignItems: "center",
            justifyContent: "center", paddingTop: 60, gap: 12,
          }}>
            <div style={{ fontSize: 40 }}>🧙</div>
            <div style={{ fontSize: 14, color: "#606080", fontWeight: 700 }}>
              {filter === "owned" ? u.cards.emptyOwned : u.cards.empty}
            </div>
            {filter === "owned" && (
              <button
                onClick={() => setFilter("all")}
                style={{
                  marginTop: 4, padding: "9px 20px", borderRadius: 12,
                  border: "none", background: "linear-gradient(135deg,#0ea5e9,#0284c7)",
                  color: "#fff", fontSize: 13, fontWeight: 800, cursor: "pointer",
                }}
              >
                {u.cards.goShop}
              </button>
            )}
          </div>
        ) : (
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, 1fr)",
            gap: 12,
          }}>
            {visible.map((mage) => (
              <MageCard
                key={mage.id}
                mage={mage}
                owned={ownedIds.has(mage.id)}
                equipped={equippedIds.has(mage.id)}
                selectMode={selectMode}
                onBuy={() => {
                  buyMage(mage.id);
                  if (selectMode) {
                    equipMageToSlot(mage.id);
                  }
                }}
                onSelect={() => equipMageToSlot(mage.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
