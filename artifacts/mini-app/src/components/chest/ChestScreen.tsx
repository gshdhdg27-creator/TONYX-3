import { useGameStore } from "../../store/gameStore";
import type { ChestReward } from "../../types/game";
import { NFT_CONFIGS } from "../../constants/nft";
import { useLang } from "../../lib/LanguageContext";
import { ui } from "../../lib/i18nExtra";

function rewardLabel(r: ChestReward, u: ReturnType<typeof ui>): { label: string; val: string; icon: string } {
  if (r.type === "boss_key")
    return {
      icon: "🔑",
      label: u.chest.key(r.bossLevel ?? "?"),
      val: `+${r.amount ?? 1}`,
    };
  if (r.type === "ton")
    return { icon: "💎", label: "TON", val: `+${r.amount?.toFixed(3)}` };
  if (r.type === "tonyx")
    return { icon: "⚡", label: "TONYX", val: `+${r.amount?.toLocaleString()}` };
  if (r.type === "nft_fragment" && r.fragmentNftId) {
    const cfg = NFT_CONFIGS[r.fragmentNftId as keyof typeof NFT_CONFIGS];
    return { icon: cfg?.emoji ?? "🧩", label: `${cfg?.name ?? "NFT"} Fragment`, val: "+1/9" };
  }
  if (r.type === "nft_full" && r.nftId) {
    const cfg = NFT_CONFIGS[r.nftId as keyof typeof NFT_CONFIGS];
    return { icon: cfg?.emoji ?? "🏆", label: cfg?.name ?? "NFT", val: "FULL NFT! 🎉" };
  }
  return { icon: "🎁", label: "Reward", val: "" };
}

export default function ChestScreen() {
  const { lang } = useLang();
  const u = ui(lang);
  const rewards = useGameStore((s) => s.battle.lastRewards);
  const claim = useGameStore((s) => s.claimChestRewards);
  const hasNft = rewards?.some((r) => r.type === "nft_full" || r.type === "nft_fragment");

  return (
    <div className="chest-screen">
      <div className="chest-emoji">{hasNft ? "🏆" : "🎁"}</div>
      <div className="chest-title">{u.chest.title}</div>
      <div className="reward-list">
        {rewards?.map((r, i) => {
          const { icon, label, val } = rewardLabel(r, u);
          return (
            <div key={i} className="reward-row">
              <span className="r-label">{icon} {label}</span>
              <span className="r-val">{val}</span>
            </div>
          );
        })}
      </div>
      <button className="btn btn-gold btn-full" onClick={claim} style={{ maxWidth: 280 }}>
        {u.chest.claim}
      </button>
    </div>
  );
}
