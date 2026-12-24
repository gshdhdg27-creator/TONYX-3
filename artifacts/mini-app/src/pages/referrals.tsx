import { useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useGetReferrals, getGetUserProfileQueryKey } from "@workspace/api-client-react";
import { useTelegram, haptic, hapticNotify } from "@/lib/telegram";
import { useLang } from "@/lib/LanguageContext";

const MIN_WITHDRAW_TON = 1;

export default function ReferralsPage() {
  const { telegramId } = useTelegram();
  const { t, lang } = useLang();
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawPending, setWithdrawPending] = useState(false);

  const { data: referrals, isLoading, refetch } = useGetReferrals(telegramId ?? "", {
    query: { enabled: !!telegramId, refetchInterval: 15000 } as any,
  });

  const inviteLink =
    (referrals as { referralLink?: string } | undefined)?.referralLink?.replace("YourBot", "TONYX_game_bot") ??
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

  const availableTon = Number(
    (referrals as { availableTon?: number | string; referralEarnings?: number | string } | undefined)
      ?.availableTon ??
      (referrals as { referralEarnings?: number | string } | undefined)?.referralEarnings ??
      0
  );
  const totalEarnedTon = Number(
    (referrals as { totalEarnedTon?: number | string } | undefined)?.totalEarnedTon ?? availableTon
  );

  function showToast(msg: string, type: "success" | "error" = "success") {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      haptic("light");
      showToast(t.profile.copied);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* ignore */ }
  }

  async function submitWithdraw() {
    if (!telegramId || withdrawPending) return;
    const amount = parseFloat(withdrawAmount);
    if (!Number.isFinite(amount) || amount < MIN_WITHDRAW_TON) {
      showToast(lang === "en" ? `Min. ${MIN_WITHDRAW_TON} TON` : `Мин. ${MIN_WITHDRAW_TON} TON`, "error");
      return;
    }
    if (amount > availableTon + 1e-9) {
      showToast(lang === "en" ? "Not enough available balance" : "Недостаточно доступного баланса", "error");
      return;
    }
    setWithdrawPending(true);
    try {
      const r = await fetch("/api/mini/referrals/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId, amount }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        showToast((d as { error?: string }).error ?? (lang === "en" ? "Server error" : "Ошибка сервера"), "error");
        hapticNotify("error");
        return;
      }
      hapticNotify("success");
      showToast(
        (d as { message?: string }).message ??
          (lang === "en" ? `+${amount} TON to balance` : `+${amount} TON на баланс`)
      );
      setWithdrawAmount("");
      void refetch();
      qc.invalidateQueries({ queryKey: getGetUserProfileQueryKey(telegramId) });
    } catch {
      showToast(lang === "en" ? "Network error" : "Ошибка сети", "error");
      hapticNotify("error");
    } finally {
      setWithdrawPending(false);
    }
  }

  const canWithdraw = availableTon >= MIN_WITHDRAW_TON;

  return (
    <div style={{ padding: "48px 16px 100px", color: "#f1f5f9" }}>
      {toast && (
        <div
          style={{
            position: "fixed",
            top: 56,
            left: "50%",
            transform: "translateX(-50%)",
            background: toast.type === "success" ? "rgba(22,163,74,0.97)" : "rgba(220,38,38,0.97)",
            color: "#fff",
            padding: "12px 20px",
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 700,
            zIndex: 9999,
            maxWidth: "calc(100% - 32px)",
          }}
        >
          {toast.msg}
        </div>
      )}

      <button
        type="button"
        onClick={() => { haptic("light"); setLocation("/profile"); }}
        style={{
          position: "fixed",
          top: 10,
          left: 10,
          zIndex: 210,
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
          padding: "7px 12px",
          borderRadius: 20,
          border: "1px solid rgba(96,165,250,0.35)",
          background: "rgba(2,6,18,0.85)",
          backdropFilter: "blur(14px)",
          WebkitBackdropFilter: "blur(14px)",
          color: "#93c5fd",
          fontSize: 13,
          fontWeight: 700,
          fontFamily: "inherit",
          cursor: "pointer",
          boxShadow: "0 2px 12px rgba(0,0,0,0.45)",
        }}
      >
        ← {lang === "en" ? "Back" : "Назад"}
      </button>

      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: "#e879f9" }}>{t.profile.inviteTitle}</div>
        <div style={{ fontSize: 13, color: "#94a3b8", marginTop: 6, lineHeight: 1.5 }}>
          {lang === "en"
            ? "Earn 10% of the commission from your friends' wins and 10% of the commission from their losses — forever."
            : "Получай 10% от комиссии с выигрышей друзей и 10% от комиссии с их проигрышей — навсегда."}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
        <div style={{ background: "rgba(168,85,247,0.12)", border: "1px solid rgba(168,85,247,0.25)", borderRadius: 14, padding: "12px 8px", textAlign: "center" }}>
          <div style={{ fontSize: 10, color: "#a78bfa", marginBottom: 4 }}>{lang === "en" ? "Invited" : "Приглашено"}</div>
          <div style={{ fontSize: 20, fontWeight: 900, color: "#e9d5ff" }}>{totalRefs}</div>
        </div>
        <div style={{ background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.3)", borderRadius: 14, padding: "12px 8px", textAlign: "center" }}>
          <div style={{ fontSize: 10, color: "#86efac", marginBottom: 4 }}>{lang === "en" ? "Available" : "Доступно"}</div>
          <div style={{ fontSize: 16, fontWeight: 900, color: "#4ade80", lineHeight: 1.2 }}>
            {availableTon.toFixed(4)}
            <div style={{ fontSize: 10, fontWeight: 700, opacity: 0.85 }}>TON</div>
          </div>
        </div>
        <div style={{ background: "rgba(59,130,246,0.12)", border: "1px solid rgba(59,130,246,0.28)", borderRadius: 14, padding: "12px 8px", textAlign: "center" }}>
          <div style={{ fontSize: 10, color: "#93c5fd", marginBottom: 4 }}>{lang === "en" ? "All time" : "Всего"}</div>
          <div style={{ fontSize: 16, fontWeight: 900, color: "#60a5fa", lineHeight: 1.2 }}>
            {totalEarnedTon.toFixed(4)}
            <div style={{ fontSize: 10, fontWeight: 700, opacity: 0.85 }}>TON</div>
          </div>
        </div>
      </div>

      <div style={{ background: "rgba(17,24,39,0.95)", border: "1px solid rgba(34,197,94,0.3)", borderRadius: 18, padding: 16, marginBottom: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: "#4ade80", marginBottom: 6 }}>
          {lang === "en" ? "💸 Withdraw referral balance" : "💸 Вывод реферального баланса"}
        </div>
        <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 12, lineHeight: 1.4 }}>
          {lang === "en"
            ? `Credits to your main TON balance. Minimum ${MIN_WITHDRAW_TON} TON.`
            : `Зачисляется на основной баланс TON. Минимум ${MIN_WITHDRAW_TON} TON.`}
        </div>
        <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
          <input
            value={withdrawAmount}
            onChange={(e) => setWithdrawAmount(e.target.value)}
            type="number"
            step="0.01"
            min={MIN_WITHDRAW_TON}
            placeholder={lang === "en" ? "Amount TON" : "Сумма TON"}
            style={{
              flex: 1, padding: "12px 14px", borderRadius: 12, border: "1px solid rgba(34,197,94,0.3)",
              background: "rgba(15,23,42,0.8)", color: "#f1f5f9", fontSize: 14, fontFamily: "inherit",
              outline: "none", boxSizing: "border-box",
            }}
          />
          <button
            type="button"
            onClick={() => setWithdrawAmount(availableTon >= MIN_WITHDRAW_TON ? availableTon.toFixed(4) : "")}
            style={{
              padding: "0 14px", borderRadius: 12, border: "1px solid rgba(34,197,94,0.35)",
              background: "rgba(34,197,94,0.15)", color: "#4ade80", fontSize: 12, fontWeight: 800,
              fontFamily: "inherit", cursor: "pointer",
            }}
          >
            MAX
          </button>
        </div>
        <button
          type="button"
          disabled={withdrawPending || !canWithdraw}
          onClick={() => void submitWithdraw()}
          style={{
            width: "100%", padding: 14, borderRadius: 12, border: "none",
            background: canWithdraw
              ? "linear-gradient(135deg,#16a34a,#22c55e)"
              : "rgba(51,65,85,0.5)",
            color: canWithdraw ? "#fff" : "#64748b",
            fontSize: 14, fontWeight: 800, fontFamily: "inherit",
            cursor: canWithdraw && !withdrawPending ? "pointer" : "not-allowed",
            opacity: withdrawPending ? 0.7 : 1,
          }}
        >
          {withdrawPending
            ? (lang === "en" ? "Processing…" : "Обработка…")
            : canWithdraw
              ? (lang === "en" ? "Withdraw to TON balance" : "Вывести на баланс TON")
              : (lang === "en" ? `Need ≥ ${MIN_WITHDRAW_TON} TON available` : `Нужно ≥ ${MIN_WITHDRAW_TON} TON доступно`)}
        </button>
      </div>

      <div style={{
        background: "rgba(17,24,39,0.95)", border: "1px solid rgba(192,38,211,0.3)",
        borderRadius: 18, padding: 16, marginBottom: 14,
      }}>
        <div style={{ fontSize: 11, color: "#64748b", marginBottom: 6 }}>
          {lang === "en" ? "Your invite link" : "Ссылка для друзей"}
        </div>
        <div style={{
          width: "100%", padding: "12px 14px", borderRadius: 12,
          border: "1px solid rgba(96,165,250,0.25)", background: "rgba(15,23,42,0.8)",
          color: "#e879f9", fontSize: 11, fontFamily: "monospace", wordBreak: "break-all",
          marginBottom: 10, boxSizing: "border-box",
        }}>
          {inviteLink}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={() => void copyLink()} style={{
            flex: 1, padding: 12, borderRadius: 12, border: "none",
            background: copied ? "rgba(34,197,94,0.3)" : "linear-gradient(135deg,#7c3aed,#a855f7)",
            color: "#fff", fontSize: 13, fontWeight: 700, fontFamily: "inherit", cursor: "pointer",
          }}>
            {copied ? t.profile.copied : t.profile.copyLink}
          </button>
          <button type="button"
            onClick={() => window.open(
              `https://t.me/share/url?url=${encodeURIComponent(inviteLink)}&text=${encodeURIComponent(
                lang === "en" ? "Play TONYX with me!" : "Играй в TONYX со мной!"
              )}`, "_blank")}
            style={{
              flex: 1, padding: 12, borderRadius: 12, background: "rgba(37,99,235,0.2)",
              border: "1px solid rgba(59,130,246,0.3)", color: "#60a5fa", fontSize: 13, fontWeight: 700,
              fontFamily: "inherit", cursor: "pointer",
            }}>
            ✈️ {lang === "en" ? "Share" : "Поделиться"}
          </button>
        </div>
      </div>

      <div style={{ background: "rgba(17,24,39,0.95)", border: "1px solid rgba(168,85,247,0.25)", borderRadius: 18, padding: 16 }}>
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
            <div key={i} style={{
              display: "flex", justifyContent: "space-between", alignItems: "center",
              padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,0.05)",
            }}>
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
