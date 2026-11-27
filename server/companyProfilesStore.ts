import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  CompanyOnboardingProfile,
  CompanyProfilesStoreSnapshot,
  CompanyProfileValuesSnapshot,
  CompanyProfileVersionSnapshot,
  MarketsAnswerField,
  OnboardingFieldKey,
  OnboardingStepId,
  ProductsAnswerField,
  StagedCompanyProfileEdit,
  StringAnswerField,
} from '../src/types/companyOnboarding';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'company-profiles.json');

const VALID_STEPS: OnboardingStepId[] = [
  'companyName',
  'country',
  'businessActivity',
  'mainProducts',
  'targetMarkets',
  'review',
];

const VALID_FIELD_KEYS: OnboardingFieldKey[] = [
  'companyName',
  'country',
  'businessActivity',
  'mainProducts',
  'targetMarkets',
];

function emptySnapshot(): CompanyProfilesStoreSnapshot {
  return {
    profiles: [],
    activeProfileId: null,
  };
}

function extractValuesSnapshot(
  src: Pick<
    CompanyOnboardingProfile,
    'companyName' | 'country' | 'businessActivity' | 'mainProducts' | 'targetMarkets' | 'notes'
  >
): CompanyProfileValuesSnapshot {
  return {
    companyName: { ...src.companyName },
    country: { ...src.country },
    businessActivity: { ...src.businessActivity },
    mainProducts: {
      status: src.mainProducts.status,
      items: src.mainProducts.items.map((item) => ({ ...item })),
    },
    targetMarkets: {
      status: src.targetMarkets.status,
      items: [...src.targetMarkets.items],
    },
    notes: src.notes ?? '',
  };
}

function normalizeProfile(raw: CompanyOnboardingProfile): CompanyOnboardingProfile {
  const isConfirmed = raw.status === 'confirmed';
  const version =
    typeof raw.version === 'number'
      ? raw.version
      : isConfirmed
        ? 1
        : 0;
  let versions: CompanyProfileVersionSnapshot[] = Array.isArray(raw.versions)
    ? raw.versions
    : [];

  if (isConfirmed && versions.length === 0) {
    versions = [
      {
        version: version > 0 ? version : 1,
        confirmedAt: raw.confirmedAt ?? raw.updatedAt,
        ...extractValuesSnapshot(raw),
      },
    ];
  }

  return {
    ...raw,
    version,
    versions,
    stagedEdit: raw.stagedEdit ?? null,
    notes: raw.notes ?? '',
  };
}

export async function readCompanyProfilesStore(): Promise<CompanyProfilesStoreSnapshot> {
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<CompanyProfilesStoreSnapshot>;
    const profiles = Array.isArray(parsed.profiles)
      ? parsed.profiles.map((p) => normalizeProfile(p as CompanyOnboardingProfile))
      : [];
    const activeProfileId =
      typeof parsed.activeProfileId === 'string' &&
      profiles.some((p) => p.id === parsed.activeProfileId)
        ? parsed.activeProfileId
        : profiles[0]?.id ?? null;
    return { profiles, activeProfileId };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      return emptySnapshot();
    }
    throw err;
  }
}

async function writeCompanyProfilesStore(
  snapshot: CompanyProfilesStoreSnapshot
): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(snapshot, null, 2), 'utf8');
  await fs.rename(tempPath, STORE_PATH);
}

