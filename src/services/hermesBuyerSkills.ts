import { BuyerCompany, DueDiligenceCase, Lead, ProductCatalogEntry } from '../types/leadIntelligence';

export type BuyerIntelligenceSkillId =
  | 'company-verification'
  | 'buyer-business-profiling'
  | 'import-trade-analysis'
  | 'financial-due-diligence'
  | 'sanctions-screening'
  | 'adverse-media-screening'
  | 'contact-verification'
  | 'buyer-product-fit'
  | 'buyer-risk-assessment'
  | 'buyer-qualification'
  | 'due-diligence-reporting';

export interface BuyerIntelligenceSkillDefinition {
  id: BuyerIntelligenceSkillId;
  title: string;
  titleAr: string;
  erpBoundary: string;
  requiredExternalSource: string;
  isLiveConnected: boolean;
  description: string;
}

export const HERMES_BUYER_INTELLIGENCE_SKILLS: BuyerIntelligenceSkillDefinition[] = [
  {
    id: 'company-verification',
    title: 'company-verification',
    titleAr: 'التحقق من السجل القانوني للشركة',
    erpBoundary: 'POST /api/v1/due-diligence/cases/:id/checks',
    requiredExternalSource: 'Official Corporate Registry API (Not Connected)',
    isLiveConnected: false,
    description: 'Cross-checks legal entity name, registration number, tax ID, incorporation year, and physical vs. registered addresses.',
  },
  {
    id: 'buyer-business-profiling',
    title: 'buyer-business-profiling',
    titleAr: 'تحليل النشاط التجاري وسلسلة التبريد',
    erpBoundary: 'POST /api/v1/buyers/:id/business-activity-draft',
    requiredExternalSource: 'Corporate Website & Industry Directories (Demo Data Only)',
    isLiveConnected: false,
    description: 'Classifies buyer model (importer, wholesaler, retailer, processor), produce categories, and cold-chain warehousing.',
  },
  {
    id: 'import-trade-analysis',
    title: 'import-trade-analysis',
    titleAr: 'تحليل سجل الاستيراد والتدفقات الجمركية',
    erpBoundary: 'POST /api/v1/buyers/:id/trade-records-draft',
    requiredExternalSource: 'Customs Bill-of-Lading Database (Not Connected)',
    isLiveConnected: false,
    description: 'Evaluates HS code import volumes, seasonality, port entries, and tags estimates distinctly from verified customs facts.',
  },
  {
    id: 'financial-due-diligence',
    title: 'financial-due-diligence',
    titleAr: 'الفحص المالي والائتماني',
    erpBoundary: 'POST /api/v1/due-diligence/cases/:id/evidence',
    requiredExternalSource: 'Credit Bureau / Financial Filings API (Not Connected)',
    isLiveConnected: false,
    description: 'Assesses credit reports, financial filings, and payment terms while keeping missing reports as Unknown rather than negative.',
  },
  {
    id: 'sanctions-screening',
    title: 'sanctions-screening',
    titleAr: 'فحص العقوبات والأطراف المقيدة',
    erpBoundary: 'POST /api/v1/due-diligence/cases/:id/risk-alerts',
    requiredExternalSource: 'EU/OFAC/UN Watchlist Screening API (Not Connected)',
    isLiveConnected: false,
    description: 'Flags potential entity/UBO matches for mandatory authorized human compliance review; distinguishes potential vs. confirmed matches.',
  },
  {
    id: 'adverse-media-screening',
    title: 'adverse-media-screening',
    titleAr: 'فحص الإعلام والسمعة والدعاوى',
    erpBoundary: 'POST /api/v1/due-diligence/cases/:id/findings',
    requiredExternalSource: 'Global News & Court Registry Search (Not Connected)',
    isLiveConnected: false,
    description: 'Surfaces public legal disputes, regulatory recalls, or reputational notices and separates unverified allegations from confirmed rulings.',
  },
  {
    id: 'contact-verification',
    title: 'contact-verification',
    titleAr: 'التحقق من جهات الاتصال وصلاحية القرار',
    erpBoundary: 'POST /api/v1/buyers/:id/contacts-verification',
    requiredExternalSource: 'SMTP / Domain MX & Email Verifier (Not Connected)',
    isLiveConnected: false,
    description: 'Checks email corporate-domain consistency, role authority, and records exact verification method without fabricating reachability.',
  },
  {
    id: 'buyer-product-fit',
    title: 'buyer-product-fit',
    titleAr: 'تقييم ملاءمة المنتج والموسم',
    erpBoundary: 'POST /api/v1/leads/:id/product-fit-draft',
    requiredExternalSource: 'Internal Configurable Produce Catalog (Connected in Demo)',
    isLiveConnected: true,
    description: 'Matches exporter varieties, calibers, MRL certifications, and shipping windows against buyer demand.',
  },
  {
    id: 'buyer-risk-assessment',
    title: 'buyer-risk-assessment',
    titleAr: 'تقييم المخاطر غير المتوسط',
    erpBoundary: 'PUT /api/v1/due-diligence/cases/:id/risk-assessment',
    requiredExternalSource: 'Deterministic ERP Risk Engine + Human Sign-off',
    isLiveConnected: true,
    description: 'Evaluates 9 risk categories without averaging down High/Critical risks or equating missing info with negative evidence.',
  },
  {
    id: 'buyer-qualification',
    title: 'buyer-qualification',
    titleAr: 'توصية التأهيل وأولوية المتابعة',
    erpBoundary: 'POST /api/v1/leads/:id/qualification-proposal',
    requiredExternalSource: 'ERP Commercial Rules + Compliance Escalation Gate',
    isLiveConnected: true,
    description: 'Computes Priority A/B/C/Restricted recommendations while blocking auto-qualification whenever risk escalation is active.',
  },
  {
    id: 'due-diligence-reporting',
    title: 'due-diligence-reporting',
    titleAr: 'إعداد تقرير الفحص النافي للجهالة',
    erpBoundary: 'POST /api/v1/due-diligence/cases/:id/report-versions',
    requiredExternalSource: 'ERP Structured 14-Section Report Assembler',
    isLiveConnected: true,
    description: 'Compiles executive dossiers separating Verified Facts, Third-Party Estimates, Unverified Claims, and AI Analysis.',
  },
];

