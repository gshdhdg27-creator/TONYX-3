import { tr } from "@/lib/tr";
import { useState, useCallback, useRef, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMiniTasks,
  getGetMiniTasksQueryKey,
  useCompleteMiniTask,
  useGetUserProfile,
  getGetUserProfileQueryKey,
  useGetMiniEarnStatus,
  getGetMiniEarnStatusQueryKey,
  useRecordMiniAdWatch,
} from "@workspace/api-client-react";
import { showRewardedAd, ADSGRAM_BLOCK_ID, type AdError } from "@/lib/adsgram";
import { useTelegram, haptic, hapticNotify } from "@/lib/telegram";
import { useLang } from "@/lib/LanguageContext";
import { useLocation } from "wouter";

const BLOCK_ID = ADSGRAM_BLOCK_ID;

function Toast({ msg, type }: { msg: string; type: "success" | "error" }) {
  return (
    <div style={{
      position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)",
      background: type === "success" ? "rgba(22,163,74,0.9)" : "rgba(220,38,38,0.9)",
      color: "#fff", padding: "12px 20px", borderRadius: 12,
      fontSize: 14, fontWeight: 600, zIndex: 9999, maxWidth: "calc(100% - 32px)",
      textAlign: "center",
    }}>{msg}</div>
  );
}

function removeAdsgramOverlays(snapshot: Set<Element>) {
  try {
    Array.from(document.body.children).forEach(el => { if (!snapshot.has(el)) el.remove(); });
    document.querySelectorAll('[id*="adsgram"],[class*="adsgram"],[data-adsgram],iframe[src*="adsgram"]')
      .forEach(el => {
        let t: Element | null = el;
        while (t?.parentElement && t.parentElement !== document.body) t = t.parentElement;
        t?.remove();
      });
  } catch {}
}

const TYPE_ICONS: Record<string, string> = {
  subscribe: "📢", follow: "👤", visit: "🔗", social: "📱", custom: "⚡",
};

