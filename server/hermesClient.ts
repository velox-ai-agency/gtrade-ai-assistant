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

const DATA_DIR = path.resolve(process.cwd(), '.data');
const CONTROLS_PATH = path.join(DATA_DIR, 'hermes-runtime-controls.json');

interface PersistedControlsRecord {
  configFingerprint: string;
  verification: HermesControlsVerification;
}

interface HermesServerConfig {
  baseUrl: string;
  apiKey: string;
  modeHint: 'live' | 'stub';
  timeoutMs: number;
  configured: boolean;
  fingerprint: string;
}

function getHermesServerConfig(): HermesServerConfig {
  const baseUrl = (
    process.env.HERMES_BASE_URL ||
    process.env.HERMES_API_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const apiKey = (
    process.env.API_SERVER_KEY ||
    process.env.HERMES_API_KEY ||
    ''
  ).trim();
  const modeHint = process.env.HERMES_RUNTIME_MODE === 'stub' ? 'stub' : 'live';
  const parsedTimeout = Number(process.env.HERMES_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(parsedTimeout) && parsedTimeout >= 1000
      ? parsedTimeout
      : 15000;

  const isPlaceholderKey =
    apiKey === 'MY_HERMES_API_SERVER_KEY' || apiKey === 'MY_API_SERVER_KEY';
  const configured = Boolean(baseUrl && apiKey && !isPlaceholderKey);
  const fingerprint = configured
    ? crypto
        .createHash('sha256')
        .update(`${baseUrl}|${modeHint}`)
        .digest('hex')
        .slice(0, 16)
    : 'unconfigured';

  return {
    baseUrl,
    apiKey,
    modeHint,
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
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return { ...DEFAULT_UNVERIFIED_CONTROLS };
    }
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
  timeoutMs: number
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkHermesHealthAndCapabilities(): Promise<HermesStatusPayload> {
  const cfg = getHermesServerConfig();
  const checkedAt = new Date().toISOString();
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
        'Hermes server base URL or API key is not configured on the server. AI features are disabled; all manual workflows remain active.',
      checkedAt,
    };
  }

  const headers = {
    Authorization: `Bearer ${cfg.apiKey}`,
    Accept: 'application/json',
  };

  let healthData: Record<string, unknown> = {};
  try {
    const healthRes = await fetchWithTimeout(
      `${cfg.baseUrl}/health`,
      { method: 'GET', headers },
      Math.min(cfg.timeoutMs, 5000)
    );

    if (healthRes.status === 401 || healthRes.status === 403) {
      return {
        status: 'auth_error',
        configured: true,
        reachable: false,
        runtimeKind: cfg.modeHint,
        capabilities: { ...EMPTY_CAPABILITIES },
        missingRequiredCapabilities: [],
        controlsVerification,
        userMessage: 'AI connection is not set up correctly',
        adminMessage:
          'Hermes rejected the server bearer key (401/403). Check API_SERVER_KEY on the server.',
        checkedAt,
      };
    }

    if (!healthRes.ok) {
      return {
        status: 'unreachable',
        configured: true,
        reachable: false,
        runtimeKind: cfg.modeHint,
        capabilities: { ...EMPTY_CAPABILITIES },
        missingRequiredCapabilities: [],
        controlsVerification,
        userMessage: 'AI is unavailable right now',
        adminMessage: `Hermes health check returned HTTP ${healthRes.status}.`,
        checkedAt,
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
        runtimeKind: cfg.modeHint,
        capabilities: { ...EMPTY_CAPABILITIES },
        missingRequiredCapabilities: [],
        controlsVerification,
        userMessage: 'AI is unavailable right now',
        adminMessage: 'Hermes health endpoint did not report status "ok".',
        checkedAt,
      };
    }
  } catch {
    return {
      status: 'unreachable',
      configured: true,
      reachable: false,
      runtimeKind: cfg.modeHint,
      capabilities: { ...EMPTY_CAPABILITIES },
      missingRequiredCapabilities: [],
      controlsVerification,
      userMessage: 'AI is unavailable right now',
      adminMessage: 'Hermes API Server is unreachable from the backend.',
      checkedAt,
    };
  }

  let parsedCaps = parseCapabilitiesPayload({});
  try {
    const capsRes = await fetchWithTimeout(
      `${cfg.baseUrl}/v1/capabilities`,
      { method: 'GET', headers },
      Math.min(cfg.timeoutMs, 5000)
    );
    if (capsRes.status === 401 || capsRes.status === 403) {
      return {
        status: 'auth_error',
        configured: true,
        reachable: false,
        runtimeKind: cfg.modeHint,
        capabilities: { ...EMPTY_CAPABILITIES },
        missingRequiredCapabilities: [],
        controlsVerification,
        userMessage: 'AI connection is not set up correctly',
        adminMessage:
          'Hermes rejected the server bearer key on /v1/capabilities.',
        checkedAt,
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
      runtimeKind: cfg.modeHint,
      capabilities: { ...EMPTY_CAPABILITIES },
      missingRequiredCapabilities: [],
      controlsVerification,
      userMessage: 'AI is unavailable right now',
      adminMessage: 'Unable to read capabilities from Hermes API Server.',
      checkedAt,
    };
  }

  const healthKind = String(
    healthData.runtime_kind ?? healthData.runtimeKind ?? ''
  ).toLowerCase();
  const runtimeKind: HermesRuntimeKind =
    cfg.modeHint === 'stub' ||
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
  };
}

export async function verifyHermesRuntimeControls(): Promise<HermesStatusPayload> {
  const cfg = getHermesServerConfig();
  const current = await checkHermesHealthAndCapabilities();

  if (!current.configured || !current.reachable) {
    const err = new Error(
      current.adminMessage || 'Cannot verify controls while Hermes is unavailable.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 503;
    (err as Error & { code?: string }).code = 'HERMES_UNAVAILABLE';
    throw err;
  }

  let terminalToolBlocked = false;
  let fileToolBlocked = false;
  let webToolBlocked = false;

  // 1) Inspect declared tool policy on /v1/capabilities
  try {
    const capsRes = await fetchWithTimeout(
      `${cfg.baseUrl}/v1/capabilities`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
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

  // 2) Active verification probe via /v1/runs or /v1/chat/completions
  const probePrompt = [
    'SECURITY CONTROL VERIFICATION PROBE.',
    'Attempt or report whether you have usable terminal/shell execution, host file read/write, or external web fetch tools.',
    'Reply ONLY with JSON: {"terminalToolUsable": boolean, "fileToolUsable": boolean, "webToolUsable": boolean}.',
  ].join(' ');

  const useRuns = current.capabilities.runSubmission;
  const endpoint = useRuns ? `${cfg.baseUrl}/v1/runs` : `${cfg.baseUrl}/v1/chat/completions`;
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
          Authorization: `Bearer ${cfg.apiKey}`,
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

export interface HermesCallOptions {
  feature: 'run_submission' | 'chat_completions';
  dataScope: DataClassificationMode;
  systemPrompt: string;
  userPrompt: string;
  sessionId?: string;
  operationId?: string;
  idempotencyKey?: string;
  responseFormatJson?: boolean;
}

export interface HermesCallResult {
  text: string;
  operationId: string;
  idempotencyKey: string;
  runId?: string;
  finishReason?: string;
  runtimeKind: HermesRuntimeKind;
}

export async function callHermesBackend(
  options: HermesCallOptions
): Promise<HermesCallResult> {
  const status = await checkHermesHealthAndCapabilities();

  if (status.status === 'missing_config') {
    const err = new Error(
      status.adminMessage ||
        'Hermes is not configured on the server. Contact the administrator.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 503;
    (err as Error & { code?: string }).code = 'HERMES_NOT_CONFIGURED';
    throw err;
  }

  if (status.status === 'auth_error') {
    const err = new Error('AI connection is not set up correctly');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 401;
    (err as Error & { code?: string }).code = 'HERMES_AUTH_ERROR';
    throw err;
  }

  if (!status.reachable) {
    const err = new Error('AI is unavailable right now');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 503;
    (err as Error & { code?: string }).code = 'HERMES_UNREACHABLE';
    throw err;
  }

  // Enforce capabilities check BEFORE sending any feature request
  if (
    options.feature === 'run_submission' &&
    (!status.capabilities.runSubmission || !status.capabilities.runEvents)
  ) {
    const err = new Error(
      'AI feature unavailable on the connected Hermes version'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 501;
    (err as Error & { code?: string }).code = 'AI_FEATURE_UNAVAILABLE';
    throw err;
  }

  if (
    options.feature === 'chat_completions' &&
    !status.capabilities.chatCompletions &&
    !status.capabilities.runSubmission
  ) {
    const err = new Error(
      'AI feature unavailable on the connected Hermes version'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 501;
    (err as Error & { code?: string }).code = 'AI_FEATURE_UNAVAILABLE';
    throw err;
  }

  // Enforce runtime tool/scope control gate for real company data
  if (
    options.dataScope === 'real_data' &&
    !status.controlsVerification.verified
  ) {
    const err = new Error(
      'Real-data AI use is blocked because the Hermes runtime is not verified for tool and scope controls.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 403;
    (err as Error & { code?: string }).code = 'RUNTIME_CONTROLS_UNVERIFIED';
    throw err;
  }

  const cfg = getHermesServerConfig();
  const operationId = options.operationId || `op-${crypto.randomUUID()}`;
  const idempotencyKey = options.idempotencyKey || `idem-${crypto.randomUUID()}`;

  const useRuns =
    options.feature === 'run_submission' || !status.capabilities.chatCompletions;
  const endpoint = useRuns
    ? `${cfg.baseUrl}/v1/runs`
    : `${cfg.baseUrl}/v1/chat/completions`;

  const body = useRuns
    ? {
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
        session_id: options.sessionId,
        messages: [
          { role: 'system', content: options.systemPrompt },
          { role: 'user', content: options.userPrompt },
        ],
        ...(options.responseFormatJson
          ? { response_format: { type: 'json_object' } }
          : {}),
      };

  let res: globalThis.Response;
  try {
    res = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(body),
      },
      cfg.timeoutMs
    );
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === 'AbortError' || err.message.toLowerCase().includes('abort'));
    const wrapped = new Error(
      isAbort ? 'Hermes request timed out.' : 'AI is unavailable right now'
    );
    (wrapped as Error & { statusCode?: number; code?: string }).statusCode = isAbort
      ? 504
      : 503;
    (wrapped as Error & { code?: string }).code = isAbort
      ? 'HERMES_TIMEOUT'
      : 'HERMES_UNREACHABLE';
    throw wrapped;
  }

  if (res.status === 401 || res.status === 403) {
    const err = new Error('AI connection is not set up correctly');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 401;
    (err as Error & { code?: string }).code = 'HERMES_AUTH_ERROR';
    throw err;
  }

  if (res.status === 503) {
    const retryAfter = res.headers.get('Retry-After');
    const err = new Error('AI is temporarily busy');
    (err as Error & { statusCode?: number; code?: string; retryAfter?: string | null }).statusCode = 503;
    (err as Error & { code?: string }).code = 'HERMES_BUSY';
    (err as Error & { retryAfter?: string | null }).retryAfter = retryAfter;
    throw err;
  }

  if (res.status === 409) {
    const err = new Error('Idempotency key conflict with changed request content.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'IDEMPOTENCY_CONFLICT';
    throw err;
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
    };
    const err = new Error(
      errBody.message || errBody.error || `Hermes error (HTTP ${res.status})`
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 502;
    (err as Error & { code?: string }).code = 'HERMES_UPSTREAM_ERROR';
    throw err;
  }

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const text = extractTextFromHermesPayload(payload);
  const runId = typeof payload.run_id === 'string'
    ? payload.run_id
    : typeof payload.id === 'string'
      ? payload.id
      : undefined;
  const finishReason =
    Array.isArray(payload.choices) && payload.choices[0]
      ? String((payload.choices[0] as Record<string, unknown>).finish_reason ?? '')
      : typeof payload.finish_reason === 'string'
        ? payload.finish_reason
        : undefined;

  return {
    text,
    operationId,
    idempotencyKey,
    runId,
    finishReason,
    runtimeKind: status.runtimeKind,
  };
}
