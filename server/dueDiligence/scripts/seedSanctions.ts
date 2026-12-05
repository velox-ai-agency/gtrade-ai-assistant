import 'dotenv/config';
import { downloadAndPersistAllSanctions } from '../sanctionsStore';

async function main() {
  console.log('[Sanctions Seed] Downloading sanctions lists into storage...');
  const store = await downloadAndPersistAllSanctions();
  for (const list of store.lists) {
    console.log(
      `  - ${list.listId} (${list.name}): status=${list.status} records=${list.recordCount} version=${list.listVersion} date=${list.listDate}${list.error ? ` error=${list.error}` : ''}`
    );
  }
  console.log(
    `[Sanctions Seed] Saved ${store.entries.length} total entries (refreshedAt=${store.lastRefreshedAt}).`
  );
  const failed = store.lists.filter((l) => l.status !== 'loaded');
  if (failed.length > 0) {
    console.warn(
      `[Sanctions Seed] ${failed.length} list(s) failed to download. Re-run when upstream feeds are reachable or inspect network/URL overrides.`
    );
  }
}

main().catch((err) => {
  console.error('[Sanctions Seed] Fatal error:', err);
  process.exit(1);
});
