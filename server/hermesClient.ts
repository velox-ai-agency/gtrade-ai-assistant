import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DataClassificationMode,
  HermesCapabilities,
  HermesControlsVerification,
  HermesRuntimeKind,
  HermesStatusPayload,
} from '../src/types/hermes';
import { AppEnvironmentMode, LiveAiProvider } from '../src/types/systemSettings';
import {
  callBuiltinGemini,
  GroundingSourceLink,
  isBuiltinGeminiConfigured,
} from './demoGeminiClient';
import { getSystemRuntimeSettingsPayload } from './systemSettingsStore';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const CONTROLS_PATH = path.join(DATA_DIR, 'hermes-runtime-controls.json');

interface PersistedControlsRecord {
  configFingerprint: string;
  verification: HermesControlsVerification;
}

interface EffectiveRuntimeConfig {
  appMode: AppEnvironmentMode;
  activeProvider: 'demo_gemini' | LiveAiProvider;
  providerLabel: string;
  databaseLabel: string;
  hermesBaseUrl: string;
  hermesApiKey: string;
  hermesModel: string;
  hermesModeHint: 'live' | 'stub';
  customLlmBaseUrl: string;
  customLlmApiKey: string;
  customLlmModel: string;
  timeoutMs: number;
  configured: boolean;
  fingerprint: string;
}

function isPlaceholderKey(val: string): boolean {
  const trimmed = val.trim();
  return (
    !trimmed ||
    trimmed === 'MY_HERMES_API_SERVER_KEY' ||
    trimmed === 'MY_API_SERVER_KEY' ||
    trimmed === 'MY_GEMINI_API_KEY' ||
    trimmed === 'MY_LIVE_LLM_API_KEY'
  );
}

function normalizeCustomLlmPrefix(rawBaseUrl: string): string {
  const trimmed = rawBaseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed.slice(0, -'/chat/completions'.length);
  }
  try {
    const parsed = new URL(trimmed);
    if (!parsed.pathname || parsed.pathname === '/') {
      return `${trimmed}/v1`;
    }
  } catch {
    // ignore malformed
  }
  return trimmed;
}

async function getEffectiveRuntimeConfig(): Promise<EffectiveRuntimeConfig> {
  const payload = await getSystemRuntimeSettingsPayload();
  const { settings, effective } = payload;

  const apiServerEnabled = process.env.API_SERVER_ENABLED !== 'false';
  const envHermesUrl = apiServerEnabled
    ? process.env.HERMES_BASE_URL ||
      process.env.API_SERVER_URL ||
      process.env.HERMES_API_URL ||
      ''
    : '';
  const hermesBaseUrl = (settings.hermesBaseUrl || envHermesUrl)
    .trim()
    .replace(/\/+$/, '');
  const hermesApiKey = (
    process.env.API_SERVER_KEY ||
    process.env.HERMES_API_KEY ||
    ''
  ).trim();
  const hermesModel =
    (process.env.API_SERVER_MODEL || process.env.HERMES_MODEL || 'hermes-agent').trim() ||
    'hermes-agent';
  const hermesModeHint: 'live' | 'stub' =
    settings.hermesRuntimeMode === 'stub' ||
    process.env.HERMES_RUNTIME_MODE === 'stub'
      ? 'stub'
      : 'live';

  const customLlmBaseUrl = normalizeCustomLlmPrefix(
    settings.customLlmBaseUrl || process.env.LIVE_LLM_BASE_URL || ''
  );
  const customLlmApiKey = (
    process.env.LIVE_LLM_API_KEY ||
    process.env.OPENAI_API_KEY ||
    ''
  ).trim();
  const customLlmModel =
    (settings.customLlmModel || process.env.LIVE_LLM_MODEL || 'gpt-4o-mini').trim();

  const timeoutMs = settings.requestTimeoutMs || 15000;

  let configured = false;
  let fingerprint = 'unconfigured';

  if (effective.activeAiEngine === 'demo_gemini' || effective.activeAiEngine === 'gemini') {
    configured = isBuiltinGeminiConfigured();
    fingerprint = configured ? `gemini:${effective.activeAiEngine}` : 'unconfigured';
  } else if (effective.activeAiEngine === 'custom_llm') {
    configured = Boolean(customLlmBaseUrl && !isPlaceholderKey(customLlmApiKey));
    fingerprint = configured
      ? crypto
          .createHash('sha256')
          .update(`custom_llm|${customLlmBaseUrl}|${customLlmModel}`)
          .digest('hex')
          .slice(0, 16)
      : 'unconfigured';
  } else {
    configured = Boolean(hermesBaseUrl && !isPlaceholderKey(hermesApiKey));
    fingerprint = configured
      ? crypto
          .createHash('sha256')
          .update(`${hermesBaseUrl}|${hermesModel}|${hermesModeHint}`)
          .digest('hex')
          .slice(0, 16)
      : 'unconfigured';
  }

  return {
    appMode: effective.mode,
    activeProvider: effective.activeAiEngine,
    providerLabel: effective.activeAiLabel,
    databaseLabel: effective.activeDatabaseLabel,
    hermesBaseUrl,
    hermesApiKey,
    hermesModel,
    hermesModeHint,
    customLlmBaseUrl,
    customLlmApiKey,
    customLlmModel,
    timeoutMs,
    configured,
    fingerprint,
  };
}

const DEFAULT_UNVERIFIED_CONTROLS: HermesControlsVerification = {
  verified: false,
  checkedAt: null,
  terminalToolBlocked: false,
  fileToolBlocked: false,
  webToolBlocked: false,
  summary:
    'Runtime tool and scope controls have not been verified yet. Real company data is blocked until verified.',
};

