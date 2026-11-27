import {
  AssistantConversationMessage,
  DataClassificationMode,
  HermesAssistantAskResponse,
  HermesScreenHintResponse,
  HermesStatusPayload,
  ScopedRecordType,
  ScopedTaskType,
} from '../types/hermes';

export async function fetchHermesStatus(): Promise<HermesStatusPayload> {
  const res = await fetch('/api/hermes/status');
  if (!res.ok) {
    throw new Error('Unable to check backend Hermes status.');
  }
  return (await res.json()) as HermesStatusPayload;
}

export async function verifyHermesControlsRequest(): Promise<HermesStatusPayload> {
  const res = await fetch('/api/hermes/verify-controls', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || 'Unable to verify Hermes runtime controls.');
  }
  return (await res.json()) as HermesStatusPayload;
}

export async function fetchAssistantHistory(
  recordType: ScopedRecordType,
  recordId: string
): Promise<AssistantConversationMessage[]> {
  const params = new URLSearchParams({ recordType, recordId });
  const res = await fetch(`/api/hermes/assistant/history?${params.toString()}`);
  if (!res.ok) {
    return [];
  }
  const data = (await res.json()) as {
    messages?: AssistantConversationMessage[];
  };
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function askHermesAssistantRequest(input: {
  message: string;
  screenName: string;
  dataScope: DataClassificationMode;
  recordType: ScopedRecordType;
  recordId: string;
  taskType: ScopedTaskType;
  exporterProfileId?: string | null;
  openDraftSnapshot?: Record<string, unknown> | null;
}): Promise<HermesAssistantAskResponse> {
  const res = await fetch('/api/hermes/assistant/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
    };
    const err = new Error(body.message || 'AI is unavailable right now');
    (err as Error & { code?: string }).code = body.error;
    throw err;
  }
  return (await res.json()) as HermesAssistantAskResponse;
}

export async function requestScreenHint(input: {
  screenName: string;
  dataScope: DataClassificationMode;
  recordType: ScopedRecordType;
  recordId: string;
  taskType: ScopedTaskType;
  exporterProfileId?: string | null;
  openDraftSnapshot?: Record<string, unknown> | null;
  prompt?: string;
}): Promise<HermesScreenHintResponse> {
  const res = await fetch('/api/hermes/screen-hint', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
    };
    const err = new Error(body.message || 'AI is unavailable right now');
    (err as Error & { code?: string }).code = body.error;
    throw err;
  }
  return (await res.json()) as HermesScreenHintResponse;
}
