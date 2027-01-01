import app from "./app";
import { logger } from "./lib/logger";
import { startDepositScanner } from "./services/depositScanner.js";
import { ensureNftCatalogRefreshStarted, refreshNftCatalogFromPortal } from "./lib/nft-catalog.js";
import { ensureTotalTurnoverColumn } from "./lib/ensure-turnover-column.js";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Ensure turnover column exists
  void ensureTotalTurnoverColumn();

  // NFT catalog: prices from portal, auto-add new gifts
  try {
    ensureNftCatalogRefreshStarted();
    void refreshNftCatalogFromPortal({ force: true }).then((r) => {
      logger.info({ ...r }, "NFT catalog portal sync");
    });
  } catch (e) {
    logger.error({ err: e }, "Failed to start NFT catalog refresh");
  }

  // Long-running process (Replit / dedicated server): scan deposits every 15s.
  // On Vercel serverless this path is unused — cron hits /api/cron/scan-deposits instead.
  try {
    startDepositScanner();
  } catch (e) {
    logger.error({ err: e }, "Failed to start deposit scanner");
  }
});