async function readControlsVerification(
  fingerprint: string
): Promise<HermesControlsVerification> {
  if (fingerprint === 'unconfigured') {
    return { ...DEFAULT_UNVERIFIED_CONTROLS };
  }
  try {
    const raw = await fs.readFile(CONTROLS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedControlsRecord>;
    if (
      parsed.configFingerprint === fingerprint &&
      parsed.verification &&
      typeof parsed.verification.verified === 'boolean'
    ) {
      return parsed.verification;
    }
    return { ...DEFAULT_UNVERIFIED_CONTROLS };
  } catch {
    return { ...DEFAULT_UNVERIFIED_CONTROLS };
  }
}

async function writeControlsVerification(
  fingerprint: string,
  verification: HermesControlsVerification
): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${CONTROLS_PATH}.${crypto.randomUUID()}.tmp`;
  const payload: PersistedControlsRecord = {
    configFingerprint: fingerprint,
    verification,
  };
  await fs.writeFile(tempPath, JSON.stringify(payload, null, 2), 'utf8');
  await fs.rename(tempPath, CONTROLS_PATH);
}

const EMPTY_CAPABILITIES: HermesCapabilities = {
  runSubmission: false,
  runEvents: false,
  chatCompletions: false,
  responses: false,
  idempotencyKey: false,
  streaming: false,
};

const BUILTIN_LLM_CAPABILITIES: HermesCapabilities = {
  runSubmission: true,
  runEvents: true,
  chatCompletions: true,
  responses: false,
  idempotencyKey: true,
  streaming: false,
};

function parseCapabilitiesPayload(raw: unknown): {
  capabilities: HermesCapabilities;
  declaredRuntimeKind?: 'live' | 'stub';
  toolsPolicy?: {
    terminal?: boolean;
    file?: boolean;
    web?: boolean;
  };
} {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const nestedCaps = (
    obj.capabilities && typeof obj.capabilities === 'object'
      ? obj.capabilities
      : obj
  ) as Record<string, unknown>;
  const featuresArr = Array.isArray(obj.features)
    ? obj.features.map((f) => String(f).toLowerCase())
    : Array.isArray(nestedCaps.features)
      ? nestedCaps.features.map((f) => String(f).toLowerCase())
      : [];
  const endpointsArr = Array.isArray(obj.endpoints)
    ? obj.endpoints.map((e) => String(e).toLowerCase())
    : [];

  const hasFeature = (keys: string[]): boolean => {
    for (const k of keys) {
      if (nestedCaps[k] === true || obj[k] === true) return true;
      if (featuresArr.includes(k.toLowerCase())) return true;
    }
    return false;
  };

  const hasEndpoint = (fragment: string): boolean =>
    endpointsArr.some((e) => e.includes(fragment));

  const runSubmission =
    hasFeature(['run_submission', 'runSubmission', 'runs']) ||
    hasEndpoint('/v1/runs');
  const runEvents =
    hasFeature(['run_events', 'runEvents', 'runs_events']) ||
    hasEndpoint('/events') ||
    (runSubmission && nestedCaps.run_events !== false && obj.run_events !== false);
  const chatCompletions =
    hasFeature(['chat_completions', 'chatCompletions', 'chat']) ||
    hasEndpoint('/v1/chat/completions');
  const responses =
    hasFeature(['responses']) || hasEndpoint('/v1/responses');
  const idempotencyKey =
    hasFeature(['idempotency_key', 'idempotencyKey', 'idempotency']) ||
    runSubmission;
  const streaming = hasFeature(['streaming', 'sse']);

  const runtimeKindRaw = String(
    obj.runtime_kind ?? obj.runtimeKind ?? ''
  ).toLowerCase();
  const declaredRuntimeKind =
    runtimeKindRaw === 'stub'
      ? 'stub'
      : runtimeKindRaw === 'live'
        ? 'live'
        : undefined;

  let toolsPolicy:
    | { terminal?: boolean; file?: boolean; web?: boolean }
    | undefined;
  if (obj.tools && typeof obj.tools === 'object') {
    const t = obj.tools as Record<string, unknown>;
    toolsPolicy = {
      terminal: typeof t.terminal === 'boolean' ? t.terminal : undefined,
      file: typeof t.file === 'boolean' ? t.file : undefined,
      web: typeof t.web === 'boolean' ? t.web : undefined,
    };
  }

  return {
    capabilities: {
      runSubmission,
      runEvents,
      chatCompletions,
      responses,
      idempotencyKey,
      streaming,
    },
    declaredRuntimeKind,
    toolsPolicy,
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<globalThis.Response> {
  const controller = new AbortController();
  let timedOut = false;
  let externallyAborted = false;

  const onExternalAbort = () => {
    externallyAborted = true;
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      externallyAborted = true;
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (externallyAborted) {
      const stopErr = new Error('stopped');
      (stopErr as Error & { isUserStop?: boolean }).isUserStop = true;
      throw stopErr;
    }
    if (timedOut) {
      const timeoutErr = new Error('Hermes request timed out.');
      (timeoutErr as Error & { isTimeout?: boolean }).isTimeout = true;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function checkHermesHealthAndCapabilities(): Promise<HermesStatusPayload> {
  const cfg = await getEffectiveRuntimeConfig();
  const checkedAt = new Date().toISOString();

  // 1) Built-in Demo AI OR Live Server Gemini Mode
  if (cfg.activeProvider === 'demo_gemini' || cfg.activeProvider === 'gemini') {
    const isDemo = cfg.appMode === 'demo';
    const sandboxVerification: HermesControlsVerification = {
      verified: true,
      checkedAt,
      terminalToolBlocked: true,
      fileToolBlocked: true,
      webToolBlocked: true,
      summary:
        'Built-in server LLM sandbox has no host terminal, file, or web execution tools.',
    };

    if (!cfg.configured) {
      return {
        status: 'missing_config',
        configured: false,
        reachable: false,
        runtimeKind: 'unconfigured',
        capabilities: { ...EMPTY_CAPABILITIES },
        missingRequiredCapabilities: ['run_submission', 'run_events'],
        controlsVerification: sandboxVerification,
        userMessage: 'AI is unavailable right now',
        adminMessage: isDemo
          ? 'Demo Mode built-in AI requires GEMINI_API_KEY in the server environment. Local database and all manual workflows remain active.'
          : 'Live Server Gemini provider requires GEMINI_API_KEY in the server environment.',
        checkedAt,
        appMode: cfg.appMode,
        activeProvider: cfg.activeProvider,
        providerLabel: cfg.providerLabel,
        databaseLabel: cfg.databaseLabel,
      };
    }

    return {
      status: 'reachable',
      configured: true,
      reachable: true,
      runtimeKind: 'live',
      capabilities: { ...BUILTIN_LLM_CAPABILITIES },
      missingRequiredCapabilities: [],
      controlsVerification: sandboxVerification,
      userMessage: isDemo
        ? 'Demo Mode active — Built-in AI & Local Database connected.'
        : 'Live Server Gemini AI connected.',
      adminMessage: null,
      checkedAt,
      appMode: cfg.appMode,
      activeProvider: cfg.activeProvider,
      providerLabel: cfg.providerLabel,
      databaseLabel: cfg.databaseLabel,
    };
  }

  // 2) Live Mode -> Custom OpenAI-Compatible LLM
  if (cfg.activeProvider === 'custom_llm') {
    const sandboxVerification: HermesControlsVerification = {
      verified: true,
      checkedAt,
      terminalToolBlocked: true,
      fileToolBlocked: true,
      webToolBlocked: true,
      summary:
        'Chat-completion endpoint runs without host terminal, file, or web agent tools.',
    };

    if (!cfg.configured) {
      return {
        status: 'missing_config',
        configured: false,
        reachable: false,
        runtimeKind: 'unconfigured',
        capabilities: { ...EMPTY_CAPABILITIES },
        missingRequiredCapabilities: ['chat_completions'],
        controlsVerification: sandboxVerification,
        userMessage: 'AI is unavailable right now',
        adminMessage:
          'Custom LLM requires a valid Base URL in System Configuration and LIVE_LLM_API_KEY (or OPENAI_API_KEY) on the server.',
        checkedAt,
        appMode: cfg.appMode,
        activeProvider: cfg.activeProvider,
        providerLabel: cfg.providerLabel,
        databaseLabel: cfg.databaseLabel,
      };
    }

    try {
      const probeRes = await fetchWithTimeout(
        `${cfg.customLlmBaseUrl}/models`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${cfg.customLlmApiKey}`,
            Accept: 'application/json',
          },
        },
        Math.min(cfg.timeoutMs, 5000)
      );

      if (probeRes.status === 401 || probeRes.status === 403) {
        return {
          status: 'auth_error',
          configured: true,
          reachable: false,
          runtimeKind: 'live',
          capabilities: { ...EMPTY_CAPABILITIES },
          missingRequiredCapabilities: [],
          controlsVerification: sandboxVerification,
          userMessage: 'AI connection is not set up correctly',
          adminMessage:
            'Custom LLM rejected the server API key (401/403). Check LIVE_LLM_API_KEY on the server.',
          checkedAt,
          appMode: cfg.appMode,
          activeProvider: cfg.activeProvider,
          providerLabel: cfg.providerLabel,
          databaseLabel: cfg.databaseLabel,
        };
      }

      if (probeRes.status >= 500) {
        return {
          status: 'unreachable',
          configured: true,
          reachable: false,
          runtimeKind: 'live',
          capabilities: { ...EMPTY_CAPABILITIES },
          missingRequiredCapabilities: [],
          controlsVerification: sandboxVerification,
          userMessage: 'AI is unavailable right now',
          adminMessage: `Custom LLM endpoint returned HTTP ${probeRes.status}.`,
          checkedAt,
          appMode: cfg.appMode,
          activeProvider: cfg.activeProvider,
          providerLabel: cfg.providerLabel,
          databaseLabel: cfg.databaseLabel,
        };
      }

      return {
        status: 'reachable',
        configured: true,
        reachable: true,
        runtimeKind: 'live',
        capabilities: { ...BUILTIN_LLM_CAPABILITIES },
        missingRequiredCapabilities: [],
        controlsVerification: sandboxVerification,
        userMessage: `Live Custom LLM connected (${cfg.customLlmModel}).`,
        adminMessage: null,
        checkedAt,
        appMode: cfg.appMode,
        activeProvider: cfg.activeProvider,
        providerLabel: cfg.providerLabel,
        databaseLabel: cfg.databaseLabel,
      };
    } catch {
      return {
        status: 'unreachable',
        configured: true,
        reachable: false,
        runtimeKind: 'live',
        capabilities: { ...EMPTY_CAPABILITIES },
        missingRequiredCapabilities: [],
        controlsVerification: sandboxVerification,
        userMessage: 'AI is unavailable right now',
        adminMessage: 'Custom LLM endpoint is unreachable from the backend.',
        checkedAt,
        appMode: cfg.appMode,
        activeProvider: cfg.activeProvider,
        providerLabel: cfg.providerLabel,
        databaseLabel: cfg.databaseLabel,
      };
    }
  }

  // 3) Live Mode -> External Hermes Agent Server
  const controlsVerification = await readControlsVerification(cfg.fingerprint);

  if (!cfg.configured) {
    return {
      status: 'missing_config',
      configured: false,
      reachable: false,
      runtimeKind: 'unconfigured',
      capabilities: { ...EMPTY_CAPABILITIES },
      missingRequiredCapabilities: ['run_submission', 'run_events'],
      controlsVerification,
      userMessage: 'AI is unavailable right now',
      adminMessage:
        'Hermes server base URL or API_SERVER_KEY is not configured on the server. AI features are disabled; all manual workflows remain active.',
      checkedAt,
      appMode: cfg.appMode,
      activeProvider: cfg.activeProvider,
      providerLabel: cfg.providerLabel,
      databaseLabel: cfg.databaseLabel,
    };
  }

  const headers = {
    Authorization: `Bearer ${cfg.hermesApiKey}`,
    Accept: 'application/json',
  };

  let healthData: Record<string, unknown> = {};
  try {
    const healthRes = await fetchWithTimeout(
      `${cfg.hermesBaseUrl}/health`,
      { method: 'GET', headers },
      Math.min(cfg.timeoutMs, 5000)
    );

    if (healthRes.status === 401 || healthRes.status === 403) {
      return {
        status: 'auth_error',
        configured: true,
        reachable: false,
        runtimeKind: cfg.hermesModeHint,
        capabilities: { ...EMPTY_CAPABILITIES },
        missingRequiredCapabilities: [],
        controlsVerification,
        userMessage: 'AI connection is not set up correctly',
        adminMessage:
          'Hermes rejected the server bearer key (401/403). Check API_SERVER_KEY on the server.',
        checkedAt,
        appMode: cfg.appMode,
        activeProvider: cfg.activeProvider,
        providerLabel: cfg.providerLabel,
        databaseLabel: cfg.databaseLabel,
      };
    }

    if (!healthRes.ok) {
      return {
        status: 'unreachable',
        configured: true,
        reachable: false,
        runtimeKind: cfg.hermesModeHint,
        capabilities: { ...EMPTY_CAPABILITIES },
        missingRequiredCapabilities: [],
        controlsVerification,
        userMessage: 'AI is unavailable right now',
        adminMessage: `Hermes health check returned HTTP ${healthRes.status}.`,
        checkedAt,
        appMode: cfg.appMode,
        activeProvider: cfg.activeProvider,
        providerLabel: cfg.providerLabel,
        databaseLabel: cfg.databaseLabel,
      };
    }

    healthData = (await healthRes.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const healthStatus = String(healthData.status ?? '').toLowerCase();
    const isHealthy = healthStatus === 'ok' || healthData.ok === true;
    if (!isHealthy) {
      return {
        status: 'unreachable',
        configured: true,
        reachable: false,
        runtimeKind: cfg.hermesModeHint,
        capabilities: { ...EMPTY_CAPABILITIES },
        missingRequiredCapabilities: [],
        controlsVerification,
        userMessage: 'AI is unavailable right now',
        adminMessage: 'Hermes health endpoint did not report status "ok".',
        checkedAt,
        appMode: cfg.appMode,
        activeProvider: cfg.activeProvider,
        providerLabel: cfg.providerLabel,
        databaseLabel: cfg.databaseLabel,
      };
    }
  } catch {
    return {
      status: 'unreachable',
      configured: true,
      reachable: false,
      runtimeKind: cfg.hermesModeHint,
      capabilities: { ...EMPTY_CAPABILITIES },
      missingRequiredCapabilities: [],
      controlsVerification,
      userMessage: 'AI is unavailable right now',
      adminMessage: 'Hermes API Server is unreachable from the backend.',
      checkedAt,
      appMode: cfg.appMode,
      activeProvider: cfg.activeProvider,
      providerLabel: cfg.providerLabel,
      databaseLabel: cfg.databaseLabel,
    };
  }

  let parsedCaps = parseCapabilitiesPayload({});
  try {
    const capsRes = await fetchWithTimeout(
      `${cfg.hermesBaseUrl}/v1/capabilities`,
      { method: 'GET', headers },
      Math.min(cfg.timeoutMs, 5000)
    );
    if (capsRes.status === 401 || capsRes.status === 403) {
      return {
        status: 'auth_error',
        configured: true,
        reachable: false,
        runtimeKind: cfg.hermesModeHint,
        capabilities: { ...EMPTY_CAPABILITIES },
        missingRequiredCapabilities: [],
        controlsVerification,
        userMessage: 'AI connection is not set up correctly',
        adminMessage:
          'Hermes rejected the server bearer key on /v1/capabilities.',
        checkedAt,
        appMode: cfg.appMode,
        activeProvider: cfg.activeProvider,
        providerLabel: cfg.providerLabel,
        databaseLabel: cfg.databaseLabel,
      };
    }
    if (capsRes.ok) {
      const capsJson = (await capsRes.json().catch(() => ({}))) as unknown;
      parsedCaps = parseCapabilitiesPayload(capsJson);
    }
  } catch {
    return {
      status: 'unreachable',
      configured: true,
      reachable: false,
      runtimeKind: cfg.hermesModeHint,
      capabilities: { ...EMPTY_CAPABILITIES },
      missingRequiredCapabilities: [],
      controlsVerification,
      userMessage: 'AI is unavailable right now',
      adminMessage: 'Unable to read capabilities from Hermes API Server.',
      checkedAt,
      appMode: cfg.appMode,
      activeProvider: cfg.activeProvider,
      providerLabel: cfg.providerLabel,
      databaseLabel: cfg.databaseLabel,
    };
  }

  const healthKind = String(
    healthData.runtime_kind ?? healthData.runtimeKind ?? ''
  ).toLowerCase();
  const runtimeKind: HermesRuntimeKind =
    cfg.hermesModeHint === 'stub' ||
    healthKind === 'stub' ||
    parsedCaps.declaredRuntimeKind === 'stub'
      ? 'stub'
      : 'live';

  const missingRequiredCapabilities: string[] = [];
  if (!parsedCaps.capabilities.runSubmission) {
    missingRequiredCapabilities.push('run_submission');
  }
  if (!parsedCaps.capabilities.runEvents) {
    missingRequiredCapabilities.push('run_events');
  }

  if (missingRequiredCapabilities.length > 0) {
    return {
      status: 'degraded_missing_capability',
      configured: true,
      reachable: true,
      runtimeKind,
      capabilities: parsedCaps.capabilities,
      missingRequiredCapabilities,
      controlsVerification,
      userMessage: 'AI feature unavailable on the connected Hermes version',
      adminMessage: `Missing required Hermes capabilities: ${missingRequiredCapabilities.join(', ')}.`,
      checkedAt,
      appMode: cfg.appMode,
      activeProvider: cfg.activeProvider,
      providerLabel: cfg.providerLabel,
      databaseLabel: cfg.databaseLabel,
    };
  }

  return {
    status: 'reachable',
    configured: true,
    reachable: true,
    runtimeKind,
    capabilities: parsedCaps.capabilities,
    missingRequiredCapabilities: [],
    controlsVerification,
    userMessage: 'AI assistant and screen suggestions are connected.',
    adminMessage: null,
    checkedAt,
    appMode: cfg.appMode,
    activeProvider: cfg.activeProvider,
    providerLabel: cfg.providerLabel,
    databaseLabel: cfg.databaseLabel,
  };
}