export default function TasksPage() {
  const { telegramId, isInTelegram } = useTelegram();
  const { t, lang } = useLang();
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const [justEarned, setJustEarned] = useState(0);
  const [justEarnedTonyx, setJustEarnedTonyx] = useState(0);
  const [countdown, setCountdown] = useState(0);
  const [tab, setTab] = useState<"tasks" | "achievements">("tasks");
  const [achievements, setAchievements] = useState<any[]>([]);
  const [achLoading, setAchLoading] = useState(false);
  const bodySnapshotRef = useRef<Set<Element>>(new Set());

  const showToast = useCallback((msg: string, type: "success" | "error") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const loadAchievements = useCallback(async () => {
    if (!telegramId) return;
    setAchLoading(true);
    try {
      const r = await fetch(`/api/mini/tasks/achievements/${telegramId}`);
      const d = await r.json();
      setAchievements(d.achievements ?? []);
    } catch (e) {
      console.error(e);
    } finally {
      setAchLoading(false);
    }
  }, [telegramId]);

  useEffect(() => {
    if (tab === "achievements") loadAchievements();
  }, [tab, loadAchievements]);

  const claimAchievement = async (mageId: string) => {
    if (!telegramId) return;
    haptic("medium");
    try {
      const r = await fetch("/api/mini/tasks/achievements/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId, mageId }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Ошибка");
      showToast(`✅ Получена карточка: ${d.name}`, "success");
      loadAchievements();
    } catch (e: any) {
      showToast(e.message || "Ошибка", "error");
    }
  };

  const { data: tasksData, isLoading } = useGetMiniTasks(telegramId ?? "", {
    query: { enabled: !!telegramId, refetchInterval: 15000 } as any,
  });
  const { data: profile } = useGetUserProfile(telegramId ?? "", {
    query: { enabled: !!telegramId, refetchInterval: 10000 } as any,
  });
  const { data: earnStatus } = useGetMiniEarnStatus(telegramId ?? "", {
    query: { enabled: !!telegramId, refetchInterval: 10000 } as any,
  });

  useEffect(() => {
    const serverCooldown = earnStatus?.cooldownSeconds ?? 0;
    if (serverCooldown > 0) setCountdown(serverCooldown);
  }, [earnStatus?.cooldownSeconds]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          qc.invalidateQueries({ queryKey: getGetMiniEarnStatusQueryKey(telegramId ?? "") });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown > 0]);

  const recordWatch = useRecordMiniAdWatch({
    mutation: {
      onSuccess: (data) => {
        const tonEarned   = (data as unknown as { tonEarned?: number }).tonEarned ?? 0;
        const tonyxEarned = (data as unknown as { tonyxEarned?: number }).tonyxEarned ?? 0;
        hapticNotify("success");
        setJustEarned(tonEarned);
        setJustEarnedTonyx(tonyxEarned);
        showToast(
          tonyxEarned > 0 ? `+${tonEarned} TON +${tonyxEarned} TONYX` : t.tasks.toastEarnedTon(tonEarned),
          "success"
        );
        qc.invalidateQueries({ queryKey: getGetMiniEarnStatusQueryKey(telegramId ?? "") });
        qc.invalidateQueries({ queryKey: getGetUserProfileQueryKey(telegramId ?? "") });
        setTimeout(() => { setJustEarned(0); setJustEarnedTonyx(0); }, 2500);
      },
      onError: (e: unknown) => {
        hapticNotify("error");
        showToast((e as { data?: { error?: string } })?.data?.error ?? tr(lang, 'Ошибка сервера'), "error");
      },
    },
  });

  const handleWatch = useCallback(async () => {
    haptic("medium");
    if (!isInTelegram) { showToast(t.tasks.errTelegram, "error"); return; }
    if (!telegramId) { showToast(t.tasks.errProfile, "error"); return; }

    bodySnapshotRef.current = new Set(Array.from(document.body.children));

    await showRewardedAd({
      blockId: BLOCK_ID,
      onReward: () => {
        recordWatch.mutate({ data: { telegramId, blockId: BLOCK_ID } });
      },
      onSkip: () => {
        removeAdsgramOverlays(bodySnapshotRef.current);
        showToast(t.tasks.errSkip, "error");
      },
      onError: (err: AdError) => {
        removeAdsgramOverlays(bodySnapshotRef.current);
        console.error("[AdsGram] error:", err.reason, err.description);
        if (err.reason === "no_ads") showToast(t.tasks.errNoAds, "error");
        else if (err.reason === "not_loaded") showToast(t.tasks.errNotLoaded, "error");
        else if (err.reason === "network") showToast(t.tasks.errNetwork, "error");
        else showToast(t.tasks.errGeneric, "error");
      },
    });
  }, [isInTelegram, telegramId, showToast, recordWatch, t]);

  const completeTask = useCompleteMiniTask({
    mutation: {
      onSuccess: (data) => {
        hapticNotify("success");
        const tonEarned = (data as unknown as { tonEarned?: number }).tonEarned ?? 0;
        const msg = tonEarned > 0
          ? `${data.taskTitle} +${data.tonyxEarned} TONYX +${tonEarned} TON ✅`
          : `${data.taskTitle} +${data.tonyxEarned} TONYX ✅`;
        showToast(msg, "success");
        qc.invalidateQueries({ queryKey: getGetMiniTasksQueryKey(telegramId ?? "") });
        qc.invalidateQueries({ queryKey: getGetUserProfileQueryKey(telegramId ?? "") });
      },
      onError: (e: unknown) => {
        hapticNotify("error");
        showToast((e as { data?: { error?: string } })?.data?.error ?? tr(lang, 'Ошибка'), "error");
      },
    },
  });

  const tasks = tasksData?.tasks ?? [];
  const pending = tasks.filter(t => !t.completed);
  const done = tasks.filter(t => t.completed);

  const handleComplete = (id: number, link?: string | null) => {
    if (!telegramId) return;
    haptic("medium");
    if (link) {
      window.open(link, "_blank");
      setTimeout(() => completeTask.mutate({ id, data: { telegramId } }), 1500);
    } else {
      completeTask.mutate({ id, data: { telegramId } });
    }
  };

  const canWatch = earnStatus?.canWatch ?? false;
  const watched = earnStatus?.adsWatchedToday ?? 0;
  const limit = earnStatus?.dailyLimit ?? 100;
  const rewardTon   = (earnStatus as unknown as { minTon?: number })?.minTon ?? 0;
  const rewardTonyx = (earnStatus as unknown as { rewardTonyx?: number })?.rewardTonyx ?? 0;

  const btnLabel = recordWatch.isPending
    ? t.tasks.processing
    : countdown > 0
      ? t.tasks.cooldown(countdown)
      : watched >= limit
        ? t.tasks.limitDone
        : t.tasks.watchBtn;

  const btnActive = canWatch && !!telegramId && !recordWatch.isPending;

  return (
    <div style={{ padding: "52px 16px 16px" }}>
      {toast && <Toast msg={toast.msg} type={toast.type} />}

      <button
        type="button"
        onClick={() => { haptic("light"); setLocation("/profile"); }}
        style={{
          position: "fixed", top: 10, left: 10, zIndex: 210,
          display: "inline-flex", alignItems: "center", gap: 5,
          padding: "7px 12px", borderRadius: 20,
          border: "1px solid rgba(255,255,255,0.18)",
          background: "#000",
          color: "#fff", fontSize: 13, fontWeight: 700,
          fontFamily: "inherit", cursor: "pointer",
          boxShadow: "0 2px 12px rgba(0,0,0,0.5)",
        }}
      >
        ← {lang === "en" ? "Back" : tr(lang, 'Назад')}
      </button>

      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 22, fontWeight: 700 }}>{t.tasks.title}</div>
        <div style={{ fontSize: 13, color: "#64748b" }}>{t.tasks.subtitle}</div>
      </div>

      {/* Filter tabs */}
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button
          onClick={() => setTab("tasks")}
          style={{
            flex: 1, padding: "10px 0", borderRadius: 12, border: "none",
            background: tab === "tasks" ? "linear-gradient(135deg,#1e3a8a,#2563eb)" : "rgba(255,255,255,0.05)",
            color: tab === "tasks" ? "#fff" : "#64748b",
            fontWeight: 700, fontSize: 14, cursor: "pointer",
          }}
        >
          Задания
        </button>
        <button
          onClick={() => setTab("achievements")}
          style={{
            flex: 1, padding: "10px 0", borderRadius: 12, border: "none",
            background: tab === "achievements" ? "linear-gradient(135deg,#7c3aed,#a855f7)" : "rgba(255,255,255,0.05)",
            color: tab === "achievements" ? "#fff" : "#64748b",
            fontWeight: 700, fontSize: 14, cursor: "pointer",
          }}
        >
          Достижения
        </button>
      </div>

      {tab === "tasks" && (
        <>
          <div data-tour="tasks-watchad" style={{
            background: "linear-gradient(135deg, rgba(30,58,143,0.35), rgba(37,99,235,0.15))",
            border: "1px solid rgba(96,165,250,0.3)",
            borderRadius: 18, padding: "16px 16px", marginBottom: 20,
            boxShadow: "0 0 24px rgba(37,99,235,0.15)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <div style={{ fontSize: 24 }}>📺</div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: "#f1f5f9" }}>{t.tasks.watchAd}</div>
                <div style={{ fontSize: 11, color: "#93c5fd" }}>{t.tasks.perView}</div>
              </div>
              <div style={{ marginLeft: "auto", textAlign: "right" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#60a5fa", fontVariantNumeric: "tabular-nums" }}>
                  {watched}/{limit}
                </div>
                <div style={{ fontSize: 10, color: "#475569" }}>{t.tasks.today}</div>
              </div>
            </div>

            <div style={{ height: 6, borderRadius: 3, background: "rgba(30,58,143,0.3)", overflow: "hidden", marginBottom: 12 }}>
              <div style={{
                height: "100%", width: `${Math.min(100, (watched / limit) * 100)}%`,
                background: "linear-gradient(90deg, #2563eb, #60a5fa)",
                borderRadius: 3, transition: "width 0.5s",
              }} />
            </div>

            {(justEarned > 0 || justEarnedTonyx > 0) && (
              <div style={{
                fontSize: 28, fontWeight: 900, color: "#4ade80", textAlign: "center",
                marginBottom: 10, animation: "bounceIn 0.3s ease-out",
                textShadow: "0 0 16px rgba(74,222,128,0.6)",
              }}>
                {justEarned > 0 && <>+{justEarned} TON</>}
                {justEarned > 0 && justEarnedTonyx > 0 && " "}
                {justEarnedTonyx > 0 && <>+{justEarnedTonyx} TONYX</>}
              </div>
            )}

            <button
              onClick={handleWatch}
              disabled={!btnActive}
              className={btnActive ? "pulse-glow" : ""}
              style={{
                width: "100%", padding: "16px 0", borderRadius: 14, border: "none",
                background: btnActive
                  ? "linear-gradient(135deg, #1e3a8a 0%, #2563eb 50%, #60a5fa 100%)"
                  : "rgba(30,58,143,0.2)",
                color: btnActive ? "#fff" : "#475569",
                fontSize: 16, fontWeight: 800, letterSpacing: "0.1em",
                fontFamily: "inherit", cursor: btnActive ? "pointer" : "not-allowed",
                boxShadow: btnActive ? "0 0 24px rgba(37,99,235,0.4)" : "none",
                transition: "all 0.2s",
              }}
            >
              {btnLabel}
            </button>

            <div style={{ textAlign: "center", marginTop: 8, fontSize: 11, color: "#334155" }}>
              {t.tasks.totalToday} <b style={{ color: "#fbbf24" }}>+{(watched * rewardTon).toFixed(4)} TON</b>
            </div>
          </div>

          {isLoading ? (
            <div style={{ textAlign: "center", color: "#64748b", padding: "32px 0" }}>{t.tasks.loading}</div>
          ) : pending.length === 0 && done.length === 0 ? (
            <div style={{
              background: "rgba(17,24,39,0.8)", border: "1px solid rgba(30,58,143,0.2)",
              borderRadius: 16, padding: 32, textAlign: "center",
            }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
              <div style={{ fontSize: 16, fontWeight: 600, color: "#f1f5f9" }}>{t.tasks.noTasks}</div>
              <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>{t.tasks.noTasksSub}</div>
            </div>
          ) : (
            <>
              {pending.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 13, color: "#64748b", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600 }}>
                    {t.tasks.available(pending.length)}
                  </div>
                  {pending.map(task => (
                    <div key={task.id} style={{
                      background: "rgba(17,24,39,0.9)", border: "1px solid rgba(30,58,143,0.3)",
                      borderRadius: 14, padding: 14, marginBottom: 8,
                      display: "flex", alignItems: "center", gap: 12,
                    }}>
                      <div style={{ fontSize: 28, minWidth: 40, textAlign: "center" }}>
                        {TYPE_ICONS[task.type] ?? "⚡"}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 15, fontWeight: 600, color: "#f1f5f9" }}>{task.title}</div>
                        {task.description && (
                          <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>{task.description}</div>
                        )}
                        <div style={{ display: "flex", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
                          {(task.reward ?? 0) > 0 && (
                            <span style={{ fontSize: 12, color: "#60a5fa", fontWeight: 600 }}>+{task.reward} TONYX</span>
                          )}
                          {(task as { rewardTon?: number | null }).rewardTon && (task as { rewardTon?: number | null }).rewardTon! > 0 && (
                            <span style={{ fontSize: 12, color: "#fbbf24", fontWeight: 700 }}>+{(task as { rewardTon?: number | null }).rewardTon} TON</span>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => handleComplete(task.id, task.link)}
                        disabled={completeTask.isPending}
                        style={{
                          background: "linear-gradient(135deg, #1e3a8a, #2563eb)",
                          color: "#fff", border: "none", borderRadius: 10,
                          padding: "8px 14px", fontSize: 13, fontWeight: 600,
                          fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap",
                        }}
                      >
                        {task.link ? t.tasks.go : t.tasks.claim}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {done.length > 0 && (
                <div>
                  <div style={{ fontSize: 13, color: "#64748b", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600 }}>
                    {t.tasks.completed(done.length)}
                  </div>
                  {done.map(task => (
                    <div key={task.id} style={{
                      background: "rgba(17,24,39,0.6)", border: "1px solid rgba(30,58,143,0.15)",
                      borderRadius: 14, padding: 14, marginBottom: 8,
                      display: "flex", alignItems: "center", gap: 12, opacity: 0.6,
                    }}>
                      <div style={{ fontSize: 24, minWidth: 40, textAlign: "center" }}>✅</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 14, fontWeight: 500, color: "#94a3b8", textDecoration: "line-through" }}>{task.title}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}

      {tab === "achievements" && (
        <div>
          <div style={{ fontSize: 13, color: "#64748b", marginBottom: 12, textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600 }}>
            Редкие карточки за достижения
          </div>
          {achLoading ? (
            <div style={{ textAlign: "center", color: "#64748b", padding: 32 }}>Загрузка…</div>
          ) : achievements.length === 0 ? (
            <div style={{ textAlign: "center", color: "#64748b", padding: 32 }}>Нет достижений</div>
          ) : (
            achievements.map((ach) => (
              <div key={ach.mageId} style={{
                background: "rgba(17,24,39,0.9)",
                border: "1px solid rgba(168,85,247,0.3)",
                borderRadius: 14, padding: 14, marginBottom: 10,
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "#f1f5f9" }}>{ach.name}</div>
                  <div style={{ fontSize: 12, color: ach.owned ? "#4ade80" : "#a78bfa" }}>
                    {ach.owned ? "✅ Получена" : ach.canClaim ? "Доступно" : `${ach.progress}/${ach.requirement}`}
                  </div>
                </div>
                <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 8 }}>{ach.description}</div>
                <div style={{ height: 4, borderRadius: 2, background: "rgba(255,255,255,0.1)", overflow: "hidden", marginBottom: 10 }}>
                  <div style={{
                    height: "100%", width: `${(ach.progress / ach.requirement) * 100}%`,
                    background: "linear-gradient(90deg,#7c3aed,#a855f7)",
                  }} />
                </div>
                {ach.canClaim && !ach.owned && (
                  <button
                    onClick={() => claimAchievement(ach.mageId)}
                    style={{
                      width: "100%", padding: "10px 0", borderRadius: 10, border: "none",
                      background: "linear-gradient(135deg,#7c3aed,#a855f7)",
                      color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer",
                    }}
                  >
                    Получить карточку
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
