import { useState } from "react";
import { useGetMiniLeaderboard } from "@workspace/api-client-react";
import { useTelegram, haptic } from "@/lib/telegram";
import { useLocation } from "wouter";

type Tab = "board" | "rules";

const PRIZES = [
  "🏆", "💎", "🎁", "⭐", "🔥", "🚀", "👑", "💰", "🎯", "🏅",
];

function prizeFor(rank: number) {
  if (rank <= 3) return PRIZES[rank - 1];
  if (rank <= 10) return "🎁";
  if (rank <= 20) return "⭐";
  return "🔹";
}

function initials(name: string) {
  const clean = name.replace(/^@/, "").trim();
  if (!clean) return "?";
  return clean.slice(0, 2).toUpperCase();
}

function avatarColor(id: string) {
  const colors = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899"];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return colors[Math.abs(h) % colors.length];
}

export default function LeaderboardPage() {
  const { telegramId } = useTelegram();
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<Tab>("board");

  const { data, isLoading } = useGetMiniLeaderboard(
    { category: "top_earn" as any, telegramId: telegramId ?? undefined },
    { query: { refetchInterval: 20000 } as any },
  );

  const entries = data?.entries ?? [];
  const myRank = data?.myRank;
  const me = entries.find((e) => e.telegramId === telegramId);

  const displayName = (e: typeof entries[number]) =>
    e.username ? `@${e.username}` : e.firstName ?? `User ${e.telegramId.slice(-4)}`;

  return (
    <div style={{
      minHeight: "100%",
      background: "linear-gradient(180deg, #0f0820 0%, #1a0a2e 40%, #0c0618 100%)",
      color: "#f1f5f9",
      paddingBottom: 100,
    }}>
      {/* Banner */}
      <div style={{
        padding: "72px 16px 8px",
        textAlign: "center",
      }}>
        <div style={{
          fontSize: 36,
          fontWeight: 900,
          letterSpacing: "-0.02em",
          background: "linear-gradient(180deg, #67e8f9, #22d3ee 40%, #0891b2)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          lineHeight: 1.05,
          textShadow: "0 4px 24px rgba(34,211,238,0.35)",
        }}>
          TONYX<br />Top
        </div>
        <div style={{ fontSize: 13, color: "#94a3b8", marginTop: 8 }}>
          Играй, торгуй и поднимайся в рейтинге
        </div>
        <div style={{ fontSize: 12, color: "#22d3ee", fontWeight: 700, marginTop: 2 }}>
          2X буст в Арене!
        </div>
      </div>

      {/* Tabs */}
      <div style={{
        display: "flex",
        gap: 8,
        padding: "12px 16px 8px",
      }}>
        <button
          onClick={() => { haptic("light"); setTab("board"); }}
          style={{
            flex: 1,
            padding: "10px 0",
            borderRadius: 999,
            border: "none",
            background: tab === "board" ? "rgba(255,255,255,0.12)" : "transparent",
            color: tab === "board" ? "#fff" : "#94a3b8",
            fontSize: 14,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Лидерборд
        </button>
        <button
          onClick={() => { haptic("light"); setTab("rules"); }}
          style={{
            flex: 1,
            padding: "10px 0",
            borderRadius: 999,
            border: "none",
            background: tab === "rules" ? "rgba(255,255,255,0.12)" : "transparent",
            color: tab === "rules" ? "#fff" : "#94a3b8",
            fontSize: 14,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Правила
        </button>
      </div>

      {tab === "board" ? (
        <>
          <div style={{ padding: "4px 16px 10px", fontSize: 12, color: "#64748b" }}>
            {entries.length > 0 ? `${Math.min(entries.length, 30)} призовых мест` : "Рейтинг загружается…"}
          </div>

          {isLoading ? (
            <div style={{ textAlign: "center", color: "#64748b", padding: 40 }}>Загрузка…</div>
          ) : entries.length === 0 ? (
            <div style={{ textAlign: "center", color: "#64748b", padding: 40 }}>Пока нет данных</div>
          ) : (
            <div style={{ padding: "0 12px", display: "flex", flexDirection: "column", gap: 6 }}>
              {/* Top 3 big */}
              {entries.slice(0, 3).length > 0 && (
                <div style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "flex-end",
                  gap: 8,
                  padding: "8px 0 16px",
                  minHeight: 110,
                }}>
                  {entries.slice(0, 3).map((e) => (
                    <div key={e.telegramId} style={{ textAlign: "center", flex: 1, maxWidth: 110 }}>
                      <div style={{ fontSize: 36, marginBottom: 4 }}>{prizeFor(e.rank)}</div>
                      <div style={{
                        background: "rgba(255,255,255,0.06)",
                        border: "1px solid rgba(255,255,255,0.08)",
                        borderRadius: 14,
                        padding: "8px 6px",
                      }}>
                        <div style={{
                          width: 36, height: 36, borderRadius: 10,
                          background: avatarColor(e.telegramId),
                          margin: "0 auto 4px",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: 13, fontWeight: 800, color: "#fff",
                        }}>
                          {initials(displayName(e))}
                        </div>
                        <div style={{ fontSize: 11, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {displayName(e)}
                        </div>
                        <div style={{ fontSize: 11, color: "#67e8f9", fontWeight: 700, marginTop: 2 }}>
                          {e.coins.toLocaleString()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* My rank */}
              {(me || myRank) && (
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 12px",
                  borderRadius: 14,
                  background: "linear-gradient(135deg, rgba(124,58,237,0.25), rgba(79,70,229,0.15))",
                  border: "1px solid rgba(167,139,250,0.4)",
                  marginBottom: 6,
                }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: 10,
                    background: "#7c3aed",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 13, fontWeight: 800,
                  }}>
                    {me ? initials(displayName(me)) : "Я"}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>Вы</div>
                    <div style={{ fontSize: 12, color: "#c4b5fd" }}>
                      {me ? `${me.coins.toLocaleString()} поинтов` : "0 поинтов"}
                    </div>
                  </div>
                  <div style={{ fontSize: 13, color: "#a78bfa", fontWeight: 700 }}>
                    {myRank ? `#${myRank}` : "—"}
                  </div>
                </div>
              )}

              {/* Rest of list */}
              {entries.map((e) => {
                const isMe = e.telegramId === telegramId;
                if (isMe && e.rank <= 3) return null;
                return (
                  <div
                    key={e.telegramId}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "10px 12px",
                      borderRadius: 14,
                      background: isMe ? "rgba(124,58,237,0.12)" : "rgba(255,255,255,0.04)",
                      border: isMe ? "1px solid rgba(167,139,250,0.35)" : "1px solid rgba(255,255,255,0.06)",
                    }}
                  >
                    <div style={{
                      width: 28, textAlign: "center",
                      fontSize: 13, fontWeight: 800,
                      color: e.rank <= 3 ? "#fbbf24" : "#64748b",
                    }}>
                      {e.rank}
                    </div>
                    <div style={{
                      width: 36, height: 36, borderRadius: 10,
                      background: avatarColor(e.telegramId),
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 13, fontWeight: 800, color: "#fff", flexShrink: 0,
                    }}>
                      {initials(displayName(e))}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontSize: 14, fontWeight: 600,
                        overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                      }}>
                        {displayName(e)}
                        {isMe && <span style={{ color: "#a78bfa", fontWeight: 500 }}> · вы</span>}
                      </div>
                      <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 1 }}>
                        {e.coins.toLocaleString()} поинтов
                      </div>
                    </div>
                    <div style={{ fontSize: 22 }}>{prizeFor(e.rank)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div style={{ padding: "8px 16px 24px", display: "flex", flexDirection: "column", gap: 10 }}>
          {[
            { icon: "⚔️", color: "#3b82f6", title: "Играйте в Арене — 2X поинтов", desc: "30 вместо 15 за 1 TON чистого выигрыша" },
            { icon: "🎮", color: "#6366f1", title: "Играйте — получайте поинты", desc: "Solo-ставки · чистый выигрыш в Арене" },
            { icon: "🛒", color: "#14b8a6", title: "Покупайте и продавайте подарки", desc: "+1 поинт за каждый TON покупки или продажи" },
            { icon: "📥", color: "#a855f7", title: "Вносите подарки — +10 поинтов", desc: "За подарок, минус выводы" },
            { icon: "🍀", color: "#22c55e", title: "Lucky Buy — +3 поинта / TON", desc: "За ставку каждой попытки" },
            { icon: "⛏️", color: "#8b5cf6", title: "Lucky Craft — +3 поинта / TON", desc: "За оценку подарков в каждом крафте" },
          ].map((r) => (
            <div key={r.title} style={{
              display: "flex",
              gap: 12,
              alignItems: "flex-start",
              padding: "12px 14px",
              borderRadius: 14,
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.06)",
            }}>
              <div style={{
                width: 36, height: 36, borderRadius: 10,
                background: r.color + "22",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 18, flexShrink: 0,
              }}>
                {r.icon}
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>{r.title}</div>
                <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>{r.desc}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bottom buttons */}
      <div style={{
        position: "fixed",
        bottom: "calc(84px + env(safe-area-inset-bottom, 0px))",
        left: 0, right: 0,
        display: "flex",
        gap: 10,
        padding: "0 16px",
        zIndex: 50,
      }}>
        <button
          onClick={() => { haptic("light"); setLocation("/market"); }}
          style={{
            flex: 1,
            padding: "14px 0",
            borderRadius: 999,
            border: "none",
            background: "#fff",
            color: "#0f172a",
            fontSize: 15,
            fontWeight: 800,
            cursor: "pointer",
          }}
        >
          Торговать
        </button>
        <button
          onClick={() => { haptic("light"); setLocation("/pvp"); }}
          style={{
            flex: 1,
            padding: "14px 0",
            borderRadius: 999,
            border: "none",
            background: "linear-gradient(135deg, #3b82f6, #2563eb)",
            color: "#fff",
            fontSize: 15,
            fontWeight: 800,
            cursor: "pointer",
            boxShadow: "0 4px 16px rgba(37,99,235,0.4)",
          }}
        >
          Играть
        </button>
      </div>
    </div>
  );
}
