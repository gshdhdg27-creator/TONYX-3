import { useGameStore } from "../../store/gameStore";
import { useLang } from "../../lib/LanguageContext";
import { ui } from "../../lib/i18nExtra";

export default function FinishButton() {
  const { lang } = useLang();
  const u = ui(lang);
  return FinishButtonInner(u);
}

function FinishButtonInner(u: ReturnType<typeof ui>) {
  const hp = useGameStore((s) => s.battle.bossHpPercent);
  const finishBoss = useGameStore((s) => s.finishBoss);
  const finishBossAd = useGameStore((s) => s.finishBossAd);
  const watchAd = useGameStore((s) => s.watchAd);

  if (hp > 50) return null;

  const handleAdFinish = async () => {
    await watchAd();
    finishBossAd();
  };

  return (
    <div className="finish-btn-wrap">
      <button className="btn btn-danger" onClick={finishBoss}>
        {u.battle.finishBoss}
      </button>
      {hp <= 25 && (
        <button className="btn btn-ghost btn-sm" onClick={handleAdFinish}>
          {u.battle.adMinusHp}
        </button>
      )}
    </div>
  );
}
