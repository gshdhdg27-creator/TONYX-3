import { pgTable, text, numeric, timestamp } from "drizzle-orm/pg-core";

export const userTurnoverTable = pgTable("user_turnover", {
  telegramId: text("telegram_id").primaryKey(),
  totalTurnoverTon: numeric("total_turnover_ton", { precision: 18, scale: 8 }).notNull().default("0"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