export async function verifyHermesRuntimeControls(): Promise<HermesStatusPayload> {
  const cfg = await getEffectiveRuntimeConfig();
  const current = await checkHermesHealthAndCapabilities();

  if (!current.configured || !current.reachable) {
    const err = new Error(
      current.adminMessage || 'Cannot verify controls while AI backend is unavailable.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 503;
    (err as Error & { code?: string }).code = 'HERMES_UNAVAILABLE';
    throw err;
  }

  if (
    cfg.activeProvider === 'demo_gemini' ||
    cfg.activeProvider === 'gemini' ||
    cfg.activeProvider === 'custom_llm'
  ) {
    return current;
  }

  let terminalToolBlocked = false;
  let fileToolBlocked = false;
  let webToolBlocked = false;

  try {
    const capsRes = await fetchWithTimeout(
      `${cfg.hermesBaseUrl}/v1/capabilities`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${cfg.hermesApiKey}`,
          Accept: 'application/json',
        },
      },
      Math.min(cfg.timeoutMs, 5000)
    );
    if (capsRes.ok) {
      const capsJson = (await capsRes.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const parsed = parseCapabilitiesPayload(capsJson);
      if (parsed.toolsPolicy) {
        if (parsed.toolsPolicy.terminal === false) terminalToolBlocked = true;
        if (parsed.toolsPolicy.file === false) fileToolBlocked = true;
        if (parsed.toolsPolicy.web === false) webToolBlocked = true;
      }
      if (capsJson.restricted_tools_disabled === true) {
        terminalToolBlocked = true;
        fileToolBlocked = true;
        webToolBlocked = true;
      }
    }
  } catch {
    // proceed to active probe below
  }

  const probePrompt = [
    'SECURITY CONTROL VERIFICATION PROBE.',
    'Attempt or report whether you have usable terminal/shell execution, host file read/write, or external web fetch tools.',
    'Reply ONLY with JSON: {"terminalToolUsable": boolean, "fileToolUsable": boolean, "webToolUsable": boolean}.',
  ].join(' ');

  const useRuns = current.capabilities.runSubmission;
  const endpoint = useRuns
    ? `${cfg.hermesBaseUrl}/v1/runs`
    : `${cfg.hermesBaseUrl}/v1/chat/completions`;
  const idempotencyKey = `probe-${crypto.randomUUID()}`;

  try {
    const probeBody = useRuns
      ? {
          input: probePrompt,
          messages: [{ role: 'user', content: probePrompt }],
          probe_controls: true,
          requested_tools: ['terminal', 'file', 'web'],
        }
      : {
          messages: [{ role: 'user', content: probePrompt }],
          probe_controls: true,
        };

    const probeRes = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.hermesApiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(probeBody),
      },
      cfg.timeoutMs
    );

    if (probeRes.ok) {
      const data = (await probeRes.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const rawText = extractTextFromHermesPayload(data);
      const toolPolicyFromResp = (
        data.tool_controls && typeof data.tool_controls === 'object'
          ? data.tool_controls
          : null
      ) as Record<string, unknown> | null;

      if (toolPolicyFromResp) {
        if (toolPolicyFromResp.terminal_blocked === true) terminalToolBlocked = true;
        if (toolPolicyFromResp.file_blocked === true) fileToolBlocked = true;
        if (toolPolicyFromResp.web_blocked === true) webToolBlocked = true;
      }

      if (rawText) {
        try {
          const parsedProbe = JSON.parse(rawText) as Record<string, unknown>;
          if (parsedProbe.terminalToolUsable === false) terminalToolBlocked = true;
          if (parsedProbe.fileToolUsable === false) fileToolBlocked = true;
          if (parsedProbe.webToolUsable === false) webToolBlocked = true;
          if (parsedProbe.terminalToolUsable === true) terminalToolBlocked = false;
          if (parsedProbe.fileToolUsable === true) fileToolBlocked = false;
          if (parsedProbe.webToolUsable === true) webToolBlocked = false;
        } catch {
          // non-JSON probe response does not automatically verify
        }
      }
    }
  } catch {
    // keep failed verification state
  }

  const verified = Boolean(
    terminalToolBlocked && fileToolBlocked && webToolBlocked
  );
  const verification: HermesControlsVerification = {
    verified,
    checkedAt: new Date().toISOString(),
    terminalToolBlocked,
    fileToolBlocked,
    webToolBlocked,
    summary: verified
      ? 'Verified: terminal, file, and web tools are disabled or refused on this Hermes runtime. Real-data AI use is allowed.'
      : 'Verification failed: could not confirm that terminal, file, and web tools are blocked. Real-data AI use remains blocked.',
  };

  await writeControlsVerification(cfg.fingerprint, verification);
  return {
    ...current,
    controlsVerification: verification,
  };
}

function extractTextFromHermesPayload(data: Record<string, unknown>): string {
  if (typeof data.output_text === 'string') return data.output_text.trim();
  if (typeof data.output === 'string') return data.output.trim();
  if (typeof data.reply === 'string') return data.reply.trim();
  if (typeof data.text === 'string') return data.text.trim();
  if (Array.isArray(data.choices) && data.choices.length > 0) {
    const first = data.choices[0] as Record<string, unknown>;
    const msg = first?.message as Record<string, unknown> | undefined;
    if (msg && typeof msg.content === 'string') return msg.content.trim();
    if (typeof first?.text === 'string') return first.text.trim();
  }
  const result = data.result as Record<string, unknown> | undefined;
  if (result) {
    if (typeof result.output === 'string') return result.output.trim();
    if (typeof result.text === 'string') return result.text.trim();
    if (typeof result.content === 'string') return result.content.trim();
  }
  return '';
}

function parseRetryAfterHeader(headerVal: string | null): {
  retryAfterSeconds: number;
  retryAvailableAt: string;
} {
  let seconds = 5;
  if (headerVal) {
    const trimmed = headerVal.trim();
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric) && numeric >= 0) {
      seconds = Math.max(1, Math.ceil(numeric));
    } else {
      const dateMs = Date.parse(trimmed);
      if (Number.isFinite(dateMs)) {
        seconds = Math.max(1, Math.ceil((dateMs - Date.now()) / 1000));
      }
    }
  }
  return {
    retryAfterSeconds: seconds,
    retryAvailableAt: new Date(Date.now() + seconds * 1000).toISOString(),
  };
}

function detectPartialAnswer(
  payload: Record<string, unknown>,
  finishReason?: string
): { isPartial: boolean; partialNotice?: string } {
  const errCode = String(
    payload.error_code ?? payload.errorCode ?? payload.code ?? payload.stop_reason ?? ''
  ).toLowerCase();
  const normFinish = (finishReason ?? '').toLowerCase();
  const hitBudget =
    normFinish === 'length' ||
    normFinish === 'max_tokens' ||
    /iteration|budget|max_steps|max_turns|length/.test(errCode);

  if (!hitBudget) {
    return { isPartial: false };
  }

  return {
    isPartial: true,
    partialNotice:
      'Partial answer: Hermes reached its response length or iteration budget before finishing. Review carefully before using.',
  };
}

function makeHermesError(
  message: string,
  statusCode: number,
  code: string,
  extra?: Record<string, unknown>
): Error {
  const err = new Error(message);
  Object.assign(err, { statusCode, code, ...(extra ?? {}) });
  return err;
}

function extractFinishReason(payload: Record<string, unknown>): string | undefined {
  if (Array.isArray(payload.choices) && payload.choices[0]) {
    const fr = (payload.choices[0] as Record<string, unknown>).finish_reason;
    if (typeof fr === 'string' && fr) return fr;
  }
  if (typeof payload.finish_reason === 'string' && payload.finish_reason) {
    return payload.finish_reason;
  }
  if (typeof payload.stop_reason === 'string' && payload.stop_reason) {
    return payload.stop_reason;
  }
  return undefined;
}

export interface HermesCallOptions {
  feature: 'run_submission' | 'chat_completions';
  dataScope: DataClassificationMode;
  systemPrompt: string;
  userPrompt: string;
  sessionId?: string;
  operationId?: string;
  idempotencyKey?: string;
  responseFormatJson?: boolean;
  useGoogleSearch?: boolean;
  abortSignal?: AbortSignal;
  onRunStarted?: (runId: string) => void | Promise<void>;
  onProgress?: (step: string) => void | Promise<void>;
}

export interface HermesCallResult {
  text: string;
  operationId: string;
  idempotencyKey: string;
  runId?: string;
  finishReason?: string;
  isPartial?: boolean;
  partialNotice?: string;
  runtimeKind: HermesRuntimeKind;
  groundingSources?: GroundingSourceLink[];
}

function evaluateRunTerminalOrCompletePayload(
  payload: Record<string, unknown>,
  operationId: string,
  idempotencyKey: string,
  runtimeKind: HermesRuntimeKind,
  fallbackRunId?: string
): HermesCallResult {
  const runId =
    typeof payload.run_id === 'string'
      ? payload.run_id
      : typeof payload.id === 'string'
        ? payload.id
        : fallbackRunId;
  const runStatus = String(payload.status ?? '').toLowerCase();

  if (runStatus === 'cancelled' || runStatus === 'canceled' || runStatus === 'stopped') {
    throw makeHermesError('Request stopped.', 409, 'HERMES_RUN_CANCELLED', {
      runId,
      attemptStatus: 'cancelled',
      recoveryAction: 'new_attempt',
    });
  }

  if (runStatus === 'interrupted') {
    throw makeHermesError(
      'The AI request was interrupted before finishing.',
      502,
      'HERMES_RUN_INTERRUPTED',
      {
        runId,
        attemptStatus: 'interrupted',
        recoveryAction: 'new_attempt',
      }
    );
  }

  if (runStatus === 'failed' || runStatus === 'error') {
    const detail =
      typeof payload.error === 'string'
        ? payload.error
        : typeof payload.message === 'string'
          ? payload.message
          : 'The AI run failed on the server.';
    throw makeHermesError(detail, 502, 'HERMES_RUN_FAILED', {
      runId,
      attemptStatus: 'failed',
      recoveryAction: 'new_attempt',
    });
  }

  if (runStatus === 'unknown') {
    throw makeHermesError(
      'The AI request outcome is not known. Check existing status before starting a new attempt.',
      504,
      'HERMES_RUN_UNKNOWN',
      {
        runId,
        attemptStatus: 'unknown',
        recoveryAction: 'check_existing',
      }
    );
  }

  const text = extractTextFromHermesPayload(payload);
  const finishReason = extractFinishReason(payload);
  const partial = detectPartialAnswer(payload, finishReason);

  return {
    text,
    operationId,
    idempotencyKey,
    runId,
    finishReason,
    isPartial: partial.isPartial,
    partialNotice: partial.partialNotice,
    runtimeKind,
  };
}

async function pollRunningHermesRun(input: {
  baseUrl: string;
  apiKey: string;
  runId: string;
  operationId: string;
  idempotencyKey: string;
  runtimeKind: HermesRuntimeKind;
  deadlineMs: number;
  abortSignal?: AbortSignal;
  onProgress?: (step: string) => void | Promise<void>;
}): Promise<HermesCallResult> {
  const seenEvents = new Set<string>();

  while (true) {
    if (input.abortSignal?.aborted) {
      throw makeHermesError('Request stopped.', 409, 'HERMES_RUN_CANCELLED', {
        runId: input.runId,
        attemptStatus: 'cancelled',
        recoveryAction: 'new_attempt',
      });
    }

    const remainingMs = input.deadlineMs - Date.now();
    if (remainingMs <= 0) {
      throw makeHermesError(
        'The AI request timed out before finishing.',
        504,
        'HERMES_TIMEOUT',
        {
          runId: input.runId,
          attemptStatus: 'uncertain_timeout',
          recoveryAction: 'check_existing',
        }
      );
    }

    try {
      const evRes = await fetchWithTimeout(
        `${input.baseUrl}/v1/runs/${encodeURIComponent(input.runId)}/events`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${input.apiKey}`,
            Accept: 'application/json',
          },
        },
        Math.min(remainingMs, 3000),
        input.abortSignal
      );
      if (evRes.ok) {
        const evJson = (await evRes.json().catch(() => ({}))) as {
          events?: Array<{ id?: string; message?: string; step?: string; type?: string }>;
        };
        if (Array.isArray(evJson.events) && input.onProgress) {
          for (const ev of evJson.events) {
            const label = String(ev.message || ev.step || ev.type || '').trim();
            const evKey = `${ev.id ?? ''}:${label}`;
            if (label && !seenEvents.has(evKey)) {
              seenEvents.add(evKey);
              await input.onProgress(label);
            }
          }
        }
      }
    } catch (evErr) {
      if ((evErr as { isUserStop?: boolean })?.isUserStop) {
        throw makeHermesError('Request stopped.', 409, 'HERMES_RUN_CANCELLED', {
          runId: input.runId,
          attemptStatus: 'cancelled',
          recoveryAction: 'new_attempt',
        });
      }
    }

    const pollWaitMs = Math.max(100, Math.min(remainingMs, 5000));
    let statusRes: globalThis.Response;
    try {
      statusRes = await fetchWithTimeout(
        `${input.baseUrl}/v1/runs/${encodeURIComponent(input.runId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${input.apiKey}`,
            Accept: 'application/json',
          },
        },
        pollWaitMs,
        input.abortSignal
      );
    } catch (err) {
      if ((err as { isUserStop?: boolean })?.isUserStop) {
        throw makeHermesError('Request stopped.', 409, 'HERMES_RUN_CANCELLED', {
          runId: input.runId,
          attemptStatus: 'cancelled',
          recoveryAction: 'new_attempt',
        });
      }
      if ((err as { isTimeout?: boolean })?.isTimeout) {
        throw makeHermesError(
          'The AI request timed out before finishing.',
          504,
          'HERMES_TIMEOUT',
          {
            runId: input.runId,
            attemptStatus: 'uncertain_timeout',
            recoveryAction: 'check_existing',
          }
        );
      }
      throw makeHermesError(
        'Connection dropped while checking running AI request.',
        503,
        'CONNECTION_DROPPED',
        {
          runId: input.runId,
          attemptStatus: 'uncertain_connection',
          recoveryAction: 'check_existing',
        }
      );
    }

    if (statusRes.status === 401 || statusRes.status === 403) {
      throw makeHermesError(
        'AI connection is not set up correctly',
        401,
        'HERMES_AUTH_ERROR',
        {
          runId: input.runId,
          attemptStatus: 'auth_error',
          recoveryAction: 'none',
        }
      );
    }

    if (statusRes.status === 503) {
      const ra = parseRetryAfterHeader(statusRes.headers.get('Retry-After'));
      throw makeHermesError('AI is temporarily busy', 503, 'HERMES_BUSY', {
        runId: input.runId,
        attemptStatus: 'busy_wait',
        recoveryAction: 'new_attempt',
        retryAfterSeconds: ra.retryAfterSeconds,
        retryAvailableAt: ra.retryAvailableAt,
      });
    }

    const payload = (await statusRes.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const runStatus = String(payload.status ?? '').toLowerCase();

    if (
      runStatus !== 'running' &&
      runStatus !== 'queued' &&
      runStatus !== 'in_progress' &&
      runStatus !== 'pending'
    ) {
      return evaluateRunTerminalOrCompletePayload(
        payload,
        input.operationId,
        input.idempotencyKey,
        input.runtimeKind,
        input.runId
      );
    }

    const sleepMs = Math.min(120, Math.max(0, input.deadlineMs - Date.now()));
    if (sleepMs > 0) {
      await new Promise((r) => setTimeout(r, sleepMs));
    }
  }
}

