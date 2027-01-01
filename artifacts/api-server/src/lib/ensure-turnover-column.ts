import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

export async function ensureTotalTurnoverColumn() {
  try {
    await db.execute(sql`
      ALTER TABLE users 
      ADD COLUMN IF NOT EXISTS total_turnover_ton numeric(18,8) NOT NULL DEFAULT 0
    `);
    console.log("[migration] total_turnover_ton column ensured");
  } catch (e) {
    console.error("[migration] failed to ensure total_turnover_ton", e);
  }
}
