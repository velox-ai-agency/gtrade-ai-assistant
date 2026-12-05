import { DEFAULT_DD_DATA_DIR, ExternalTransport } from './cacheAndTransport';
import {
  downloadAndPersistAllSanctions,
  loadSanctionsStore,
  PersistedSanctionsStore,
} from './sanctionsStore';

export const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function isSanctionsStoreStale(
  store: PersistedSanctionsStore | null,
  now = new Date()
): boolean {
  if (!store || !store.lastRefreshedAt) return true;
  const lastMs = Date.parse(store.lastRefreshedAt);
  if (Number.isNaN(lastMs)) return true;
  return now.getTime() - lastMs >= ONE_DAY_MS;
}

export async function runDailySanctionsRefreshJob(options?: {
  force?: boolean;
  dataDir?: string;
  transport?: ExternalTransport;
}): Promise<{ refreshed: boolean; store: PersistedSanctionsStore }> {
  const dataDir = options?.dataDir ?? DEFAULT_DD_DATA_DIR;
  const existing = await loadSanctionsStore(dataDir);

  if (!options?.force && !isSanctionsStoreStale(existing)) {
    return { refreshed: false, store: existing! };
  }

  const store = await downloadAndPersistAllSanctions({
    dataDir,
    transport: options?.transport,
  });
  return { refreshed: true, store };
}

let activeInterval: ReturnType<typeof setInterval> | null = null;

export function startSanctionsRefreshScheduler(options?: {
  dataDir?: string;
  intervalMs?: number;
  runIfStaleOnBoot?: boolean;
}): () => void {
  if (activeInterval) {
    return () => {
      if (activeInterval) {
        clearInterval(activeInterval);
        activeInterval = null;
      }
    };
  }

  const dataDir = options?.dataDir ?? DEFAULT_DD_DATA_DIR;
  const intervalMs = options?.intervalMs ?? ONE_DAY_MS;

  if (options?.runIfStaleOnBoot) {
    loadSanctionsStore(dataDir)
      .then((store) => {
        if (store && isSanctionsStoreStale(store)) {
          return runDailySanctionsRefreshJob({ dataDir, force: true });
        }
        return null;
      })
      .catch((err) => {
        console.warn('[Sanctions Scheduler] Boot refresh skipped:', err);
      });
  }

  activeInterval = setInterval(() => {
    runDailySanctionsRefreshJob({ dataDir, force: true })
      .then((res) => {
        const loadedCount = res.store.lists.filter((l) => l.status === 'loaded').length;
        console.log(
          `[Sanctions Scheduler] Daily refresh complete: ${loadedCount}/${res.store.lists.length} lists loaded (${res.store.entries.length} entries)`
        );
      })
      .catch((err) => {
        console.error('[Sanctions Scheduler] Daily refresh error:', err);
      });
  }, intervalMs);

  activeInterval.unref();

  return () => {
    if (activeInterval) {
      clearInterval(activeInterval);
      activeInterval = null;
    }
  };
}