export interface SkillExecutionOutput {
  skillId: BuyerIntelligenceSkillId;
  executedAt: string;
  isSimulatedDemo: true;
  externalSourceWarning: string;
  summary: string;
  bulletFindings: string[];
  suggestedCheckCategory?: string;
}

export function runSimulatedHermesBuyerSkill(
  skillId: BuyerIntelligenceSkillId,
  lead: Lead,
  company: BuyerCompany,
  ddCase: DueDiligenceCase | undefined,
  catalog: ProductCatalogEntry[]
): SkillExecutionOutput {
  const skill =
    HERMES_BUYER_INTELLIGENCE_SKILLS.find((s) => s.id === skillId) ??
    HERMES_BUYER_INTELLIGENCE_SKILLS[0];
  const timestamp = new Date().toISOString();

  const matchingCatalog = catalog.filter((item) =>
    lead.productInterests.some(
      (interest) =>
        interest.toLowerCase() === item.name.toLowerCase() ||
        item.name.toLowerCase().includes(interest.toLowerCase())
    )
  );

  switch (skillId) {
    case 'company-verification':
      return {
        skillId,
        executedAt: timestamp,
        isSimulatedDemo: true,
        externalSourceWarning:
          'Simulated draft only — live government company registry API is not connected.',
        summary: `Identity check draft for ${company.legalName} (${company.registrationCountry}).`,
        bulletFindings: [
          `Registration Number on file: ${company.registrationNumber ?? 'MISSING — requires registry lookup'}`,
          `Tax ID on file: ${company.taxIdNumber ?? 'MISSING — request official VAT/Tax certificate'}`,
          `Addresses logged: ${company.addresses.length} (${company.addresses.filter((a) => a.verified).length} marked verified in demo dataset).`,
        ],
      };

    case 'buyer-product-fit':
      return {
        skillId,
        executedAt: timestamp,
        isSimulatedDemo: true,
        externalSourceWarning:
          'Evaluated against configurable internal produce catalog in demo state.',
        summary: `Matched ${matchingCatalog.length} catalog commodity lines against ${lead.companyName}.`,
        bulletFindings: [
          `Matched Commodities: ${matchingCatalog.map((c) => `${c.name} (HS ${c.hsPrefix})`).join(', ') || 'None matched — add custom commodity in Research Settings'}`,
          `Buyer Required Certifications: ${company.certificationsRequired.join(', ') || 'None specified'}`,
          `Corridor Fit: ${company.registrationCountry} · Import Activity: ${company.importActivityLevel}.`,
        ],
      };

    case 'sanctions-screening': {
      const hasSanctionsFlag =
        ddCase?.riskAssessment.sanctionsEscalationRequired ||
        ddCase?.riskAssessment.categoryRisks.sanctions_risk.level === 'critical' ||
        ddCase?.riskAssessment.categoryRisks.sanctions_risk.level === 'high';
      return {
        skillId,
        executedAt: timestamp,
        isSimulatedDemo: true,
        externalSourceWarning:
          'Simulated screening notice — live EU/OFAC/UN watchlist API is not connected.',
        summary: hasSanctionsFlag
          ? `ESCALATION ACTIVE: ${company.legalName} has unresolved sanctions/UBO indicators requiring authorized Compliance Officer review.`
          : `No sanctions flags recorded in demonstration dossier for ${company.legalName} — external live re-screening still required prior to contract.`,
        bulletFindings: [
          `Sanctions Risk Level: ${ddCase?.riskAssessment.categoryRisks.sanctions_risk.level ?? 'unknown'}`,
          'Potential match distinction enforced: screening flags do not auto-convict or auto-approve.',
        ],
      };
    }

    case 'buyer-risk-assessment':
      return {
        skillId,
        executedAt: timestamp,
        isSimulatedDemo: true,
        externalSourceWarning:
          'Non-averaging risk rules applied over current demonstration evidence.',
        summary: `Overall risk for ${company.legalName}: ${(ddCase?.riskAssessment.overallRiskLevel ?? lead.riskLevel).toUpperCase()}.`,
        bulletFindings: [
          `Requires Authorized Human Review: ${ddCase?.riskAssessment.requiresAuthorizedHumanReview ? 'YES' : 'No'}`,
          `Sanctions Escalation: ${ddCase?.riskAssessment.sanctionsEscalationRequired ? 'YES' : 'No'}`,
          `Assessment Rule: Critical/High domain risks are preserved strictly without mathematical averaging.`,
        ],
      };

    default:
      return {
        skillId,
        executedAt: timestamp,
        isSimulatedDemo: true,
        externalSourceWarning: `API Boundary (${skill.erpBoundary}): ${skill.requiredExternalSource}.`,
        summary: `Executed ${skill.id} skill simulation for ${company.legalName} via read-only ERP API contract.`,
        bulletFindings: [
          `Buyer Category: ${company.buyerType}`,
          `Estimated Purchasing Potential: ${company.estimatedPurchasingPotentialUsd ? `$${company.estimatedPurchasingPotentialUsd.toLocaleString()} (Demo Estimate)` : 'Unknown'}`,
          `Evidence records attached to case: ${ddCase?.evidence.length ?? 0}`,
        ],
      };
  }
}
