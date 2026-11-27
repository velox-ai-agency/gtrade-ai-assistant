import {
  BuyerInquiryRecord,
  CompanyOnboardingProfile,
  CompanyProfilesStoreSnapshot,
  CompanyProfileValuesSnapshot,
  ExtractInquiryResponse,
  MarketsAnswerField,
  OnboardingFieldKey,
  OnboardingStepId,
  ProductsAnswerField,
  StringAnswerField,
} from '../types/companyOnboarding';
import { DataClassificationMode } from '../types/hermes';

export const ONBOARDING_QUESTION_STEPS: Exclude<OnboardingStepId, 'review'>[] = [
  'companyName',
  'country',
  'businessActivity',
  'mainProducts',
  'targetMarkets',
];

const LOCAL_STORAGE_KEY = 'smart_ai_trader_company_profiles_v1';

const UNKNOWN_PHRASES = new Set([
  "i don't know yet",
  'i dont know yet',
  "don't know yet",
  'dont know yet',
  "i don't know",
  'i dont know',
  "don't know",
  'dont know',
  'unknown',
  'not sure yet',
  'لا أعرف بعد',
  'لا اعرف بعد',
  'غير متأكد',
  'غير محدد بعد',
]);

export function isUnknownAnswerText(raw: string): boolean {
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return UNKNOWN_PHRASES.has(normalized);
}

export function getNextStepAfter(step: OnboardingStepId): OnboardingStepId {
  const idx = ONBOARDING_QUESTION_STEPS.indexOf(
    step as Exclude<OnboardingStepId, 'review'>
  );
  if (idx === -1 || idx >= ONBOARDING_QUESTION_STEPS.length - 1) {
    return 'review';
  }
  return ONBOARDING_QUESTION_STEPS[idx + 1];
}

export function getPreviousStepBefore(step: OnboardingStepId): OnboardingStepId {
  if (step === 'review') {
    return ONBOARDING_QUESTION_STEPS[ONBOARDING_QUESTION_STEPS.length - 1];
  }
  const idx = ONBOARDING_QUESTION_STEPS.indexOf(step);
  if (idx <= 0) return 'companyName';
  return ONBOARDING_QUESTION_STEPS[idx - 1];
}

export function countCompletedSteps(profile: CompanyOnboardingProfile): number {
  let count = 0;
  if (profile.companyName.status !== 'unanswered') count += 1;
  if (profile.country.status !== 'unanswered') count += 1;
  if (profile.businessActivity.status !== 'unanswered') count += 1;
  if (profile.mainProducts.status !== 'unanswered') count += 1;
  if (profile.targetMarkets.status !== 'unanswered') count += 1;
  return count;
}

export function readCachedCompanyProfiles(): CompanyProfilesStoreSnapshot {
  if (typeof window === 'undefined') {
    return { profiles: [], activeProfileId: null };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return { profiles: [], activeProfileId: null };
    const parsed = JSON.parse(raw) as Partial<CompanyProfilesStoreSnapshot>;
    const rawProfiles = Array.isArray(parsed.profiles) ? parsed.profiles : [];
    const profiles: CompanyOnboardingProfile[] = rawProfiles.map((p) => {
      const version =
        typeof p.version === 'number'
          ? p.version
          : p.status === 'confirmed'
            ? 1
            : 0;
      const versions = Array.isArray(p.versions)
        ? p.versions
        : p.status === 'confirmed' && p.confirmedAt
          ? [
              {
                version,
                confirmedAt: p.confirmedAt,
                companyName: p.companyName,
                country: p.country,
                businessActivity: p.businessActivity,
                mainProducts: p.mainProducts,
                targetMarkets: p.targetMarkets,
                notes: p.notes ?? '',
              },
            ]
          : [];
      return {
        ...p,
        version,
        versions,
        stagedEdit: p.stagedEdit ?? null,
      };
    });
    const activeProfileId =
      typeof parsed.activeProfileId === 'string' &&
      profiles.some((p) => p.id === parsed.activeProfileId)
        ? parsed.activeProfileId
        : profiles[0]?.id ?? null;
    return { profiles, activeProfileId };
  } catch {
    return { profiles: [], activeProfileId: null };
  }
}

export function writeCachedCompanyProfiles(
  snapshot: CompanyProfilesStoreSnapshot
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors
  }
}

