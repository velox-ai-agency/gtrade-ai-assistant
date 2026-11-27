import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  AssistantConversationMessage,
  ScopedRecordType,
} from '../src/types/hermes';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const CONVERSATIONS_PATH = path.join(DATA_DIR, 'assistant-conversations.json');

type ConversationStoreMap = Record<string, AssistantConversationMessage[]>;

export function makeConversationScopeKey(
  recordType: ScopedRecordType,
  recordId: string
): string {
  return `${recordType}:${recordId.trim() || 'default'}`;
}

async function readConversationStoreMap(): Promise<ConversationStoreMap> {
  try {
    const raw = await fs.readFile(CONVERSATIONS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: ConversationStoreMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        clean[k] = v.filter(
          (item): item is AssistantConversationMessage =>
            Boolean(item && typeof item === 'object' && typeof (item as AssistantConversationMessage).question === 'string')
        );
      }
    }
    return clean;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return {};
    }
    throw err;
  }
}

async function writeConversationStoreMap(map: ConversationStoreMap): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${CONVERSATIONS_PATH}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(map, null, 2), 'utf8');
  await fs.rename(tempPath, CONVERSATIONS_PATH);
}

export async function readConversationForRecord(
  recordType: ScopedRecordType,
  recordId: string
): Promise<AssistantConversationMessage[]> {
  const map = await readConversationStoreMap();
  const key = makeConversationScopeKey(recordType, recordId);
  return map[key] ?? [];
}

export async function appendConversationTurn(
  message: AssistantConversationMessage
): Promise<AssistantConversationMessage[]> {
  const map = await readConversationStoreMap();
  const key = makeConversationScopeKey(message.recordType, message.recordId);
  const existing = map[key] ?? [];
  const next = [...existing, message];
  map[key] = next;
  await writeConversationStoreMap(map);
  return next;
}
