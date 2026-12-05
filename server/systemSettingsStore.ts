import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import {
  AppEnvironmentMode,
  EffectiveRuntimeSummary,
  LiveAiProvider,
  LiveDatabaseTarget,
  ServerSecretsReadiness,
  SystemRuntimeSettings,
  SystemRuntimeSettingsPayload,
  UpdateSystemRuntimeSettingsInput,
} from '../src/types/systemSettings';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const SETTINGS_PATH = path.join(DATA_DIR, 'system-settings.json');

const DEFAULT_SETTINGS: SystemRuntimeSettings = {
  mode: 'demo',
  liveProvider: 'hermes',
  hermesBaseUrl: '',
  hermesRuntimeMode: 'live',
  customLlmBaseUrl: '',
  customLlmModel: 'gpt-4o-mini',
  requestTimeoutMs: 15000,
  databaseTarget: 'local_json',
  updatedAt: null,
};

function isPlaceholderSecret(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  return (
    trimmed === 'MY_HERMES_API_SERVER_KEY' ||
    trimmed === 'MY_API_SERVER_KEY' ||
    trimmed === 'MY_GEMINI_API_KEY' ||
    trimmed === 'MY_LIVE_LLM_API_KEY' ||
    trimmed === 'MY_DATABASE_URL'
  );
}

export function readServerSecretsReadiness(): ServerSecretsReadiness {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const apiServerEnabled = process.env.API_SERVER_ENABLED !== 'false';
  const hermesKey = (
    process.env.API_SERVER_KEY ||
    process.env.HERMES_API_KEY ||
    ''
  ).trim();
  const hermesEnvUrl = apiServerEnabled
    ? (
        process.env.HERMES_BASE_URL ||
        process.env.API_SERVER_URL ||
        process.env.HERMES_API_URL ||
        ''
      ).trim()
    : '';
  const customLlmKey = (
    process.env.LIVE_LLM_API_KEY ||
    process.env.OPENAI_API_KEY ||
    ''
  ).trim();
  const customLlmEnvUrl = (process.env.LIVE_LLM_BASE_URL || '').trim();
  const dbUrl = (process.env.DATABASE_URL || '').trim();

  return {
    hasGeminiApiKey: !isPlaceholderSecret(geminiKey),
    hasHermesApiKey: !isPlaceholderSecret(hermesKey),
    hasHermesEnvUrl: Boolean(hermesEnvUrl),
    hasCustomLlmApiKey: !isPlaceholderSecret(customLlmKey),
    hasCustomLlmEnvUrl: Boolean(customLlmEnvUrl),
    hasDatabaseUrl: !isPlaceholderSecret(dbUrl),
  };
}

function isPrivateOrRestrictedHost(hostname: string): boolean {
  const cleanHost = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!cleanHost) return true;

  if (
    cleanHost === 'localhost' ||
    cleanHost.endsWith('.localhost') ||
    cleanHost === 'metadata.google.internal' ||
    cleanHost.endsWith('.internal') ||
    cleanHost === '0.0.0.0'
  ) {
    return true;
  }

  const ipVersion = net.isIP(cleanHost);
  if (ipVersion === 4) {
    const parts = cleanHost.split('.').map((p) => Number(p));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 127) return true; // loopback
    if (a === 10) return true; // RFC1918 10.0.0.0/8
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918 172.16.0.0/12
    if (a === 192 && b === 168) return true; // RFC1918 192.168.0.0/16
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 100 && b === 100) return true; // Alibaba cloud metadata
    if (a === 0) return true;
  } else if (ipVersion === 6) {
    if (
      cleanHost === '::1' ||
      cleanHost === '::' ||
      cleanHost.startsWith('fe80:') ||
      cleanHost.startsWith('fc') ||
      cleanHost.startsWith('fd')
    ) {
      return true;
    }
  }

  return false;
}

export function validateExternalAiBaseUrl(
  rawUrl: string,
  fieldLabel: string
): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    const err = new Error(`${fieldLabel} must be a valid http or https URL.`);
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'INVALID_ENDPOINT_URL';
    throw err;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    const err = new Error(`${fieldLabel} must use the http or https scheme.`);
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'INVALID_ENDPOINT_SCHEME';
    throw err;
  }

  if (parsed.username || parsed.password) {
    const err = new Error(`${fieldLabel} must not embed credentials in the URL.`);
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'INVALID_ENDPOINT_CREDENTIALS';
    throw err;
  }

  const allowPrivateHosts = process.env.ALLOW_PRIVATE_AI_HOSTS === 'true';
  if (!allowPrivateHosts && isPrivateOrRestrictedHost(parsed.hostname)) {
    const err = new Error(
      `${fieldLabel} cannot point to localhost, loopback, private network, or metadata addresses. Use a public HTTPS endpoint or configure local/self-hosted URLs via server environment variables.`
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'RESTRICTED_ENDPOINT_HOST';
    throw err;
  }

  return parsed.toString().replace(/\/+$/, '');
}

