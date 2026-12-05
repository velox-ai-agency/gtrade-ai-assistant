import { companyFetch } from './companyContext';
import { HermesStatusPayload } from '../types/hermes';
import {
  SystemRuntimeSettingsPayload,
  UpdateSystemRuntimeSettingsInput,
} from '../types/systemSettings';

export interface SaveSystemRuntimeSettingsResponse
  extends SystemRuntimeSettingsPayload {
  status: HermesStatusPayload;
}

export async function fetchSystemRuntimeSettings(): Promise<SystemRuntimeSettingsPayload> {
  const res = await companyFetch('/api/settings/runtime');
  if (!res.ok) {
    throw new Error('Unable to load system runtime configuration.');
  }
  return (await res.json()) as SystemRuntimeSettingsPayload;
}

export async function saveSystemRuntimeSettings(
  input: UpdateSystemRuntimeSettingsInput
): Promise<SaveSystemRuntimeSettingsResponse> {
  const res = await companyFetch('/api/settings/runtime', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) {
    throw new Error(body.message || 'Unable to save system configuration.');
  }
  return body as unknown as SaveSystemRuntimeSettingsResponse;
}

export async function testSystemRuntimeConnection(): Promise<{
  runtime: SystemRuntimeSettingsPayload;
  status: HermesStatusPayload;
}> {
  const res = await companyFetch('/api/settings/runtime/test-connection', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) {
    throw new Error(body.message || 'Unable to test system runtime connection.');
  }
  return body as unknown as {
    runtime: SystemRuntimeSettingsPayload;
    status: HermesStatusPayload;
  };
}
