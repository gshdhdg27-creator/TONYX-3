import { useState } from "react";
import { useLocation } from "wouter";
import { useGetReferrals } from "@workspace/api-client-react";
import { useTelegram, haptic } from "@/lib/telegram";
import { useLang } from "@/lib/LanguageContext";

export default function ReferralsPage() {
  const { telegramId } = useTelegram();
  const { t, lang } = useLang();
  const [, setLocation] = useLocation();
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const { data: referrals, isLoading } = useGetReferrals(telegramId ?? "", {
    query: { enabled: !!telegramId } as any,
  });

  const inviteLink =
    (referrals as { referralLink?: string } | undefined)?.referralLink ??
    `https://t.me/TONYX_game_bot?start=${telegramId ?? ""}`;
  const refList =
    (referrals as {
      referrals?: Array<{
        username?: string;
        firstName?: string;
        joinedAt?: string;
        coinsEarned?: number;
      }>;
    } | undefined)?.referrals ?? [];
  const totalRefs = Number(
    (referrals as { totalReferrals?: number } | undefined)?.totalReferrals ?? refList.length
  );
  const refEarnings = Number(
    (referrals as { referralEarnings?: number | string } | undefined)?.referralEarnings ?? 0
  );

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      haptic("light");
      setToast(t.profile.copied);
      setTimeout(() => {
        setCopied(false);
        setToast(null);
      }, 1500);
    } catch {
      /* ignore */
    }
  }

  return (
    <div style={{ padding: "72px 16px 100px", color: "#f1f5f9" }}>
      {toast && (
        <div
          style={{
            position: "fixed",
            top: 16,
            left: "50%",
            transform: "translateX(-50%)",
            background: "rgba(22,163,74,0.97)",
            color: "#fff",
            padding: "12px 20px",
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 700,
            zIndex: 9999,
          }}
        >
          {toast}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          haptic("light");
          setLocation("/profile");
        }}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          marginBottom: 14,
          padding: "8px 12px",
          borderRadius: 10,
          border: "1px solid rgba(96,165,250,0.25)",
          background: "rgba(30,58,143,0.25)",
          color: "#93c5fd",
          fontSize: 13,
          fontWeight: 700,
          fontFamily: "inherit",
          cursor: "pointer",
        }}
      >
        ← {lang === "en" ? "Back" : "Назад"}
      </button>

      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: "#e879f9" }}>{t.profile.inviteTitle}</div>
        <div style={{ fontSize: 13, color: "#94a3b8", marginTop: 6, lineHeight: 1.5 }}>
          {lang === "en"
            ? "Earn 10% of the commission from your friends' wins and 10% of the commission from their losses — forever."
            : "Получай 10% от комиссии с выигрышей друзей и 10% от комиссии с их проигрышей — навсегда."}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
        <div
          style={{
            background: "rgba(168,85,247,0.12)",
            border: "1px solid rgba(168,85,247,0.25)",
            borderRadius: 14,
            padding: 14,
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 11, color: "#a78bfa", marginBottom: 4 }}>
            {lang === "en" ? "Invited" : "Приглашено"}
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: "#e9d5ff" }}>{totalRefs}</div>
        </div>
        <div
          style={{
            background: "rgba(34,197,94,0.1)",
            border: "1px solid rgba(34,197,94,0.25)",
            borderRadius: 14,
            padding: 14,
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 11, color: "#86efac", marginBottom: 4 }}>
            {lang === "en" ? "Earned" : "Заработано"}
          </div>
          <div style={{ fontSize: 22, fontWeight: 900, color: "#4ade80" }}>
            {Number(refEarnings).toFixed(4)} <span style={{ fontSize: 12 }}>TON</span>
          </div>
        </div>
      </div>

      <div
        style={{
          background: "rgba(17,24,39,0.95)",
          border: "1px solid rgba(192,38,211,0.3)",
          borderRadius: 18,
          padding: 16,
          marginBottom: 14,
        }}
      >
        <div style={{ fontSize: 11, color: "#64748b", marginBottom: 6 }}>
          {lang === "en" ? "Your invite link" : "Ссылка для друзей"}
        </div>
        <div
          style={{
            width: "100%",
            padding: "12px 14px",
            borderRadius: 12,
            border: "1px solid rgba(96,165,250,0.25)",
            background: "rgba(15,23,42,0.8)",
            color: "#e879f9",
            fontSize: 11,
            fontFamily: "monospace",
            wordBreak: "break-all",
            marginBottom: 10,
            boxSizing: "border-box",
          }}
        >
          {inviteLink}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            onClick={() => void copyLink()}
            style={{
              flex: 1,
              padding: 12,
              borderRadius: 12,
              border: "none",
              background: copied ? "rgba(34,197,94,0.3)" : "linear-gradient(135deg,#7c3aed,#a855f7)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 700,
              fontFamily: "inherit",
              cursor: "pointer",
            }}
          >
            {copied ? t.profile.copied : t.profile.copyLink}
          </button>
          <button
            type="button"
            onClick={() =>
              window.open(
                `https://t.me/share/url?url=${encodeURIComponent(inviteLink)}&text=${encodeURIComponent(
                  lang === "en" ? "Play TONYX with me!" : "Играй в TONYX со мной!"
                )}`,
                "_blank"
              )
            }
            style={{
              flex: 1,
              padding: 12,
              borderRadius: 12,
              background: "rgba(37,99,235,0.2)",
              border: "1px solid rgba(59,130,246,0.3)",
              color: "#60a5fa",
              fontSize: 13,
              fontWeight: 700,
              fontFamily: "inherit",
              cursor: "pointer",
            }}
          >
            ✈️ {lang === "en" ? "Share" : "Поделиться"}
          </button>
        </div>
      </div>

      <div
        style={{
          background: "rgba(17,24,39,0.95)",
          border: "1px solid rgba(168,85,247,0.25)",
          borderRadius: 18,
          padding: 16,
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 800, color: "#c084fc", marginBottom: 10, letterSpacing: "0.06em" }}>
          {t.profile.yourReferrals}
        </div>
        {isLoading ? (
          <div style={{ color: "#64748b", fontSize: 12 }}>{lang === "en" ? "Loading…" : "Загрузка…"}</div>
        ) : refList.length === 0 ? (
          <div style={{ color: "#64748b", fontSize: 12, padding: "8px 0" }}>
            {lang === "en" ? "No referrals yet — share your link!" : "Пока никого нет — поделись ссылкой!"}
          </div>
        ) : (
          refList.map((r, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "10px 0",
                borderBottom: "1px solid rgba(255,255,255,0.05)",
              }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>
                  {r.firstName || r.username || (lang === "en" ? "Player" : "Игрок")}
                </div>
                {r.username && <div style={{ fontSize: 11, color: "#94a3b8" }}>@{r.username}</div>}
                {r.joinedAt && (
                  <div style={{ fontSize: 10, color: "#475569" }}>
                    {new Date(r.joinedAt).toLocaleDateString(lang === "en" ? "en-US" : "ru-RU")}
                  </div>
                )}
              </div>
              <div style={{ fontSize: 12, color: "#86efac", fontWeight: 700 }}>
                +{Number(r.coinsEarned ?? 0).toFixed(4)} TON
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