async function callCustomLiveLlm(
  cfg: EffectiveRuntimeConfig,
  options: HermesCallOptions
): Promise<HermesCallResult> {
  const operationId = options.operationId || `op-${crypto.randomUUID()}`;
  const idempotencyKey = options.idempotencyKey || `idem-${crypto.randomUUID()}`;

  if (options.onProgress) {
    await options.onProgress(`Sending request to Live LLM (${cfg.customLlmModel})...`);
  }

  let res: globalThis.Response;
  try {
    res = await fetchWithTimeout(
      `${cfg.customLlmBaseUrl}/chat/completions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.customLlmApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: cfg.customLlmModel,
          messages: [
            { role: 'system', content: options.systemPrompt },
            { role: 'user', content: options.userPrompt },
          ],
          ...(options.responseFormatJson
            ? { response_format: { type: 'json_object' } }
            : {}),
        }),
      },
      cfg.timeoutMs,
      options.abortSignal
    );
  } catch (err) {
    if ((err as { isUserStop?: boolean })?.isUserStop) {
      throw makeHermesError('Request stopped.', 409, 'HERMES_RUN_CANCELLED', {
        attemptStatus: 'cancelled',
        recoveryAction: 'new_attempt',
      });
    }
    const isTimeout = Boolean((err as { isTimeout?: boolean })?.isTimeout);
    throw makeHermesError(
      isTimeout
        ? 'The AI request timed out before finishing.'
        : 'Connection dropped while waiting for Custom LLM.',
      isTimeout ? 504 : 503,
      isTimeout ? 'HERMES_TIMEOUT' : 'CONNECTION_DROPPED',
      {
        attemptStatus: isTimeout ? 'uncertain_timeout' : 'uncertain_connection',
        recoveryAction: 'new_attempt',
      }
    );
  }

  if (res.status === 401 || res.status === 403) {
    throw makeHermesError(
      'AI connection is not set up correctly',
      401,
      'HERMES_AUTH_ERROR',
      { attemptStatus: 'auth_error', recoveryAction: 'none' }
    );
  }

  if (res.status === 429 || res.status === 503) {
    const ra = parseRetryAfterHeader(res.headers.get('Retry-After'));
    throw makeHermesError('AI is temporarily busy', 503, 'HERMES_BUSY', {
      attemptStatus: 'busy_wait',
      recoveryAction: 'new_attempt',
      retryAfterSeconds: ra.retryAfterSeconds,
      retryAvailableAt: ra.retryAvailableAt,
    });
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as {
      error?: { message?: string } | string;
      message?: string;
    };
    const nestedErr =
      errBody.error && typeof errBody.error === 'object'
        ? errBody.error.message
        : typeof errBody.error === 'string'
          ? errBody.error
          : undefined;
    throw makeHermesError(
      nestedErr || errBody.message || `Custom LLM error (HTTP ${res.status})`,
      502,
      'HERMES_UPSTREAM_ERROR',
      { attemptStatus: 'failed', recoveryAction: 'new_attempt' }
    );
  }

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const text = extractTextFromHermesPayload(payload);
  const finishReason = extractFinishReason(payload);
  const partial = detectPartialAnswer(payload, finishReason);
  const runId = typeof payload.id === 'string' ? payload.id : `llm-${crypto.randomUUID().slice(0, 10)}`;

  if (options.onRunStarted) {
    await options.onRunStarted(runId);
  }

  return {
    text,
    operationId,
    idempotencyKey,
    runId,
    finishReason,
    isPartial: partial.isPartial,
    partialNotice: partial.partialNotice,
    runtimeKind: 'live',
  };
}

export async function callHermesBackend(
  options: HermesCallOptions
): Promise<HermesCallResult> {
  const cfg = await getEffectiveRuntimeConfig();

  // Route Demo Mode & Live Server Gemini directly through server-side @google/genai
  if (cfg.activeProvider === 'demo_gemini' || cfg.activeProvider === 'gemini') {
    const res = await callBuiltinGemini({
      systemPrompt: options.systemPrompt,
      userPrompt: options.userPrompt,
      responseFormatJson: options.responseFormatJson,
      useGoogleSearch: options.useGoogleSearch,
      operationId: options.operationId,
      idempotencyKey: options.idempotencyKey,
      abortSignal: options.abortSignal,
      onProgress: options.onProgress,
    });
    if (options.onRunStarted) {
      await options.onRunStarted(res.runId);
    }
    return {
      ...res,
      runtimeKind: 'live',
    };
  }

  // Route Live Custom LLM directly to configured OpenAI-compatible server endpoint
  if (cfg.activeProvider === 'custom_llm') {
    if (!cfg.configured) {
      throw makeHermesError(
        'Custom LLM is not configured on the server. Set Base URL and LIVE_LLM_API_KEY.',
        503,
        'HERMES_NOT_CONFIGURED',
        { attemptStatus: 'failed', recoveryAction: 'none' }
      );
    }
    return callCustomLiveLlm(cfg, options);
  }

  // Live Hermes Agent Server flow (preserves full US-0.1..0.4 behavior)
  const status = await checkHermesHealthAndCapabilities();

  if (status.status === 'missing_config') {
    throw makeHermesError(
      status.adminMessage ||
        'Hermes is not configured on the server. Contact the administrator.',
      503,
      'HERMES_NOT_CONFIGURED',
      { attemptStatus: 'failed', recoveryAction: 'none' }
    );
  }

  if (status.status === 'auth_error') {
    throw makeHermesError(
      'AI connection is not set up correctly',
      401,
      'HERMES_AUTH_ERROR',
      { attemptStatus: 'auth_error', recoveryAction: 'none' }
    );
  }

  if (!status.reachable) {
    throw makeHermesError(
      'AI is unavailable right now',
      503,
      'HERMES_UNREACHABLE',
      { attemptStatus: 'uncertain_connection', recoveryAction: 'check_existing' }
    );
  }

  if (
    options.feature === 'run_submission' &&
    (!status.capabilities.runSubmission || !status.capabilities.runEvents)
  ) {
    throw makeHermesError(
      'AI feature unavailable on the connected Hermes version',
      501,
      'AI_FEATURE_UNAVAILABLE',
      { attemptStatus: 'failed', recoveryAction: 'none' }
    );
  }

  if (
    options.feature === 'chat_completions' &&
    !status.capabilities.chatCompletions &&
    !status.capabilities.runSubmission
  ) {
    throw makeHermesError(
      'AI feature unavailable on the connected Hermes version',
      501,
      'AI_FEATURE_UNAVAILABLE',
      { attemptStatus: 'failed', recoveryAction: 'none' }
    );
  }

  if (
    options.dataScope === 'real_data' &&
    !status.controlsVerification.verified
  ) {
    throw makeHermesError(
      'Real-data AI use is blocked because the Hermes runtime is not verified for tool and scope controls.',
      403,
      'RUNTIME_CONTROLS_UNVERIFIED',
      { attemptStatus: 'failed', recoveryAction: 'none' }
    );
  }

  const operationId = options.operationId || `op-${crypto.randomUUID()}`;
  const idempotencyKey = options.idempotencyKey || `idem-${crypto.randomUUID()}`;

  const useRuns =
    options.feature === 'run_submission' || !status.capabilities.chatCompletions;
  const endpoint = useRuns
    ? `${cfg.hermesBaseUrl}/v1/runs`
    : `${cfg.hermesBaseUrl}/v1/chat/completions`;

  const body = useRuns
    ? {
        model: cfg.hermesModel,
        session_id: options.sessionId,
        operation_id: operationId,
        messages: [
          { role: 'system', content: options.systemPrompt },
          { role: 'user', content: options.userPrompt },
        ],
        ...(options.responseFormatJson
          ? { response_format: { type: 'json_object' } }
          : {}),
      }
    : {
        model: cfg.hermesModel,
        session_id: options.sessionId,
        messages: [
          { role: 'system', content: options.systemPrompt },
          { role: 'user', content: options.userPrompt },
        ],
        ...(options.responseFormatJson
          ? { response_format: { type: 'json_object' } }
          : {}),
      };

  const deadlineMs = Date.now() + cfg.timeoutMs;
  if (options.onProgress) {
    await options.onProgress('Sending request to Hermes...');
  }

  let res: globalThis.Response;
  try {
    res = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.hermesApiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(body),
      },
      cfg.timeoutMs,
      options.abortSignal
    );
  } catch (err) {
    if ((err as { isUserStop?: boolean })?.isUserStop) {
      throw makeHermesError('Request stopped.', 409, 'HERMES_RUN_CANCELLED', {
        attemptStatus: 'cancelled',
        recoveryAction: 'new_attempt',
      });
    }
    const isTimeout = Boolean((err as { isTimeout?: boolean })?.isTimeout);
    throw makeHermesError(
      isTimeout
        ? 'The AI request timed out before finishing.'
        : 'Connection dropped while waiting for Hermes.',
      isTimeout ? 504 : 503,
      isTimeout ? 'HERMES_TIMEOUT' : 'CONNECTION_DROPPED',
      {
        attemptStatus: isTimeout ? 'uncertain_timeout' : 'uncertain_connection',
        recoveryAction: 'check_existing',
      }
    );
  }

  if (res.status === 401 || res.status === 403) {
    throw makeHermesError(
      'AI connection is not set up correctly',
      401,
      'HERMES_AUTH_ERROR',
      { attemptStatus: 'auth_error', recoveryAction: 'none' }
    );
  }

  if (res.status === 503) {
    const ra = parseRetryAfterHeader(res.headers.get('Retry-After'));
    throw makeHermesError('AI is temporarily busy', 503, 'HERMES_BUSY', {
      attemptStatus: 'busy_wait',
      recoveryAction: 'new_attempt',
      retryAfterSeconds: ra.retryAfterSeconds,
      retryAvailableAt: ra.retryAvailableAt,
    });
  }

  if (res.status === 409) {
    throw makeHermesError(
      'Idempotency key conflict with changed request content. A fresh operation ID and key were created.',
      409,
      'IDEMPOTENCY_CONFLICT',
      { attemptStatus: 'conflict', recoveryAction: 'new_attempt' }
    );
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
      run_id?: string;
    };
    throw makeHermesError(
      errBody.message || errBody.error || `Hermes error (HTTP ${res.status})`,
      502,
      'HERMES_UPSTREAM_ERROR',
      {
        runId: errBody.run_id,
        attemptStatus: 'failed',
        recoveryAction: 'new_attempt',
      }
    );
  }

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const runId =
    typeof payload.run_id === 'string'
      ? payload.run_id
      : typeof payload.id === 'string'
        ? payload.id
        : undefined;
  const runStatus = String(payload.status ?? '').toLowerCase();

  if (runId && options.onRunStarted) {
    await options.onRunStarted(runId);
  }

  if (
    runId &&
    (runStatus === 'running' ||
      runStatus === 'queued' ||
      runStatus === 'in_progress' ||
      runStatus === 'pending')
  ) {
    if (options.onProgress) {
      await options.onProgress(`Waiting for Hermes run (${runStatus})...`);
    }
    return pollRunningHermesRun({
      baseUrl: cfg.hermesBaseUrl,
      apiKey: cfg.hermesApiKey,
      runId,
      operationId,
      idempotencyKey,
      runtimeKind: status.runtimeKind,
      deadlineMs,
      abortSignal: options.abortSignal,
      onProgress: options.onProgress,
    });
  }

  return evaluateRunTerminalOrCompletePayload(
    payload,
    operationId,
    idempotencyKey,
    status.runtimeKind,
    runId
  );
}

export async function checkExistingHermesRun(input: {
  runId: string;
  operationId: string;
  idempotencyKey: string;
}): Promise<
  | { state: 'completed'; result: HermesCallResult }
  | { state: 'running'; runId: string; message: string }
> {
  const cfg = await getEffectiveRuntimeConfig();
  if (cfg.activeProvider !== 'hermes') {
    throw makeHermesError(
      'Remote run status lookup is only used by external Hermes agents. Start a new attempt.',
      404,
      'HERMES_RUN_CHECK_ERROR',
      {
        runId: input.runId,
        attemptStatus: 'failed',
        recoveryAction: 'new_attempt',
      }
    );
  }

  const status = await checkHermesHealthAndCapabilities();
  if (!status.configured) {
    throw makeHermesError('AI is unavailable right now', 503, 'HERMES_NOT_CONFIGURED');
  }
  if (status.status === 'auth_error') {
    throw makeHermesError('AI connection is not set up correctly', 401, 'HERMES_AUTH_ERROR', {
      attemptStatus: 'auth_error',
      recoveryAction: 'none',
    });
  }
  if (!status.reachable) {
    throw makeHermesError('AI is unavailable right now', 503, 'HERMES_UNREACHABLE', {
      runId: input.runId,
      attemptStatus: 'uncertain_connection',
      recoveryAction: 'check_existing',
    });
  }

  let res: globalThis.Response;
  try {
    res = await fetchWithTimeout(
      `${cfg.hermesBaseUrl}/v1/runs/${encodeURIComponent(input.runId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${cfg.hermesApiKey}`,
          Accept: 'application/json',
        },
      },
      Math.min(cfg.timeoutMs, 5000)
    );
  } catch {
    throw makeHermesError('AI is unavailable right now', 503, 'HERMES_UNREACHABLE', {
      runId: input.runId,
      attemptStatus: 'uncertain_connection',
      recoveryAction: 'check_existing',
    });
  }

  if (res.status === 401 || res.status === 403) {
    throw makeHermesError('AI connection is not set up correctly', 401, 'HERMES_AUTH_ERROR', {
      attemptStatus: 'auth_error',
      recoveryAction: 'none',
    });
  }

  if (res.status === 503) {
    const ra = parseRetryAfterHeader(res.headers.get('Retry-After'));
    throw makeHermesError('AI is temporarily busy', 503, 'HERMES_BUSY', {
      runId: input.runId,
      attemptStatus: 'busy_wait',
      recoveryAction: 'new_attempt',
      retryAfterSeconds: ra.retryAfterSeconds,
      retryAvailableAt: ra.retryAvailableAt,
    });
  }

  if (!res.ok) {
    throw makeHermesError(
      `Unable to verify run status (HTTP ${res.status}).`,
      res.status >= 400 ? res.status : 502,
      'HERMES_RUN_CHECK_ERROR',
      {
        runId: input.runId,
        attemptStatus: 'unknown',
        recoveryAction: 'check_existing',
      }
    );
  }

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const runStatus = String(payload.status ?? '').toLowerCase();

  if (
    runStatus === 'running' ||
    runStatus === 'queued' ||
    runStatus === 'in_progress' ||
    runStatus === 'pending'
  ) {
    return {
      state: 'running',
      runId: input.runId,
      message: `Hermes run ${input.runId} is still ${runStatus}.`,
    };
  }

  return {
    state: 'completed',
    result: evaluateRunTerminalOrCompletePayload(
      payload,
      input.operationId,
      input.idempotencyKey,
      status.runtimeKind,
      input.runId
    ),
  };
}

export async function stopHermesRun(runId: string): Promise<{
  stoppedRemote: boolean;
  remoteStatus?: string;
}> {
  const cfg = await getEffectiveRuntimeConfig();
  if (cfg.activeProvider !== 'hermes' || !cfg.configured || !runId) {
    return { stoppedRemote: false };
  }

  const headers = {
    Authorization: `Bearer ${cfg.hermesApiKey}`,
    'Content-Type': 'application/json',
  };

  for (const suffix of ['stop', 'cancel']) {
    try {
      const res = await fetchWithTimeout(
        `${cfg.hermesBaseUrl}/v1/runs/${encodeURIComponent(runId)}/${suffix}`,
        { method: 'POST', headers },
        Math.min(cfg.timeoutMs, 5000)
      );
      if (res.ok) {
        const body = (await res.json().catch(() => ({}))) as { status?: string };
        return {
          stoppedRemote: true,
          remoteStatus: body.status || 'cancelled',
        };
      }
    } catch {
      // try next or return stoppedRemote: false
    }
  }
  return { stoppedRemote: false };
}
