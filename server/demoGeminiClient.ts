import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

const DEMO_GEMINI_MODEL = 'gemini-4-hydrogen';

export interface GroundingSourceLink {
  title: string;
  uri: string;
}

export interface BuiltinGeminiCallOptions {
  systemPrompt: string;
  userPrompt: string;
  responseFormatJson?: boolean;
  useGoogleSearch?: boolean;
  operationId?: string;
  idempotencyKey?: string;
  abortSignal?: AbortSignal;
  onProgress?: (step: string) => void | Promise<void>;
}

export interface BuiltinGeminiCallResult {
  text: string;
  operationId: string;
  idempotencyKey: string;
  runId: string;
  finishReason?: string;
  isPartial: boolean;
  partialNotice?: string;
  groundingSources?: GroundingSourceLink[];
}

function makeGeminiError(
  message: string,
  statusCode: number,
  code: string,
  extra?: Record<string, unknown>
): Error {
  const err = new Error(message);
  Object.assign(err, { statusCode, code, ...(extra ?? {}) });
  return err;
}

export function isBuiltinGeminiConfigured(): boolean {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

const searchToolDisabledKeys = new Set<string>();

export async function callBuiltinGemini(
  options: BuiltinGeminiCallOptions
): Promise<BuiltinGeminiCallResult> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw makeGeminiError(
      'Built-in Demo AI requires GEMINI_API_KEY in the server environment.',
      503,
      'HERMES_NOT_CONFIGURED',
      { attemptStatus: 'failed', recoveryAction: 'none' }
    );
  }

  if (options.abortSignal?.aborted) {
    throw makeGeminiError('Request stopped.', 409, 'HERMES_RUN_CANCELLED', {
      attemptStatus: 'cancelled',
      recoveryAction: 'new_attempt',
    });
  }

  const operationId = options.operationId || `op-${crypto.randomUUID()}`;
  const idempotencyKey = options.idempotencyKey || `idem-${crypto.randomUUID()}`;
  const runId = `demo-gemini-${crypto.randomUUID().slice(0, 12)}`;

  if (options.onProgress) {
    await options.onProgress('Connecting to built-in Demo AI...');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  if (options.onProgress) {
    await options.onProgress('Generating response from built-in workspace model...');
  }

  let abortReject: ((reason?: unknown) => void) | null = null;
  const abortPromise = new Promise<never>((_resolve, reject) => {
    abortReject = reject;
  });

  const onAbort = () => {
    abortReject?.(
      makeGeminiError('Request stopped.', 409, 'HERMES_RUN_CANCELLED', {
        runId,
        attemptStatus: 'cancelled',
        recoveryAction: 'new_attempt',
      })
    );
  };

  if (options.abortSignal) {
    options.abortSignal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    const keyFingerprint = crypto
      .createHash('sha256')
      .update(apiKey)
      .digest('hex')
      .slice(0, 12);
    const useSearch =
      Boolean(options.useGoogleSearch) &&
      !searchToolDisabledKeys.has(keyFingerprint);

    const runGenerate = async (withSearchTool: boolean) => {
      const generatePromise = ai.models.generateContent({
        model: DEMO_GEMINI_MODEL,
        contents: options.userPrompt,
        config: {
          systemInstruction: options.systemPrompt,
          ...(withSearchTool
            ? { tools: [{ googleSearch: {} }] }
            : options.responseFormatJson
              ? { responseMimeType: 'application/json' }
              : {}),
        },
      });
      return Promise.race([generatePromise, abortPromise]);
    };

    let response;
    try {
      response = await runGenerate(useSearch);
    } catch (searchErr) {
      const maybeStatus = (searchErr as { status?: number; message?: string })
        ?.status;
      const maybeMsg = (searchErr as { message?: string })?.message || '';
      const isSearchToolFailure =
        useSearch &&
        (maybeStatus === 429 ||
          maybeStatus === 400 ||
          /tool|google.?search|grounding|quota|resource exhausted/i.test(
            maybeMsg
          ));
      if (isSearchToolFailure) {
        response = await runGenerate(false);
        searchToolDisabledKeys.add(keyFingerprint);
      } else {
        throw searchErr;
      }
    }

    if (options.abortSignal?.aborted) {
      throw makeGeminiError('Request stopped.', 409, 'HERMES_RUN_CANCELLED', {
        runId,
        attemptStatus: 'cancelled',
        recoveryAction: 'new_attempt',
      });
    }

    const rawText = (response.text || '').trim();
    const finishReason = response.candidates?.[0]?.finishReason
      ? String(response.candidates[0].finishReason)
      : undefined;
    const normFinish = (finishReason ?? '').toLowerCase();
    const isPartial =
      normFinish === 'max_tokens' || normFinish === 'length';

    const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    const groundingSources: GroundingSourceLink[] = Array.isArray(rawChunks)
      ? rawChunks
          .map((chunk: unknown) => {
            const web = (chunk as { web?: { uri?: string; title?: string } })?.web;
            if (web?.uri && typeof web.uri === 'string') {
              return {
                uri: web.uri,
                title:
                  typeof web.title === 'string' && web.title.trim()
                    ? web.title.trim()
                    : web.uri,
              };
            }
            return null;
          })
          .filter((item): item is GroundingSourceLink => Boolean(item))
      : [];

    return {
      text: rawText,
      operationId,
      idempotencyKey,
      runId,
      finishReason,
      isPartial,
      partialNotice: isPartial
        ? 'Partial answer: the model reached its response output limit before finishing. Review carefully before using.'
        : undefined,
      ...(groundingSources.length > 0 ? { groundingSources } : {}),
    };
  } catch (err) {
    const maybeErr = err as { code?: string; status?: number; message?: string };
    if (maybeErr?.code === 'HERMES_RUN_CANCELLED') {
      throw err;
    }

    const status = typeof maybeErr?.status === 'number' ? maybeErr.status : undefined;
    const msg = maybeErr?.message || 'Built-in AI request failed.';

    if (status === 401 || status === 403 || /api key not valid|unauthorized|permission/i.test(msg)) {
      throw makeGeminiError(
        'AI connection is not set up correctly',
        401,
        'HERMES_AUTH_ERROR',
        { runId, attemptStatus: 'auth_error', recoveryAction: 'none' }
      );
    }

    if (status === 429 || status === 503 || /quota|rate limit|resource exhausted|unavailable/i.test(msg)) {
      throw makeGeminiError(
        'AI is temporarily busy',
        503,
        'HERMES_BUSY',
        {
          runId,
          attemptStatus: 'busy_wait',
          recoveryAction: 'new_attempt',
          retryAfterSeconds: 5,
          retryAvailableAt: new Date(Date.now() + 5000).toISOString(),
        }
      );
    }

    throw makeGeminiError(msg, 502, 'HERMES_UPSTREAM_ERROR', {
      runId,
      attemptStatus: 'failed',
      recoveryAction: 'new_attempt',
    });
  } finally {
    if (options.abortSignal) {
      options.abortSignal.removeEventListener('abort', onAbort);
    }
  }
}