async function readPersistedSettingsFile(): Promise<Partial<SystemRuntimeSettings> | null> {
  try {
    const raw = await fs.readFile(SETTINGS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SystemRuntimeSettings>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    return null;
  }
}

export async function writePersistedSettingsFile(
  settings: SystemRuntimeSettings
): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${SETTINGS_PATH}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(settings, null, 2), 'utf8');
  await fs.rename(tempPath, SETTINGS_PATH);
}

let cachedEnvProbe: { url: string; reachable: boolean; checkedAt: number } | null = null;

async function isEnvHermesGatewayReachable(rawUrl: string): Promise<boolean> {
  const url = rawUrl.trim().replace(/\/+$/, '');
  if (!url) return false;
  const now = Date.now();
  if (
    cachedEnvProbe &&
    cachedEnvProbe.url === url &&
    now - cachedEnvProbe.checkedAt < 15000
  ) {
    return cachedEnvProbe.reachable;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 700);
  let reachable = false;
  try {
    const res = await fetch(`${url}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    reachable = res.status > 0;
  } catch {
    reachable = false;
  } finally {
    clearTimeout(timer);
  }
  cachedEnvProbe = { url, reachable, checkedAt: now };
  return reachable;
}

export async function getSystemRuntimeSettingsPayload(): Promise<SystemRuntimeSettingsPayload> {
  const persisted = await readPersistedSettingsFile();
  const secretsReadiness = readServerSecretsReadiness();

  const apiServerEnabled = process.env.API_SERVER_ENABLED !== 'false';
  const envHermesUrl = apiServerEnabled
    ? (
        process.env.HERMES_BASE_URL ||
        process.env.API_SERVER_URL ||
        process.env.HERMES_API_URL ||
        ''
      ).trim()
    : '';

  let mode: AppEnvironmentMode = DEFAULT_SETTINGS.mode;
  let sourceOfMode: EffectiveRuntimeSummary['sourceOfMode'] = 'demo_default';

  if (persisted && (persisted.mode === 'demo' || persisted.mode === 'live')) {
    mode = persisted.mode;
    sourceOfMode = 'persisted_settings';
  } else if (secretsReadiness.hasHermesEnvUrl) {
    const useHermesDefault =
      !secretsReadiness.hasGeminiApiKey ||
      (await isEnvHermesGatewayReachable(envHermesUrl));
    if (useHermesDefault) {
      // Preserve automated HERMES_BASE_URL test harness expectations when no explicit settings file pins demo mode
      mode = 'live';
      sourceOfMode = 'env_hermes_default';
    }
  }

  const liveProvider: LiveAiProvider =
    persisted?.liveProvider === 'custom_llm' ||
    persisted?.liveProvider === 'gemini' ||
    persisted?.liveProvider === 'hermes'
      ? persisted.liveProvider
      : secretsReadiness.hasCustomLlmEnvUrl && !secretsReadiness.hasHermesEnvUrl
        ? 'custom_llm'
        : 'hermes';

  const hermesRuntimeMode: 'live' | 'stub' =
    persisted?.hermesRuntimeMode === 'stub' ||
    (!persisted?.hermesRuntimeMode && process.env.HERMES_RUNTIME_MODE === 'stub')
      ? 'stub'
      : 'live';

  const timeoutRaw = Number(persisted?.requestTimeoutMs ?? process.env.HERMES_TIMEOUT_MS);
  const requestTimeoutMs =
    Number.isFinite(timeoutRaw) && timeoutRaw >= 2000 && timeoutRaw <= 120000
      ? Math.round(timeoutRaw)
      : DEFAULT_SETTINGS.requestTimeoutMs;

  const databaseTarget: LiveDatabaseTarget =
    mode === 'live' &&
    (persisted?.databaseTarget === 'postgres_external' ||
      (!persisted?.databaseTarget && secretsReadiness.hasDatabaseUrl))
      ? 'postgres_external'
      : 'local_json';

  const hermesModel =
    (process.env.API_SERVER_MODEL || process.env.HERMES_MODEL || 'hermes-agent').trim() ||
    'hermes-agent';

  const settings: SystemRuntimeSettings = {
    mode,
    liveProvider,
    hermesBaseUrl:
      typeof persisted?.hermesBaseUrl === 'string' ? persisted.hermesBaseUrl : '',
    hermesRuntimeMode,
    customLlmBaseUrl:
      typeof persisted?.customLlmBaseUrl === 'string'
        ? persisted.customLlmBaseUrl
        : '',
    customLlmModel:
      typeof persisted?.customLlmModel === 'string' && persisted.customLlmModel.trim()
        ? persisted.customLlmModel.trim()
        : (process.env.LIVE_LLM_MODEL || '').trim() || DEFAULT_SETTINGS.customLlmModel,
    requestTimeoutMs,
    databaseTarget,
    updatedAt: typeof persisted?.updatedAt === 'string' ? persisted.updatedAt : null,
  };

  const activeAiEngine = mode === 'demo' ? 'demo_gemini' : settings.liveProvider;
  const activeAiLabel =
    activeAiEngine === 'demo_gemini'
      ? 'Built-in Demo AI'
      : activeAiEngine === 'hermes'
        ? settings.hermesRuntimeMode === 'stub'
          ? 'Live · Hermes (Test Stub)'
          : `Live · Hermes Agent (${hermesModel})`
        : activeAiEngine === 'custom_llm'
          ? `Live · Custom LLM (${settings.customLlmModel || 'configured'})`
          : 'Live · Server Gemini AI';

  const activeDatabaseEngine: LiveDatabaseTarget =
    mode === 'demo' ? 'local_json' : settings.databaseTarget;
  const activeDatabaseLabel =
    activeDatabaseEngine === 'postgres_external' && secretsReadiness.hasDatabaseUrl
      ? 'External Database (Env Configured)'
      : activeDatabaseEngine === 'postgres_external'
        ? 'External Database (Local JSON active until DATABASE_URL set)'
        : 'Built-in Local JSON Database (.data/)';

  return {
    settings,
    secretsReadiness,
    effective: {
      mode,
      activeAiEngine,
      activeAiLabel,
      activeDatabaseEngine,
      activeDatabaseLabel,
      sourceOfMode,
    },
  };
}

export async function updateSystemRuntimeSettings(
  input: UpdateSystemRuntimeSettingsInput
): Promise<SystemRuntimeSettingsPayload> {
  const current = await getSystemRuntimeSettingsPayload();
  const prev = current.settings;

  const mode: AppEnvironmentMode =
    input.mode === 'live' ? 'live' : input.mode === 'demo' ? 'demo' : prev.mode;

  const liveProvider: LiveAiProvider =
    input.liveProvider === 'hermes' ||
    input.liveProvider === 'custom_llm' ||
    input.liveProvider === 'gemini'
      ? input.liveProvider
      : prev.liveProvider;

  const hermesBaseUrl =
    input.hermesBaseUrl !== undefined
      ? validateExternalAiBaseUrl(String(input.hermesBaseUrl), 'Hermes Base URL')
      : prev.hermesBaseUrl;

  const customLlmBaseUrl =
    input.customLlmBaseUrl !== undefined
      ? validateExternalAiBaseUrl(String(input.customLlmBaseUrl), 'Custom LLM Base URL')
      : prev.customLlmBaseUrl;

  const hermesRuntimeMode: 'live' | 'stub' =
    input.hermesRuntimeMode === 'stub'
      ? 'stub'
      : input.hermesRuntimeMode === 'live'
        ? 'live'
        : prev.hermesRuntimeMode;

  const customLlmModel =
    input.customLlmModel !== undefined
      ? String(input.customLlmModel).trim().slice(0, 120) || DEFAULT_SETTINGS.customLlmModel
      : prev.customLlmModel;

  const parsedTimeout =
    input.requestTimeoutMs !== undefined
      ? Number(input.requestTimeoutMs)
      : prev.requestTimeoutMs;
  if (
    input.requestTimeoutMs !== undefined &&
    (!Number.isFinite(parsedTimeout) || parsedTimeout < 2000 || parsedTimeout > 120000)
  ) {
    const err = new Error('Request timeout must be between 2,000 and 120,000 ms.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'INVALID_TIMEOUT';
    throw err;
  }

  const databaseTarget: LiveDatabaseTarget =
    input.databaseTarget === 'postgres_external'
      ? 'postgres_external'
      : input.databaseTarget === 'local_json'
        ? 'local_json'
        : prev.databaseTarget;

  const next: SystemRuntimeSettings = {
    mode,
    liveProvider,
    hermesBaseUrl,
    hermesRuntimeMode,
    customLlmBaseUrl,
    customLlmModel,
    requestTimeoutMs: Math.round(parsedTimeout),
    databaseTarget,
    updatedAt: new Date().toISOString(),
  };

  await writePersistedSettingsFile(next);
  return getSystemRuntimeSettingsPayload();
}