export async function fetchCompanyProfilesSnapshot(): Promise<CompanyProfilesStoreSnapshot> {
  const res = await fetch('/api/company-profiles');
  if (!res.ok) {
    throw new Error('Failed to load saved company profiles.');
  }
  const data = (await res.json()) as CompanyProfilesStoreSnapshot;
  writeCachedCompanyProfiles(data);
  return data;
}

export async function startEmptyCompanyDraft(): Promise<{
  profile: CompanyOnboardingProfile;
  snapshot: CompanyProfilesStoreSnapshot;
}> {
  const res = await fetch('/api/company-profiles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || 'Unable to create a new empty company draft.');
  }
  const data = (await res.json()) as {
    profile: CompanyOnboardingProfile;
    snapshot: CompanyProfilesStoreSnapshot;
  };
  writeCachedCompanyProfiles(data.snapshot);
  return data;
}

export interface SaveCompanyDraftPatch {
  currentStep?: OnboardingStepId;
  companyName?: StringAnswerField;
  country?: StringAnswerField;
  businessActivity?: StringAnswerField;
  mainProducts?: ProductsAnswerField;
  targetMarkets?: MarketsAnswerField;
  notes?: string;
}

export async function saveCompanyDraftProgress(
  profileId: string,
  patch: SaveCompanyDraftPatch
): Promise<{
  profile: CompanyOnboardingProfile;
  snapshot: CompanyProfilesStoreSnapshot;
}> {
  const res = await fetch(`/api/company-profiles/${encodeURIComponent(profileId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || 'Unable to save draft progress.');
  }
  const data = (await res.json()) as {
    profile: CompanyOnboardingProfile;
    snapshot: CompanyProfilesStoreSnapshot;
  };
  writeCachedCompanyProfiles(data.snapshot);
  return data;
}

export async function confirmCompanyProfileById(profileId: string): Promise<{
  profile: CompanyOnboardingProfile;
  snapshot: CompanyProfilesStoreSnapshot;
}> {
  const res = await fetch(
    `/api/company-profiles/${encodeURIComponent(profileId)}/confirm`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    }
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || 'Unable to confirm company profile.');
  }
  const data = (await res.json()) as {
    profile: CompanyOnboardingProfile;
    snapshot: CompanyProfilesStoreSnapshot;
  };
  writeCachedCompanyProfiles(data.snapshot);
  return data;
}

export async function selectCompanyProfile(
  profileId: string
): Promise<CompanyProfilesStoreSnapshot> {
  const res = await fetch(
    `/api/company-profiles/${encodeURIComponent(profileId)}/select`,
    { method: 'POST' }
  );
  if (!res.ok) {
    throw new Error('Unable to switch company profile.');
  }
  const snapshot = (await res.json()) as CompanyProfilesStoreSnapshot;
  writeCachedCompanyProfiles(snapshot);
  return snapshot;
}

export async function deleteCompanyProfileById(
  profileId: string
): Promise<CompanyProfilesStoreSnapshot> {
  const res = await fetch(`/api/company-profiles/${encodeURIComponent(profileId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error('Unable to delete company profile.');
  }
  const snapshot = (await res.json()) as CompanyProfilesStoreSnapshot;
  writeCachedCompanyProfiles(snapshot);
  return snapshot;
}

export function getConfirmedProfile(
  snapshot: CompanyProfilesStoreSnapshot
): CompanyOnboardingProfile | null {
  const active = snapshot.profiles.find((p) => p.id === snapshot.activeProfileId);
  if (active && active.status === 'confirmed') {
    return active;
  }
  return snapshot.profiles.find((p) => p.status === 'confirmed') ?? null;
}

export async function fetchBuyerInquiries(): Promise<BuyerInquiryRecord[]> {
  const res = await fetch('/api/inquiries');
  if (!res.ok) {
    throw new Error('Failed to load buyer inquiries.');
  }
  const data = (await res.json()) as { inquiries: BuyerInquiryRecord[] };
  return Array.isArray(data.inquiries) ? data.inquiries : [];
}

export interface BuyerInquiryCreatePayload {
  exporterProfileId?: string;
  rawEmailText?: string;
  buyerName?: string;
  buyerCompany?: string;
  buyerCountry?: string;
  destination?: string;
  destinationCountry?: string;
  product?: string;
  productName?: string;
  variety?: string;
  grade?: string;
  size?: string;
  packaging?: string;
  quantityValue?: number | null;
  quantityUnit?: string;
  quantityMt?: number | null;
  incoterm?: string;
  specialRequirements?: string;
  notes?: string;
  extractionUsedAi?: boolean;
  extractionModel?: string | null;
}

export async function extractBuyerInquiryRequest(input: {
  rawText: string;
  exporterProfileId?: string;
  inquiryId?: string;
  openDraftSnapshot?: Record<string, unknown> | null;
  dataScope?: DataClassificationMode;
}): Promise<ExtractInquiryResponse> {
  const res = await fetch('/api/inquiries/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
    };
    const err = new Error(
      body.message || 'Unable to extract buyer inquiry requirements.'
    );
    (err as Error & { code?: string }).code = body.error;
    throw err;
  }
  return (await res.json()) as ExtractInquiryResponse;
}

export async function createBuyerInquiryRequest(
  input: BuyerInquiryCreatePayload
): Promise<{ inquiry: BuyerInquiryRecord; inquiries: BuyerInquiryRecord[] }> {
  const res = await fetch('/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
    };
    const err = new Error(body.message || 'Unable to create buyer inquiry.');
    (err as Error & { code?: string }).code = body.error;
    throw err;
  }
  return (await res.json()) as {
    inquiry: BuyerInquiryRecord;
    inquiries: BuyerInquiryRecord[];
  };
}

