import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import {
  calculateOpportunityAssessment,
  MarketIntelligenceState,
} from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { OpportunityScore } from '../../types/marketIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { AttractivenessTierTag, MarketModuleShell } from './MarketModuleShell';

const DIMENSION_LABELS: Array<{
  key: keyof OpportunityScore['dimensions'];
  en: string;
  ar: string;
}> = [
  { key: 'importDemandVolume', en: '1. Import Demand Volume', ar: '١. حجم طلب الاستيراد' },
  { key: 'importGrowthRate', en: '2. Import Growth Rate', ar: '٢. معدل نمو الاستيراد' },
  { key: 'importPricesVsCosts', en: '3. Import Price vs. Landed Cost', ar: '٣. سعر الاستيراد مقابل التكلفة' },
  { key: 'originExportWindow', en: '4. Origin Export Window Fit', ar: '٤. ملاءمة موسم التصدير' },
  { key: 'competitorPresenceIntensity', en: '5. Competitor Intensity (Inverse)', ar: '٥. حدة المنافسة' },
  { key: 'tariffPreferences', en: '6. Tariff Preferences', ar: '٦. الأفضليات الجمركية' },
  { key: 'logisticsFeasibility', en: '7. Cold-Chain Logistics Feasibility', ar: '٧. جدوى اللوجستيات والتبريد' },
  { key: 'phytosanitaryComplianceDifficulty', en: '8. Compliance Manageability', ar: '٨. سهولة الامتثال النباتي' },
  { key: 'buyerAvailability', en: '9. Importer & Buyer Availability', ar: '٩. توافر المشترين المستهدفين' },
  { key: 'marketStabilityCurrencyRisk', en: '10. Market & FX Stability', ar: '١٠. استقرار السوق والعملة' },
  { key: 'strategicCompanyFit', en: '11. Company Strategic Fit', ar: '١١. الملاءمة الاستراتيجية للشركة' },
];

interface MarketOpportunitiesPageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onUpdateOpportunityDimensions: (
    oppId: string,
    dimensions: OpportunityScore['dimensions'],
    analystNotes: string,
    saved: boolean
  ) => void;
  onConvertOpportunityToLead: (oppId: string) => void;
}

