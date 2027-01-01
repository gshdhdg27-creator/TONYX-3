-- Add total_turnover_ton column if it doesn't exist
ALTER TABLE users ADD COLUMN IF NOT EXISTS total_turnover_ton numeric(18,8) NOT NULL DEFAULT 0;
