#!/usr/bin/env python3
"""Boss claim shows case key; revive TON is deducted and UI refreshes."""
from pathlib import Path


def patch_battle():
    p = Path("artifacts/api-server/src/routes/mini/battle.ts")
    t = p.read_text()
    if 'type: "boss_key"' in t and "deductedTon: costTon" in t:
        print("battle.ts already patched")
        return
    old_rewards = (
        '    const rewards: Array<{ type: "ton" | "tonyx" | "nft_fragment" | "nft_full"; amount?: number; nftId?: string; fragmentNftId?: string }> = [];\n'
        '    rewards.push({ type: "ton", amount: boss.rewardTon });\n'
        '    rewards.push({ type: "tonyx", amount: boss.rewardTonyx });'
    )
    new_rewards = (
        '    const rewards: Array<{ type: "ton" | "tonyx" | "nft_fragment" | "nft_full" | "boss_key"; amount?: number; nftId?: string; fragmentNftId?: string; bossLevel?: number }> = [];\n'
        '    // Case key is the primary boss reward (always)\n'
        '    rewards.push({ type: "boss_key", amount: 1, bossLevel });\n'
        '    rewards.push({ type: "ton", amount: boss.rewardTon });\n'
        '    rewards.push({ type: "tonyx", amount: boss.rewardTonyx });'
    )
    if old_rewards not in t:
        if 'type: "boss_key"' not in t:
            raise SystemExit("claim rewards block missing")
    else:
        t = t.replace(old_rewards, new_rewards, 1)

    old_revive = (
        '    if (method === "ton") {\n'
        '      const user = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);\n'
        '      if (!user) { res.status(404).json({ error: "User not found" }); return; }\n'
        '      const userTon = Number(user.ton);\n'
        '      if (userTon < cost.ton) { res.status(400).json({ error: "Not enough TON", need: cost.ton, have: userTon }); return; }\n'
        '      const newTon = userTon - cost.ton;\n'
        '      await Promise.all([\n'
        '        db.update(usersTable).set({ ton: String(newTon), updatedAt: new Date() }).where(eq(usersTable.telegramId, telegramId)),\n'
        '        db.update(miniUserBossStateTable).set({ respawnAt: null, reviveAdsWatched: 0, updatedAt: new Date() }).where(eq(miniUserBossStateTable.id, bossState.id)),\n'
        '      ]);\n'
        '      res.json({ ok: true, method: "ton", balances: { ton: newTon }, bossRespawnAt: null });\n'
        '      return;\n'
        '    }'
    )
    new_revive = (
        '    if (method === "ton") {\n'
        '      const costTon = Number(cost?.ton ?? 0);\n'
        '      if (!(costTon > 0)) { res.status(400).json({ error: "Invalid revive cost" }); return; }\n'
        '      const user = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);\n'
        '      if (!user) { res.status(404).json({ error: "User not found" }); return; }\n'
        '      const userTon = Number(user.ton);\n'
        '      if (!(userTon >= costTon)) { res.status(400).json({ error: "Not enough TON", need: costTon, have: userTon }); return; }\n'
        '      const newTon = Math.round((userTon - costTon) * 1e6) / 1e6;\n'
        '      await db.update(usersTable).set({ ton: String(newTon), updatedAt: new Date() }).where(eq(usersTable.telegramId, telegramId));\n'
        '      await db.update(miniUserBossStateTable).set({ respawnAt: null, reviveAdsWatched: 0, updatedAt: new Date() }).where(eq(miniUserBossStateTable.id, bossState.id));\n'
        '      // Re-read authoritative balance after write\n'
        '      const refreshed = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);\n'
        '      const finalTon = refreshed ? Number(refreshed.ton) : newTon;\n'
        '      res.json({ ok: true, method: "ton", balances: { ton: finalTon }, deductedTon: costTon, bossRespawnAt: null });\n'
        '      return;\n'
        '    }'
    )
    if old_revive in t:
        t = t.replace(old_revive, new_revive, 1)
    elif "deductedTon: costTon" not in t:
        raise SystemExit("revive block missing")
    p.write_text(t)
    print("patched battle.ts")


def patch_types():
    p = Path("artifacts/mini-app/src/types/game.ts")
    t = p.read_text()
    t = t.replace(
        'export type ChestRewardType = "ton" | "tonyx" | "nft_fragment" | "nft_full";',
        'export type ChestRewardType = "ton" | "tonyx" | "nft_fragment" | "nft_full" | "boss_key";',
    )
    old = (
        "export interface ChestReward {\n"
        "  type: ChestRewardType;\n"
        "  amount?: number;\n"
        "  nftId?: NftId;\n"
        "  fragmentNftId?: NftId;\n"
        "}"
    )
    new = (
        "export interface ChestReward {\n"
        "  type: ChestRewardType;\n"
        "  amount?: number;\n"
        "  nftId?: NftId;\n"
        "  fragmentNftId?: NftId;\n"
        "  /** Boss level for boss_key reward */\n"
        "  bossLevel?: number;\n"
        "}"
    )
    if old in t:
        t = t.replace(old, new, 1)
    p.write_text(t)
    print("patched types")


def patch_api():
    p = Path("artifacts/mini-app/src/lib/battleApi.ts")
    t = p.read_text()
    t = t.replace(
        'export type ChestReward = {\n'
        '  type: "ton" | "tonyx" | "nft_fragment" | "nft_full";\n'
        '  amount?: number;\n'
        '  nftId?: string;\n'
        '  fragmentNftId?: string;\n'
        '};',
        'export type ChestReward = {\n'
        '  type: "ton" | "tonyx" | "nft_fragment" | "nft_full" | "boss_key";\n'
        '  amount?: number;\n'
        '  nftId?: string;\n'
        '  fragmentNftId?: string;\n'
        '  bossLevel?: number;\n'
        '};',
    )
    if "deductedTon?" not in t:
        t = t.replace(
            "balances?: { ton: number };\n      bossRespawnAt:",
            "balances?: { ton: number };\n      deductedTon?: number;\n      bossRespawnAt:",
        )
    p.write_text(t)
    print("patched battleApi")