export async function deleteBuyerInquiryRequest(
  inquiryId: string
): Promise<BuyerInquiryRecord[]> {
  const res = await fetch(`/api/inquiries/${encodeURIComponent(inquiryId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error('Unable to delete buyer inquiry.');
  }
  const data = (await res.json()) as { inquiries: BuyerInquiryRecord[] };
  return Array.isArray(data.inquiries) ? data.inquiries : [];
}

export interface StagedEditPatchPayload {
  activeField?: OnboardingFieldKey | null;
  companyName?: StringAnswerField;
  country?: StringAnswerField;
  businessActivity?: StringAnswerField;
  mainProducts?: ProductsAnswerField;
  targetMarkets?: MarketsAnswerField;
  notes?: string;
}

export async function saveStagedEditRequest(
  profileId: string,
  payload: StagedEditPatchPayload
): Promise<{
  profile: CompanyOnboardingProfile;
  snapshot: CompanyProfilesStoreSnapshot;
}> {
  const res = await fetch(
    `/api/company-profiles/${encodeURIComponent(profileId)}/staged-edit`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || 'Unable to save staged edit.');
  }
  const data = (await res.json()) as {
    profile: CompanyOnboardingProfile;
    snapshot: CompanyProfilesStoreSnapshot;
  };
  writeCachedCompanyProfiles(data.snapshot);
  return data;
}

export async function approveStagedEditRequest(profileId: string): Promise<{
  profile: CompanyOnboardingProfile;
  snapshot: CompanyProfilesStoreSnapshot;
}> {
  const res = await fetch(
    `/api/company-profiles/${encodeURIComponent(profileId)}/staged-edit/approve`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' } }
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || 'Unable to approve staged edit.');
  }
  const data = (await res.json()) as {
    profile: CompanyOnboardingProfile;
    snapshot: CompanyProfilesStoreSnapshot;
  };
  writeCachedCompanyProfiles(data.snapshot);
  return data;
}

export async function cancelStagedEditRequest(profileId: string): Promise<{
  profile: CompanyOnboardingProfile;
  snapshot: CompanyProfilesStoreSnapshot;
}> {
  const res = await fetch(
    `/api/company-profiles/${encodeURIComponent(profileId)}/staged-edit`,
    { method: 'DELETE' }
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || 'Unable to cancel staged edit.');
  }
  const data = (await res.json()) as {
    profile: CompanyOnboardingProfile;
    snapshot: CompanyProfilesStoreSnapshot;
  };
  writeCachedCompanyProfiles(data.snapshot);
  return data;
}

export function areValuesSnapshotsDifferent(
  before: CompanyProfileValuesSnapshot,
  after: CompanyProfileValuesSnapshot,
  field: OnboardingFieldKey | 'notes'
): boolean {
  if (field === 'notes') {
    return (before.notes ?? '') !== (after.notes ?? '');
  }
  if (field === 'mainProducts') {
    return JSON.stringify(before.mainProducts) !== JSON.stringify(after.mainProducts);
  }
  if (field === 'targetMarkets') {
    return JSON.stringify(before.targetMarkets) !== JSON.stringify(after.targetMarkets);
  }
  return JSON.stringify(before[field]) !== JSON.stringify(after[field]);
}
