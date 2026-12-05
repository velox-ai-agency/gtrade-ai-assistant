import 'dotenv/config';
import { runDailySanctionsRefreshJob } from '../sanctionsScheduler';

async function main() {
  const force = process.argv.includes('--force');
  const res = await runDailySanctionsRefreshJob({ force });
  console.log(
    `[Sanctions Refresh Job] refreshed=${res.refreshed} lastRefreshedAt=${res.store.lastRefreshedAt} totalEntries=${res.store.entries.length}`
  );
  for (const list of res.store.lists) {
    console.log(
      `  - ${list.listId}: status=${list.status} records=${list.recordCount} version=${list.listVersion} date=${list.listDate}`
    );
  }
}

main().catch((err) => {
  console.error('[Sanctions Refresh Job] Fatal error:', err);
  process.exit(1);
});
