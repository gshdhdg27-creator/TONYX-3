#!/usr/bin/env python3
"""Boss claim reward = case key only (no TON/TONYX/NFT)."""
from pathlib import Path

p = Path("artifacts/api-server/src/routes/mini/battle.ts")
t = p.read_text()

if "Boss kill reward = case key only" in t:
    print("already key-only")
    raise SystemExit(0)

markers = [
    (
        '    const rewards: Array<{ type: "ton" | "tonyx" | "nft_fragment" | "nft_full" | "boss_key"; amount?: number; nftId?: string; fragmentNftId?: string; bossLevel?: number }> = [];\n'
        '    // Case key is the primary boss reward (always)\n'
        '    rewards.push({ type: "boss_key", amount: 1, bossLevel });\n'
        '    rewards.push({ type: "ton", amount: boss.rewardTon });\n'
        '    rewards.push({ type: "tonyx", amount: boss.rewardTonyx });\n'
        "    const roll = Math.random();\n"
        "    if (roll < NFT_FULL_DROP_CHANCE) {\n"
        "      rewards.push({ type: \"nft_full\", nftId: NFT_IDS[Math.floor(Math.random() * NFT_IDS.length)] });\n"
        "    } else if (roll < NFT_FULL_DROP_CHANCE + NFT_FRAGMENT_DROP_CHANCE) {\n"
        "      rewards.push({ type: \"nft_fragment\", fragmentNftId: NFT_IDS[Math.floor(Math.random() * NFT_IDS.length)] });\n"
        "    }\n"
    ),
    (
        '    const rewards: Array<{ type: "ton" | "tonyx" | "nft_fragment" | "nft_full"; amount?: number; nftId?: string; fragmentNftId?: string }> = [];\n'
        '    rewards.push({ type: "ton", amount: boss.rewardTon });\n'
        '    rewards.push({ type: "tonyx", amount: boss.rewardTonyx });\n'
        "    const roll = Math.random();\n"
        "    if (roll < NFT_FULL_DROP_CHANCE) {\n"
        "      rewards.push({ type: \"nft_full\", nftId: NFT_IDS[Math.floor(Math.random() * NFT_IDS.length)] });\n"
        "    } else if (roll < NFT_FULL_DROP_CHANCE + NFT_FRAGMENT_DROP_CHANCE) {\n"
        "      rewards.push({ type: \"nft_fragment\", fragmentNftId: NFT_IDS[Math.floor(Math.random() * NFT_IDS.length)] });\n"
        "    }\n"
    ),
]

new_head = (
    "    // Boss kill reward = case key only (no TON / TONYX / NFT)\n"
    '    const rewards: Array<{ type: "boss_key"; amount?: number; bossLevel?: number }> = [\n'
    "      { type: \"boss_key\", amount: 1, bossLevel },\n"
    "    ];\n"
)

replaced = False
for old_head in markers:
    if old_head in t:
        t = t.replace(old_head, new_head, 1)
        replaced = True
        break

if not replaced:
    raise SystemExit("rewards head not found")

old_body = (
    "    const user = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);\n"
    '    if (!user) { res.status(404).json({ error: "User not found" }); return; }\n'
    "    let newTon = Number(user.ton);\n"
    "    let newTonyx = user.tonyxCoins;\n"
    "    for (const r of rewards) {\n"
    '      if (r.type === "ton" && r.amount) newTon += r.amount;\n'
    '      if (r.type === "tonyx" && r.amount) newTonyx += r.amount;\n'
    "    }\n"
    "    let nftRow = await db.select().from(miniNftInventoryTable).where(eq(miniNftInventoryTable.telegramId, telegramId)).then((r) => r[0] ?? null);\n"
    "    if (!nftRow) {\n"
    "      await db.insert(miniNftInventoryTable).values({ telegramId });\n"
    "      nftRow = await db.select().from(miniNftInventoryTable).where(eq(miniNftInventoryTable.telegramId, telegramId)).then((r) => r[0]!);\n"
    "    }\n"
    "    const fragments = { ...(nftRow.fragments as Record<string, number>) };\n"
    "    const assembled = [...(nftRow.assembled as string[])];\n"
    "    for (const r of rewards) {\n"
    '      if (r.type === "nft_fragment" && r.fragmentNftId) {\n'
    "        const id = r.fragmentNftId;\n"
    "        fragments[id] = (fragments[id] ?? 0) + 1;\n"
    "        if (fragments[id] >= NFT_FRAGMENTS_NEEDED && !assembled.includes(id)) {\n"
    "          assembled.push(id);\n"
    "          fragments[id] = 0;\n"
    "        }\n"
    "      }\n"
    "      if (r.type === \"nft_full\" && r.nftId && !assembled.includes(r.nftId)) assembled.push(r.nftId);\n"
    "    }\n"
)

new_body = (
    "    const user = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);\n"
    '    if (!user) { res.status(404).json({ error: "User not found" }); return; }\n'
    "    const newTon = Number(user.ton);\n"
    "    const newTonyx = user.tonyxCoins;\n"
    "    let nftRow = await db.select().from(miniNftInventoryTable).where(eq(miniNftInventoryTable.telegramId, telegramId)).then((r) => r[0] ?? null);\n"
    "    if (!nftRow) {\n"
    "      await db.insert(miniNftInventoryTable).values({ telegramId });\n"
    "      nftRow = await db.select().from(miniNftInventoryTable).where(eq(miniNftInventoryTable.telegramId, telegramId)).then((r) => r[0]!);\n"
    "    }\n"
    "    const fragments = { ...(nftRow.fragments as Record<string, number>) };\n"
    "    const assembled = [...(nftRow.assembled as string[])];\n"
)

if old_body not in t:
    raise SystemExit("claim body not found")
t = t.replace(old_body, new_body, 1)

old_save = (
    "    await Promise.all([\n"
    "      db.update(usersTable).set({ ton: String(newTon), tonyxCoins: newTonyx, updatedAt: new Date() }).where(eq(usersTable.telegramId, telegramId)),\n"
    "      db.update(miniNftInventoryTable).set({ fragments, assembled, updatedAt: new Date() }).where(eq(miniNftInventoryTable.telegramId, telegramId)),\n"
    '      db.update(miniBattlesTable).set({ status: "claimed", rewards, claimedAt: new Date() }).where(eq(miniBattlesTable.id, battleId)),\n'
    "    ]);\n"
)
new_save = (
    '    await db.update(miniBattlesTable).set({ status: "claimed", rewards, claimedAt: new Date() }).where(eq(miniBattlesTable.id, battleId));\n'
)
if old_save not in t:
    raise SystemExit("claim save block not found")
t = t.replace(old_save, new_save, 1)

p.write_text(t)
if p.read_text().count("{") != p.read_text().count("}"):
    raise SystemExit("brace mismatch")
print("patched battle.ts key-only claim")
