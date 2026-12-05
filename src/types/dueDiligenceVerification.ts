export type FieldVerificationStatus =
  | 'verified'
  | 'found_unverified'
  | 'searched_not_found'
  | 'not_searched'
  | 'failed'
  | 'conflicting';

export interface DueDiligenceField<T = unknown> {
  status: FieldVerificationStatus;
  value: T | null;
  source_url: string;
  checked_at: string;
  notes?: string;
}

export type SanctionsListId =
  | 'ofac_sdn'
  | 'ofac_nonsdn'
  | 'us_csl'
  | 'un'
  | 'eu'
  | 'uk_ofsi'
  | 'us_uflpa';

export interface SanctionsListMetadata {
  listId: SanctionsListId;
  name: string;
  sourceUrl: string;
  status: 'loaded' | 'failed' | 'missing';
  recordCount: number;
  listVersion: string;
  listDate: string;
  downloadedAt: string | null;
  error?: string;
}

export interface SanctionsMatchRecord {
  sourceId: SanctionsListId;
  sourceName: string;
  entityName: string;
  matchedQuery: string;
  entityType: string;
  program: string;
  matchType: 'exact' | 'normalized' | 'token_similarity';
  similarityScore: number;
  listVersion: string;
  listDate: string;
  sourceUrl: string;
}

export interface MxRecordInfo {
  exchange: string;
  priority: number;
}

export interface RiskNewsArticle {
  title: string;
  url: string;
  seenDate: string;
  domain: string;
  category: 'fraud' | 'lawsuits' | 'bankruptcy' | 'sanctions';
}

export interface DueDiligenceAuditEntry {
  check:
    | 'sanctions'
    | 'domain'
    | 'email'
    | 'web'
    | 'registries'
    | 'risk_news';
  sourceName: string;
  url: string;
  method: 'GET' | 'POST' | 'WHOIS_TCP' | 'DNS_MX' | 'DNS_LOOKUP' | 'LOCAL_STORE';
  timestamp: string;
  cacheHit: boolean;
  attemptCount: number;
  outcome: 'ok' | 'not_found' | 'failed' | 'timeout' | 'blocked';
  durationMs: number;
  error?: string;
}

export interface DueDiligenceRequest {
  domain?: string;
  company?: string;
  email?: string;
  claimedProducts?: string[];
  vatNumber?: string;
  bypassCache?: boolean;
}

export type VerdictDecision =
  | 'low_risk'
  | 'medium_risk'
  | 'high_risk'
  | 'reject'
  | 'incomplete';

export interface VerdictPenalty {
  code:
    | 'personal_email'
    | 'young_domain'
    | 'no_mx'
    | 'email_domain_mismatch'
    | 'no_registry_match'
    | 'sanctions_match';
  label: string;
  points: number;
}

export interface DueDiligenceVerdict {
  decision: VerdictDecision;
  riskLevel: 'low' | 'medium' | 'high' | 'critical' | 'incomplete';
  score: number | null;
  baseScore: 100;
  penalties: VerdictPenalty[];
  incompleteReasons: string[];
  summary: string;
}

export interface DueDiligenceReport {
  runId: string;
  checkedAt: string;
  durationMs: number;
  budgetMs: {
    totalBudgetMs: number;
    perCheckBudgetMs: number;
  };
  input: {
    domain: string | null;
    resolvedDomain: string | null;
    company: string | null;
    email: string | null;
    claimedProducts: string[];
    vatNumber: string | null;
  };
  checks: {
    sanctions: {
      matched: DueDiligenceField<boolean>;
      matches: DueDiligenceField<SanctionsMatchRecord[]>;
      listsConsulted: SanctionsListMetadata[];
    };
    domain: {
      creationDate: DueDiligenceField<string>;
      registrar: DueDiligenceField<string>;
      expiryDate: DueDiligenceField<string>;
      ageInMonths: DueDiligenceField<number>;
      protocolUsed: DueDiligenceField<'whois' | 'rdap' | 'none'>;
    };
    email: {
      mxRecords: DueDiligenceField<MxRecordInfo[]>;
      isFreeOrDisposable: DueDiligenceField<boolean>;
      classification: DueDiligenceField<'corporate' | 'personal'>;
      emailDomainVsSiteDomain: DueDiligenceField<'matches' | 'differs' | 'not_applicable'>;
    };
    web: {
      resolves: DueDiligenceField<boolean>;
      validHttps: DueDiligenceField<boolean>;
      mentionsClaimedProducts: DueDiligenceField<{
        matchedProducts: string[];
        unmatchedProducts: string[];
        snippet: string | null;
      }>;
      hasContactPage: DueDiligenceField<{
        found: boolean;
        contactUrls: string[];
      }>;
      techStack: DueDiligenceField<string[]>;
    };
    registries: {
      registrationNumber: DueDiligenceField<string>;
      jurisdiction: DueDiligenceField<string>;
      companyStatus: DueDiligenceField<string>;
      gleif: DueDiligenceField<{
        lei: string;
        legalName: string;
        jurisdiction: string;
        status: string;
      }>;
      euVies: DueDiligenceField<{
        vatNumber: string;
        valid: boolean;
        name: string | null;
        address: string | null;
      }>;
      openCorporates: DueDiligenceField<{
        companyNumber: string;
        jurisdictionCode: string;
        name: string;
        status: string;
        opencorporatesUrl: string;
      }>;
    };
    riskNews: {
      mentions: DueDiligenceField<RiskNewsArticle[]>;
      summaryCounts: DueDiligenceField<{
        fraud: number;
        lawsuits: number;
        bankruptcy: number;
        sanctions: number;
        total: number;
      }>;
    };
  };
  verdict: DueDiligenceVerdict;
  auditLog: DueDiligenceAuditEntry[];
}
