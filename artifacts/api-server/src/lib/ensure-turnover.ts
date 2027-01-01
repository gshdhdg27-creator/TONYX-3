import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

export async function ensureTurnoverTable() {
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS user_turnover (
        telegram_id text PRIMARY KEY,
        total_turnover_ton numeric(18,8) NOT NULL DEFAULT 0,
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    console.log("[turnover] table ensured");
  } catch (e) {
    console.error("[turnover] failed to ensure table", e);
  }
}

export async function addTurnover(telegramId: string, amount: number) {
  if (amount <= 0) return;
  try {
    await db.execute(sql`
      INSERT INTO user_turnover (telegram_id, total_turnover_ton, updated_at)
      VALUES (${telegramId}, ${amount}, now())
      ON CONFLICT (telegram_id)
      DO UPDATE SET 
        total_turnover_ton = user_turnover.total_turnover_ton + ${amount},
        updated_at = now()
    `);
  } catch (e) {
    console.error("[turnover] add failed", e);
  }
}

export async function getTurnover(telegramId: string): Promise<number> {
  try {
    const result = await db.execute(sql`
      SELECT total_turnover_ton FROM user_turnover WHERE telegram_id = ${telegramId}
    `);
    const row = (result as any).rows?.[0];
    return row ? Number(row.total_turnover_ton) : 0;
  } catch {
    return 0;
  }
}