function sanitizeStringField(
  incoming: Partial<StringAnswerField>,
  fieldLabel: string
): StringAnswerField {
  if (incoming.status === 'unknown') {
    return { status: 'unknown', value: null };
  }
  if (incoming.status === 'unanswered') {
    return { status: 'unanswered', value: null };
  }
  if (incoming.status === 'answered') {
    const trimmed = typeof incoming.value === 'string' ? incoming.value.trim() : '';
    if (!trimmed) {
      const err = new Error(`${fieldLabel} cannot be blank when answered.`);
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    return { status: 'answered', value: trimmed };
  }
  const err = new Error(`Invalid status for ${fieldLabel}.`);
  (err as Error & { statusCode?: number }).statusCode = 400;
  throw err;
}

function sanitizeProductsField(
  incoming: Partial<ProductsAnswerField>
): ProductsAnswerField {
  if (incoming.status === 'unknown') {
    return { status: 'unknown', items: [] };
  }
  if (incoming.status === 'unanswered') {
    return { status: 'unanswered', items: [] };
  }
  if (incoming.status === 'answered') {
    const items = Array.isArray(incoming.items)
      ? incoming.items
          .map((item, idx) => ({
            id:
              typeof item?.id === 'string' && item.id.trim()
                ? item.id.trim()
                : `prd-${Date.now()}-${idx}`,
            name: typeof item?.name === 'string' ? item.name.trim() : '',
            description:
              typeof item?.description === 'string' ? item.description.trim() : '',
          }))
          .filter((item) => item.name.length > 0)
      : [];

    if (items.length === 0) {
      const err = new Error('At least one product name is required when answered.');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    return { status: 'answered', items };
  }
  const err = new Error('Invalid status for mainProducts.');
  (err as Error & { statusCode?: number }).statusCode = 400;
  throw err;
}

function sanitizeMarketsField(
  incoming: Partial<MarketsAnswerField>
): MarketsAnswerField {
  if (incoming.status === 'unknown') {
    return { status: 'unknown', items: [] };
  }
  if (incoming.status === 'unanswered') {
    return { status: 'unanswered', items: [] };
  }
  if (incoming.status === 'answered') {
    const items = Array.isArray(incoming.items)
      ? Array.from(
          new Set(
            incoming.items
              .map((m) => (typeof m === 'string' ? m.trim() : ''))
              .filter((m) => m.length > 0)
          )
        )
      : [];
    if (items.length === 0) {
      const err = new Error(
        'Target countries or regions cannot be empty when marked answered.'
      );
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    return { status: 'answered', items };
  }
  const err = new Error('Invalid status for targetMarkets.');
  (err as Error & { statusCode?: number }).statusCode = 400;
  throw err;
}

export async function createEmptyCompanyDraft(): Promise<{
  profile: CompanyOnboardingProfile;
  snapshot: CompanyProfilesStoreSnapshot;
}> {
  const store = await readCompanyProfilesStore();
  const nowIso = new Date().toISOString();
  const profile: CompanyOnboardingProfile = {
    id: `cmp-prof-${crypto.randomUUID().slice(0, 8)}`,
    status: 'draft',
    currentStep: 'companyName',
    version: 0,
    versions: [],
    stagedEdit: null,
    companyName: { status: 'unanswered', value: null },
    country: { status: 'unanswered', value: null },
    businessActivity: { status: 'unanswered', value: null },
    mainProducts: { status: 'unanswered', items: [] },
    targetMarkets: { status: 'unanswered', items: [] },
    notes: '',
    createdAt: nowIso,
    updatedAt: nowIso,
    confirmedAt: null,
  };

  const nextSnapshot: CompanyProfilesStoreSnapshot = {
    profiles: [profile, ...store.profiles],
    activeProfileId: profile.id,
  };
  await writeCompanyProfilesStore(nextSnapshot);
  return { profile, snapshot: nextSnapshot };
}

export interface UpdateCompanyDraftInput {
  currentStep?: OnboardingStepId;
  companyName?: Partial<StringAnswerField>;
  country?: Partial<StringAnswerField>;
  businessActivity?: Partial<StringAnswerField>;
  mainProducts?: Partial<ProductsAnswerField>;
  targetMarkets?: Partial<MarketsAnswerField>;
  notes?: string;
}

export async function updateCompanyProfileDraft(
  id: string,
  patch: UpdateCompanyDraftInput
): Promise<{
  profile: CompanyOnboardingProfile;
  snapshot: CompanyProfilesStoreSnapshot;
}> {
  const store = await readCompanyProfilesStore();
  const idx = store.profiles.findIndex((p) => p.id === id);
  if (idx === -1) {
    const err = new Error(`Company profile "${id}" not found.`);
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const existing = store.profiles[idx];
  if (existing.status === 'confirmed') {
    const err = new Error(
      'Confirmed profiles cannot be modified directly. Start and approve a staged edit instead.'
    );
    (err as Error & { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const nowIso = new Date().toISOString();

  const updated: CompanyOnboardingProfile = {
    ...existing,
    companyName: patch.companyName
      ? sanitizeStringField(patch.companyName, 'companyName')
      : existing.companyName,
    country: patch.country
      ? sanitizeStringField(patch.country, 'country')
      : existing.country,
    businessActivity: patch.businessActivity
      ? sanitizeStringField(patch.businessActivity, 'businessActivity')
      : existing.businessActivity,
    mainProducts: patch.mainProducts
      ? sanitizeProductsField(patch.mainProducts)
      : existing.mainProducts,
    targetMarkets: patch.targetMarkets
      ? sanitizeMarketsField(patch.targetMarkets)
      : existing.targetMarkets,
    notes: typeof patch.notes === 'string' ? patch.notes : existing.notes ?? '',
    currentStep:
      patch.currentStep && VALID_STEPS.includes(patch.currentStep)
        ? patch.currentStep
        : existing.currentStep,
    updatedAt: nowIso,
  };

  const nextProfiles = [...store.profiles];
  nextProfiles[idx] = updated;

  const nextSnapshot: CompanyProfilesStoreSnapshot = {
    profiles: nextProfiles,
    activeProfileId: updated.id,
  };
  await writeCompanyProfilesStore(nextSnapshot);
  return { profile: updated, snapshot: nextSnapshot };
}

export async function confirmCompanyProfile(id: string): Promise<{
  profile: CompanyOnboardingProfile;
  snapshot: CompanyProfilesStoreSnapshot;
}> {
  const store = await readCompanyProfilesStore();
  const idx = store.profiles.findIndex((p) => p.id === id);
  if (idx === -1) {
    const err = new Error(`Company profile "${id}" not found.`);
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const existing = store.profiles[idx];
  const incomplete =
    existing.companyName.status === 'unanswered' ||
    existing.country.status === 'unanswered' ||
    existing.businessActivity.status === 'unanswered' ||
    existing.mainProducts.status === 'unanswered' ||
    existing.targetMarkets.status === 'unanswered';

  if (incomplete) {
    const err = new Error(
      'All onboarding questions must be answered or marked "I don\'t know yet" before confirming.'
    );
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  if (existing.status === 'confirmed') {
    return { profile: existing, snapshot: store };
  }

  const nowIso = new Date().toISOString();
  const nextVersion = Math.max(1, existing.version + 1);
  const versionSnapshot: CompanyProfileVersionSnapshot = {
    version: nextVersion,
    confirmedAt: nowIso,
    ...extractValuesSnapshot(existing),
  };

  const confirmed: CompanyOnboardingProfile = {
    ...existing,
    status: 'confirmed',
    currentStep: 'review',
    version: nextVersion,
    versions: [versionSnapshot, ...existing.versions],
    stagedEdit: null,
    confirmedAt: nowIso,
    updatedAt: nowIso,
  };

  const nextProfiles = [...store.profiles];
  nextProfiles[idx] = confirmed;

  const nextSnapshot: CompanyProfilesStoreSnapshot = {
    profiles: nextProfiles,
    activeProfileId: confirmed.id,
  };
  await writeCompanyProfilesStore(nextSnapshot);
  return { profile: confirmed, snapshot: nextSnapshot };
}

export interface StagedEditPatchInput {
  activeField?: OnboardingFieldKey | null;
  companyName?: Partial<StringAnswerField>;
  country?: Partial<StringAnswerField>;
  businessActivity?: Partial<StringAnswerField>;
  mainProducts?: Partial<ProductsAnswerField>;
  targetMarkets?: Partial<MarketsAnswerField>;
  notes?: string;
}

export async function upsertStagedEdit(
  id: string,
  input: StagedEditPatchInput
): Promise<{
  profile: CompanyOnboardingProfile;
  snapshot: CompanyProfilesStoreSnapshot;
}> {
  const store = await readCompanyProfilesStore();
  const idx = store.profiles.findIndex((p) => p.id === id);
  if (idx === -1) {
    const err = new Error(`Company profile "${id}" not found.`);
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const existing = store.profiles[idx];
  if (existing.status !== 'confirmed') {
    const err = new Error(
      'Staged edits are only available on confirmed company profiles.'
    );
    (err as Error & { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const nowIso = new Date().toISOString();
  const baseStaged: StagedCompanyProfileEdit = existing.stagedEdit ?? {
    id: `stg-${crypto.randomUUID().slice(0, 8)}`,
    baseVersion: existing.version,
    draftValues: extractValuesSnapshot(existing),
    activeField: 'country',
    startedAt: nowIso,
    updatedAt: nowIso,
  };

  const prevValues = baseStaged.draftValues;
  const nextValues: CompanyProfileValuesSnapshot = {
    companyName: input.companyName
      ? sanitizeStringField(input.companyName, 'companyName')
      : prevValues.companyName,
    country: input.country
      ? sanitizeStringField(input.country, 'country')
      : prevValues.country,
    businessActivity: input.businessActivity
      ? sanitizeStringField(input.businessActivity, 'businessActivity')
      : prevValues.businessActivity,
    mainProducts: input.mainProducts
      ? sanitizeProductsField(input.mainProducts)
      : prevValues.mainProducts,
    targetMarkets: input.targetMarkets
      ? sanitizeMarketsField(input.targetMarkets)
      : prevValues.targetMarkets,
    notes: typeof input.notes === 'string' ? input.notes : prevValues.notes,
  };

  const nextActiveField =
    input.activeField === null
      ? null
      : input.activeField && VALID_FIELD_KEYS.includes(input.activeField)
        ? input.activeField
        : baseStaged.activeField;

  const nextStaged: StagedCompanyProfileEdit = {
    ...baseStaged,
    draftValues: nextValues,
    activeField: nextActiveField,
    updatedAt: nowIso,
  };

  // Confirmed fields, version, and versions history remain strictly untouched
  const updated: CompanyOnboardingProfile = {
    ...existing,
    stagedEdit: nextStaged,
  };

  const nextProfiles = [...store.profiles];
  nextProfiles[idx] = updated;

  const nextSnapshot: CompanyProfilesStoreSnapshot = {
    profiles: nextProfiles,
    activeProfileId: updated.id,
  };
  await writeCompanyProfilesStore(nextSnapshot);
  return { profile: updated, snapshot: nextSnapshot };
}

export async function approveStagedEdit(id: string): Promise<{
  profile: CompanyOnboardingProfile;
  snapshot: CompanyProfilesStoreSnapshot;
}> {
  const store = await readCompanyProfilesStore();
  const idx = store.profiles.findIndex((p) => p.id === id);
  if (idx === -1) {
    const err = new Error(`Company profile "${id}" not found.`);
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const existing = store.profiles[idx];
  if (existing.status !== 'confirmed' || !existing.stagedEdit) {
    const err = new Error('No pending staged edit to approve.');
    (err as Error & { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const nowIso = new Date().toISOString();
  const nextVersion = existing.version + 1;
  const applied = existing.stagedEdit.draftValues;

  const newVersionSnapshot: CompanyProfileVersionSnapshot = {
    version: nextVersion,
    confirmedAt: nowIso,
    ...extractValuesSnapshot({ ...existing, ...applied }),
  };

  const updated: CompanyOnboardingProfile = {
    ...existing,
    version: nextVersion,
    versions: [newVersionSnapshot, ...existing.versions],
    stagedEdit: null,
    companyName: applied.companyName,
    country: applied.country,
    businessActivity: applied.businessActivity,
    mainProducts: applied.mainProducts,
    targetMarkets: applied.targetMarkets,
    notes: applied.notes,
    confirmedAt: nowIso,
    updatedAt: nowIso,
  };

  const nextProfiles = [...store.profiles];
  nextProfiles[idx] = updated;

  const nextSnapshot: CompanyProfilesStoreSnapshot = {
    profiles: nextProfiles,
    activeProfileId: updated.id,
  };
  await writeCompanyProfilesStore(nextSnapshot);
  return { profile: updated, snapshot: nextSnapshot };
}

export async function cancelStagedEdit(id: string): Promise<{
  profile: CompanyOnboardingProfile;
  snapshot: CompanyProfilesStoreSnapshot;
}> {
  const store = await readCompanyProfilesStore();
  const idx = store.profiles.findIndex((p) => p.id === id);
  if (idx === -1) {
    const err = new Error(`Company profile "${id}" not found.`);
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const existing = store.profiles[idx];
  const updated: CompanyOnboardingProfile = {
    ...existing,
    stagedEdit: null,
  };

  const nextProfiles = [...store.profiles];
  nextProfiles[idx] = updated;

  const nextSnapshot: CompanyProfilesStoreSnapshot = {
    profiles: nextProfiles,
    activeProfileId: updated.id,
  };
  await writeCompanyProfilesStore(nextSnapshot);
  return { profile: updated, snapshot: nextSnapshot };
}

export async function selectActiveCompanyProfile(
  id: string
): Promise<CompanyProfilesStoreSnapshot> {
  const store = await readCompanyProfilesStore();
  if (!store.profiles.some((p) => p.id === id)) {
    const err = new Error(`Company profile "${id}" not found.`);
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  const nextSnapshot: CompanyProfilesStoreSnapshot = {
    profiles: store.profiles,
    activeProfileId: id,
  };
  await writeCompanyProfilesStore(nextSnapshot);
  return nextSnapshot;
}

export async function deleteCompanyProfile(
  id: string
): Promise<CompanyProfilesStoreSnapshot> {
  const store = await readCompanyProfilesStore();
  const nextProfiles = store.profiles.filter((p) => p.id !== id);
  const nextSnapshot: CompanyProfilesStoreSnapshot = {
    profiles: nextProfiles,
    activeProfileId:
      store.activeProfileId === id
        ? nextProfiles[0]?.id ?? null
        : store.activeProfileId,
  };
  await writeCompanyProfilesStore(nextSnapshot);
  return nextSnapshot;
}
