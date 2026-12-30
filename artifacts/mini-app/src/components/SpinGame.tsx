/**
 * SpinGame — source is restored at build time by scripts/restore-boss.mjs
 * (full ~48KB file from commit 672ca4efad or SpinGame.gz.b64.* parts).
 * This stub is only a fallback if restore did not run.
 */
import { useLang } from "@/lib/LanguageContext";
import { tr } from "@/lib/tr";

export default function SpinGame({
  telegramId,
  tonBalance,
  onBalanceChange,
  onOpenHistory,
}: {
  telegramId: string;
  tonBalance: number;
  onBalanceChange: () => void;
  onOpenHistory?: () => void;
}) {
  const { lang } = useLang();
  return (
    <div
      style={{
        minHeight: 320,
        padding: 24,
        color: "#f8fafc",
        background: "#1e1b4b",
        borderRadius: 16,
        border: "1px solid rgba(167,139,250,0.4)",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>
        Spin — {tr(lang, "загрузка")}
      </div>
      <div style={{ fontSize: 13, color: "#c4b5fd", lineHeight: 1.5 }}>
        Файл SpinGame не восстановился на билде. Нужен redeploy после restore-boss.mjs.
        <br />
        telegramId: {telegramId || "—"} · balance: {Number(tonBalance).toFixed(2)} TON
      </div>
      <button
        type="button"
        onClick={() => onBalanceChange?.()}
        style={{
          marginTop: 16,
          padding: "10px 16px",
          borderRadius: 10,
          border: "none",
          background: "#7c3aed",
          color: "#fff",
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        Refresh
      </button>
      {onOpenHistory ? (
        <button
          type="button"
          onClick={() => onOpenHistory()}
          style={{
            marginTop: 16,
            marginLeft: 8,
            padding: "10px 16px",
            borderRadius: 10,
            border: "1px solid #64748b",
            background: "transparent",
            color: "#e2e8f0",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          History
        </button>
      ) : null}
    </div>
  );
}