def patch_chest():
    p = Path("artifacts/mini-app/src/components/chest/ChestScreen.tsx")
    t = p.read_text()
    if 'r.type === "boss_key"' in t:
        print("ChestScreen already")
        return
    old = (
        "function rewardLabel(r: ChestReward): { label: string; val: string; icon: string } {\n"
        '  if (r.type === "ton")\n'
        '    return { icon: "💎", label: "TON", val: `+${r.amount?.toFixed(3)}` };'
    )
    new = (
        "function rewardLabel(r: ChestReward): { label: string; val: string; icon: string } {\n"
        '  if (r.type === "boss_key")\n'
        "    return {\n"
        '      icon: "🔑",\n'
        "      label: `Ключ от кейса (босс ${r.bossLevel ?? \"?\"})`,\n"
        "      val: `+${r.amount ?? 1}`,\n"
        "    };\n"
        '  if (r.type === "ton")\n'
        '    return { icon: "💎", label: "TON", val: `+${r.amount?.toFixed(3)}` };'
    )
    if old not in t:
        raise SystemExit("ChestScreen marker missing")
    p.write_text(t.replace(old, new, 1))
    print("patched ChestScreen")


def patch_store():
    p = Path("artifacts/mini-app/src/store/gameStore.ts")
    t = p.read_text()
    if "tonyx-balance-changed" in t and "deductedTon" in t:
        print("gameStore already")
        return
    old = (
        "      reviveBossWithTon: async (level) => {\n"
        "        try {\n"
        "          set({ lastError: null });\n"
        '          const res = await battleApi.revive(level, "ton");\n'
        "          const newRespawnAt = { ...get().bossRespawnAt };\n"
        "          delete newRespawnAt[level];\n"
        "          set({\n"
        "            balances: res.balances\n"
        "              ? { ...get().balances, ton: res.balances.ton }\n"
        "              : get().balances,\n"
        "            bossRespawnAt: newRespawnAt,\n"
        "          });\n"
        "        } catch (e) {\n"
        '          set({ lastError: e instanceof Error ? e.message : "Revive failed" });\n'
        "        }\n"
        "      },"
    )
    new = (
        "      reviveBossWithTon: async (level) => {\n"
        "        try {\n"
        "          set({ lastError: null });\n"
        '          const res = await battleApi.revive(level, "ton");\n'
        "          const newRespawnAt = { ...get().bossRespawnAt };\n"
        "          delete newRespawnAt[level];\n"
        '          if (res.balances && typeof res.balances.ton === "number") {\n'
        "            set({\n"
        "              balances: { ...get().balances, ton: res.balances.ton },\n"
        "              bossRespawnAt: newRespawnAt,\n"
        "            });\n"
        "          } else {\n"
        "            const costMap: Record<number, number> = { 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0, 5: 2.5 };\n"
        "            const cost = res.deductedTon ?? costMap[level] ?? 0;\n"
        "            const ton = Math.max(0, Math.round((get().balances.ton - cost) * 1e6) / 1e6);\n"
        "            set({ balances: { ...get().balances, ton }, bossRespawnAt: newRespawnAt });\n"
        "          }\n"
        "          try {\n"
        '            window.dispatchEvent(new CustomEvent("tonyx-balance-changed", { detail: { ton: get().balances.ton } }));\n'
        "          } catch { /* ignore */ }\n"
        "        } catch (e) {\n"
        '          set({ lastError: e instanceof Error ? e.message : "Revive failed" });\n'
        "        }\n"
        "      },"
    )
    if old not in t:
        raise SystemExit("reviveBossWithTon block missing")
    p.write_text(t.replace(old, new, 1))
    print("patched gameStore")


def patch_home():
    p = Path("artifacts/mini-app/src/pages/home.tsx")
    t = p.read_text()
    if "tonyx-balance-changed" in t:
        print("home already")
        return
    old = (
        "  const { data: profile } = useGetUserProfile(telegramId ?? \"\", {\n"
        "    query: {\n"
        "      enabled: !!telegramId,\n"
        "      refetchInterval: 30_000,\n"
        "      refetchOnWindowFocus: true,\n"
        "    },\n"
        "  } as Parameters<typeof useGetUserProfile>[1]);"
    )
    new = (
        "  const { data: profile, refetch: refetchProfile } = useGetUserProfile(telegramId ?? \"\", {\n"
        "    query: {\n"
        "      enabled: !!telegramId,\n"
        "      refetchInterval: 30_000,\n"
        "      refetchOnWindowFocus: true,\n"
        "    },\n"
        "  } as Parameters<typeof useGetUserProfile>[1]);\n"
        "\n"
        "  useEffect(() => {\n"
        "    const onBal = () => { void refetchProfile(); };\n"
        '    window.addEventListener("tonyx-balance-changed", onBal);\n'
        '    return () => window.removeEventListener("tonyx-balance-changed", onBal);\n'
        "  }, [refetchProfile]);"
    )
    if old not in t:
        raise SystemExit("home profile block missing")
    p.write_text(t.replace(old, new, 1))
    print("patched home")


patch_battle()
patch_types()
patch_api()
patch_chest()
patch_store()
patch_home()
print("DONE")