export function MarketOpportunitiesPage({
  locale,
  state,
  onNavigate,
  onUpdateOpportunityDimensions,
  onConvertOpportunityToLead,
}: MarketOpportunitiesPageProps) {
  const t = getTranslations(locale);
  const [selectedOppId, setSelectedOppId] = useState<string>(
    state.opportunities[0]?.id ?? ''
  );
  const [tierFilter, setTierFilter] = useState<string>('all');

  const filteredOpps = state.opportunities.filter(
    (o) => tierFilter === 'all' || o.attractivenessTier === tierFilter
  );

  const selectedOpp =
    state.opportunities.find((o) => o.id === selectedOppId) ?? state.opportunities[0];
  const selectedScore = state.opportunityScores.find(
    (s) => s.opportunityId === selectedOpp?.id
  );
  const selectedCountry = state.countries.find((c) => c.id === selectedOpp?.countryId);

  const [draftDims, setDraftDims] = useState<OpportunityScore['dimensions']>(
    selectedScore?.dimensions ?? {
      importDemandVolume: 80,
      importGrowthRate: 75,
      importPricesVsCosts: 80,
      originExportWindow: 85,
      competitorPresenceIntensity: 70,
      tariffPreferences: 80,
      logisticsFeasibility: 80,
      phytosanitaryComplianceDifficulty: 75,
      buyerAvailability: 80,
      marketStabilityCurrencyRisk: 80,
      strategicCompanyFit: 80,
    }
  );
  const [draftNotes, setDraftNotes] = useState<string>(selectedOpp?.analystNotes ?? '');

  const handleSelectOpp = (oppId: string) => {
    setSelectedOppId(oppId);
    const nextOpp = state.opportunities.find((o) => o.id === oppId);
    const nextScore = state.opportunityScores.find((s) => s.opportunityId === oppId);
    if (nextScore) setDraftDims({ ...nextScore.dimensions });
    if (nextOpp) setDraftNotes(nextOpp.analystNotes);
  };

  const liveEval = calculateOpportunityAssessment(
    draftDims,
    state.settings.minimumCompletenessForTierAPct
  );

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_opportunities"
      title={t.modules.mi_opportunities.title}
      subtitle={t.modules.mi_opportunities.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left List of Opportunities */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              className="w-full"
            >
              <option value="all">{locale === 'ar' ? 'جميع المستويات' : 'All Opportunity Tiers'}</option>
              <option value="tier_a">Tier A · High Attractiveness</option>
              <option value="tier_b">Tier B · Selective</option>
              <option value="blocked_incomplete">Held · Insufficient Data</option>
            </Select>
          </div>

          <div className="space-y-2">
            {filteredOpps.map((opp) => {
              const c = state.countries.find((ct) => ct.id === opp.countryId);
              const sc = state.opportunityScores.find((s) => s.opportunityId === opp.id);
              const active = opp.id === selectedOpp?.id;
              return (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => handleSelectOpp(opp.id)}
                  className={
                    active
                      ? 'w-full rounded-md border border-[#0F2942] bg-[#F0FDFA] p-3.5 text-start space-y-1.5'
                      : 'w-full rounded-md border border-[#E2E8F0] bg-white p-3.5 text-start hover:border-[#CBD5E1] space-y-1.5'
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-semibold text-[#0F172A]">
                      {locale === 'ar' ? opp.arabicTitle : opp.title}
                    </div>
                    <AttractivenessTierTag tier={opp.attractivenessTier} locale={locale} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                    <span>
                      {locale === 'ar' ? c?.arabicName : c?.name} · {opp.productName} ·{' '}
                      {opp.seasonalPeakMonths}
                    </span>
                    <span className="font-semibold text-[#0F2942] tabular-nums">
                      Score {sc?.adjustedAttractivenessScore ?? 0}/100 ({opp.dataCompletenessPct}% data)
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 11-Dimension Scoring Inspector & Lead Discovery Handoff */}
        {selectedOpp && (
          <Card className="lg:col-span-7">
            <CardHeader className="py-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-[#0D9488]" />
                    <span>
                      {locale === 'ar' ? selectedOpp.arabicTitle : selectedOpp.title}
                    </span>
                  </CardTitle>
                  <CardDescription>
                    {selectedCountry?.name} · {selectedOpp.targetBuyerSegment} · Analyst:{' '}
                    {selectedOpp.assignedAnalyst}
                  </CardDescription>
                </div>
                <AttractivenessTierTag tier={liveEval.tier} locale={locale} />
              </div>
            </CardHeader>

            <CardContent className="p-4 pt-0 space-y-4">
              {/* Completeness Guard & Buyer Risk Separation Notice */}
              <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#0F172A] tabular-nums">
                    Adjusted Attractiveness Score: {liveEval.adjustedAttractivenessScore} / 100
                    (Raw Mean: {liveEval.rawWeightedScore} · Data Completeness: {liveEval.completenessPct}%)
                  </span>
                  {liveEval.guardTriggered && (
                    <span className="inline-flex items-center gap-1 font-medium text-[#B45309]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Completeness Guard Active (&lt;{state.settings.minimumCompletenessForTierAPct}%)</span>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-[#0369A1]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {locale === 'ar'
                      ? 'تقييم جاذبية السوق منفصل تماماً عن مخاطر ائتمان المشتري الفردي التي تُقاس في وحدة الفحص النافي للجهالة.'
                      : 'Market attractiveness score is strictly separated from individual buyer credit risk (evaluated separately in Buyer Due Diligence).'}
                  </span>
                </div>
              </div>

              {/* 11 Dimensions Grid */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DIMENSION_LABELS.map((dim) => {
                  const val = draftDims[dim.key];
                  return (
                    <div
                      key={dim.key}
                      className="flex items-center justify-between gap-2 rounded border border-[#E2E8F0] px-2.5 py-2 text-xs"
                    >
                      <span className="text-[#334155]">
                        {locale === 'ar' ? dim.ar : dim.en}
                      </span>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={val === null ? '' : val}
                        placeholder="Missing"
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          setDraftDims((prev) => ({
                            ...prev,
                            [dim.key]: raw === '' ? null : Math.max(0, Math.min(100, Number(raw))),
                          }));
                        }}
                        className="h-7 w-20 text-end tabular-nums"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#334155]">
                  {locale === 'ar' ? 'ملاحظات المحلل' : 'Analyst Notes & Assumptions'}
                </label>
                <Input
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      onUpdateOpportunityDimensions(
                        selectedOpp.id,
                        draftDims,
                        draftNotes,
                        !selectedOpp.saved
                      )
                    }
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    <span>{selectedOpp.saved ? 'Saved Opportunity' : 'Save Opportunity'}</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      onUpdateOpportunityDimensions(
                        selectedOpp.id,
                        draftDims,
                        draftNotes,
                        selectedOpp.saved
                      )
                    }
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#0D9488]" />
                    <span>{locale === 'ar' ? 'تحديث التقييم' : 'Recalculate & Save'}</span>
                  </Button>
                </div>

                <Button
                  variant="default"
                  size="sm"
                  onClick={() => onConvertOpportunityToLead(selectedOpp.id)}
                >
                  <span>{t.marketIntel.convertToLeadDiscovery}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </div>

              {selectedOpp.convertedLeadTaskId && (
                <div className="text-[11px] font-medium text-[#065F46]">
                  Converted to Lead Discovery Task ({selectedOpp.convertedLeadTaskId}).
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </MarketModuleShell>
  );
}
