import { ArrowLeft, ArrowUpRight, Globe } from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import { cn } from '../../lib/utils';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import {
  computeEffectiveTariffRate,
  MarketIntelligenceState,
} from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Select } from '../ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import {
  AttractivenessTierTag,
  MarketModuleShell,
  MarketProvenanceTag,
  VerificationTag,
} from './MarketModuleShell';

type CountryProfileTabId =
  | 'overview'
  | 'economy'
  | 'agri_imports'
  | 'product_demand'
  | 'buyers'
  | 'competitors'
  | 'regulations'
  | 'tariffs'
  | 'ports_logistics'
  | 'market_prices'
  | 'opportunities'
  | 'research_history';

const PROFILE_TABS: Array<{ id: CountryProfileTabId; en: string; ar: string }> = [
  { id: 'overview', en: 'Overview', ar: 'نظرة عامة' },
  { id: 'economy', en: 'Economy & Trade', ar: 'الاقتصاد والتجارة' },
  { id: 'agri_imports', en: 'Agricultural Imports', ar: 'الواردات الزراعية' },
  { id: 'product_demand', en: 'Product Demand', ar: 'طلب المنتجات' },
  { id: 'buyers', en: 'Buyers', ar: 'المشترون' },
  { id: 'competitors', en: 'Competitors', ar: 'المنافسون' },
  { id: 'regulations', en: 'Regulations', ar: 'اللوائح' },
  { id: 'tariffs', en: 'Tariffs', ar: 'التعريفات' },
  { id: 'ports_logistics', en: 'Ports & Logistics', ar: 'الموانئ واللوجستيات' },
  { id: 'market_prices', en: 'Market Prices', ar: 'أسعار السوق' },
  { id: 'opportunities', en: 'Opportunities', ar: 'الفرص' },
  { id: 'research_history', en: 'Research History', ar: 'سجل الأبحاث' },
];

interface CountryProfilePageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  leadState: LeadIntelligenceState;
  selectedCountryId: string;
  onSelectCountryId: (countryId: string) => void;
  onNavigate: (moduleId: ModuleId) => void;
  onOpenBuyerProfile: (leadId: string) => void;
  onConvertOpportunityToLead: (oppId: string) => void;
}

export function CountryProfilePage({
  locale,
  state,
  leadState,
  selectedCountryId,
  onSelectCountryId,
  onNavigate,
  onOpenBuyerProfile,
  onConvertOpportunityToLead,
}: CountryProfilePageProps) {
  const t = getTranslations(locale);
  const [activeTab, setActiveTab] = useState<CountryProfileTabId>('overview');

  const country =
    state.countries.find((c) => c.id === selectedCountryId) ?? state.countries[0];
  const eco = state.economyProfiles.find((e) => e.countryId === country.id);
  const agri = state.agriProfiles.find((a) => a.countryId === country.id);
  const demandRows = state.productDemand.filter((d) => d.countryId === country.id);
  const importRows = state.importStats.filter((s) => s.countryId === country.id);
  const buyerLeads = leadState.leads.filter(
    (l) => l.country.toLowerCase() === country.name.toLowerCase()
  );
  const originComps = state.originComparisons.filter(
    (oc) => oc.targetMarketCountryId === country.id
  );
  const regs = state.regulations.filter((r) => r.countryId === country.id);
  const tariffs = state.tariffs.filter((tr) => tr.countryId === country.id);
  const ports = state.ports.filter((p) => p.countryId === country.id);
  const routes = state.tradeRoutes.filter((r) => r.destinationCountryId === country.id);
  const prices = state.prices.filter((p) => p.countryId === country.id);
  const opps = state.opportunities.filter((o) => o.countryId === country.id);
  const history = state.history.filter((h) => h.countryId === country.id);

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_country_profile"
      title={`${locale === 'ar' ? country.arabicName : country.name} · ${t.modules.mi_country_profile.title}`}
      subtitle={country.notes}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={country.id}
            onChange={(e) => onSelectCountryId(e.target.value)}
            aria-label="Select Country Profile"
          >
            {state.countries.map((c) => (
              <option key={c.id} value={c.id}>
                {locale === 'ar' ? c.arabicName : c.name} ({c.isoCode2})
              </option>
            ))}
          </Select>
          <Button variant="outline" size="sm" onClick={() => onNavigate('mi_countries')}>
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            <span>{t.modules.mi_countries.title}</span>
          </Button>
        </div>
      }
    >
      {/* 12-Tab Strip */}
      <div className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white px-2">
        <div className="flex min-w-max items-center gap-1">
          {PROFILE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors shrink-0',
                activeTab === tab.id
                  ? 'border-[#0F2942] font-semibold text-[#0F172A]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              )}
            >
              {locale === 'ar' ? tab.ar : tab.en}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader className="py-3">
              <CardTitle className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#0D9488]" />
                <span>{locale === 'ar' ? 'ملخص السوق' : 'Market Snapshot'}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">ISO / Region:</span>
                <span className="font-medium text-[#0F172A]">
                  {country.isoCode2} · {country.subRegion}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Currency:</span>
                <span className="font-medium text-[#0F172A]">{country.currencyCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Attractiveness:</span>
                <AttractivenessTierTag tier={country.attractivenessTier} locale={locale} />
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Last Updated:</span>
                <span className="tabular-nums text-[#0F172A]">{country.lastUpdated}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="py-3">
              <CardTitle>{locale === 'ar' ? 'مؤشرات التجارة والفرص' : 'Commercial Footprint'}</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 space-y-2 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Tracked Demand Rows:</span>
                <span className="font-semibold text-[#0F172A]">{demandRows.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Registered Buyers (Lead DB):</span>
                <span className="font-semibold text-[#0F172A]">{buyerLeads.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Active Opportunities:</span>
                <span className="font-semibold text-[#0F172A]">{opps.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Tracked Ports / Routes:</span>
                <span className="font-semibold text-[#0F172A]">
                  {ports.length} / {routes.length}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="py-3">
              <CardTitle>{locale === 'ar' ? 'جاهزية الامتثال' : 'Compliance & Tariff Summary'}</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Phytosanitary Authority:</span>
                <span className="font-medium text-[#0F172A] text-end">
                  {agri?.phytosanitaryAuthorityName ?? t.marketIntel.notReported}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Regulations Logged:</span>
                <span className="font-semibold tabular-nums text-[#0F172A]">{regs.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Tariff Lines Logged:</span>
                <span className="font-semibold tabular-nums text-[#0F172A]">{tariffs.length}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'economy' && (
        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'الملف الاقتصادي والتجاري' : 'Economy & Trade Profile'}</CardTitle>
            {eco && <CardDescription>{eco.referenceYear}</CardDescription>}
          </CardHeader>
          <CardContent className="p-4 pt-0 text-xs space-y-3">
            {eco ? (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded border border-[#E2E8F0] p-3">
                    <div className="text-[#64748B]">GDP (USD B)</div>
                    <div className="mt-1 font-semibold text-sm tabular-nums">
                      {eco.gdpUsdBillions ? `$${eco.gdpUsdBillions}B` : t.marketIntel.notReported}
                    </div>
                  </div>
                  <div className="rounded border border-[#E2E8F0] p-3">
                    <div className="text-[#64748B]">GDP / Capita</div>
                    <div className="mt-1 font-semibold text-sm tabular-nums">
                      {eco.gdpPerCapitaUsd ? `$${eco.gdpPerCapitaUsd.toLocaleString()}` : t.marketIntel.notReported}
                    </div>
                  </div>
                  <div className="rounded border border-[#E2E8F0] p-3">
                    <div className="text-[#64748B]">Population</div>
                    <div className="mt-1 font-semibold text-sm tabular-nums">
                      {eco.populationMillions ? `${eco.populationMillions}M` : t.marketIntel.notReported}
                    </div>
                  </div>
                  <div className="rounded border border-[#E2E8F0] p-3">
                    <div className="text-[#64748B]">Modern Retail Share</div>
                    <div className="mt-1 font-semibold text-sm tabular-nums">
                      {eco.retailModernizationPct ? `${eco.retailModernizationPct}%` : t.marketIntel.notReported}
                    </div>
                  </div>
                </div>
                <p className="text-[#334155]">{eco.fxStabilityNote}</p>
                <p className="text-[#334155]">{eco.purchasingPowerNote}</p>
                <MarketProvenanceTag provenance={eco.provenance} locale={locale} />
              </>
            ) : (
              <div className="text-[#64748B]">{t.marketIntel.notReported}</div>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 'agri_imports' && (
        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'الواردات الزراعية وسلسلة التبريد' : 'Agricultural Imports & Cold-Chain Profile'}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 space-y-3 text-xs">
            {agri && (
              <div className="space-y-2 border-b border-[#E2E8F0] pb-3">
                <div>
                  <span className="font-semibold text-[#0F172A]">Cold Chain Readiness:</span>{' '}
                  {agri.coldChainReadiness} · Import Dependence:{' '}
                  {agri.agriImportSharePct ?? t.marketIntel.notReported}%
                </div>
                <div className="text-[#334155]">{agri.freshProduceSelfSufficiencyNote}</div>
                <div className="text-[#475569]">
                  Domestic Window: {agri.mainDomesticProductionWindows}
                </div>
              </div>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product / HS</TableHead>
                  <TableHead>Origin</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Volume (MT)</TableHead>
                  <TableHead>Value (USD)</TableHead>
                  <TableHead>Source</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {importRows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">
                      {row.productName} ({row.hsCode})
                    </TableCell>
                    <TableCell>{row.partnerOriginCountryName}</TableCell>
                    <TableCell className="tabular-nums">
                      {row.year} {row.quarterOrMonth}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {row.volumeMt !== null ? row.volumeMt.toLocaleString() : t.marketIntel.notReported}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {row.valueUsd !== null
                        ? `$${row.valueUsd.toLocaleString()}`
                        : t.marketIntel.notReported}
                    </TableCell>
                    <TableCell>
                      <MarketProvenanceTag provenance={row.provenance} locale={locale} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {activeTab === 'product_demand' && (
        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'الطلب حسب المنتج ورمز HS' : 'Product Demand & Preferred Varieties'}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product / HS</TableHead>
                  <TableHead>Official Volume (MT)</TableHead>
                  <TableHead>Est. Demand (MT)</TableHead>
                  <TableHead>Varieties</TableHead>
                  <TableHead>Provenance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {demandRows.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">
                      {d.productName} · {d.hsCode}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {d.officialImportVolumeMt !== null
                        ? d.officialImportVolumeMt.toLocaleString()
                        : t.marketIntel.notReported}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {d.estimatedTotalDemandMt !== null
                        ? d.estimatedTotalDemandMt.toLocaleString()
                        : t.marketIntel.notReported}
                    </TableCell>
                    <TableCell className="text-xs">{d.preferredVarieties.join(', ')}</TableCell>
                    <TableCell>
                      <MarketProvenanceTag provenance={d.demandProvenance} locale={locale} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {activeTab === 'buyers' && (
        <Card>
          <CardHeader className="py-3.5 flex flex-row items-center justify-between">
            <CardTitle>
              {locale === 'ar'
                ? 'المشترون المسجلون في قاعدة بيانات العملاء المحتملين'
                : 'Synced Buyers & Importers in Lead Generation'}
            </CardTitle>
            <Button variant="outline" size="sm" onClick={() => onNavigate('lg_discover')}>
              <span>{t.modules.lg_discover.title}</span>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Products</TableHead>
                  <TableHead>Qualification</TableHead>
                  <TableHead className="text-end">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {buyerLeads.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-xs text-[#64748B] py-6">
                      No leads registered for {country.name} yet. Convert an opportunity to launch discovery.
                    </TableCell>
                  </TableRow>
                ) : (
                  buyerLeads.map((lead) => (
                    <TableRow key={lead.id}>
                      <TableCell className="font-medium">{lead.companyName}</TableCell>
                      <TableCell className="text-xs">
                        {t.leadIntel.buyerCategories[lead.buyerType]}
                      </TableCell>
                      <TableCell className="text-xs">{lead.productInterests.join(', ')}</TableCell>
                      <TableCell className="text-xs">
                        {t.leadIntel.qualificationStatuses[lead.qualificationStatus]}
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onOpenBuyerProfile(lead.id)}
                        >
                          <span>{locale === 'ar' ? 'فتح الملف' : 'Open Buyer'}</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {activeTab === 'competitors' && (
        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'منافسو التوريد في هذا السوق' : 'Competing Supply Origins'}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 space-y-3 text-xs">
            {originComps.length === 0 ? (
              <div className="text-[#64748B]">{t.marketIntel.notReported}</div>
            ) : (
              originComps.map((oc) => (
                <div key={oc.id} className="rounded border border-[#E2E8F0] p-3 space-y-1">
                  <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                    <span>
                      {oc.baseOriginCountryName} vs. {oc.competitorCountryName} · {oc.productName}
                    </span>
                    <span className={oc.isDirectOverlap ? 'text-[#B45309]' : 'text-[#065F46]'}>
                      {oc.isDirectOverlap ? 'Direct Seasonal Overlap' : 'Limited Shoulder Overlap'}
                    </span>
                  </div>
                  <div className="text-[#475569]">
                    Overlapping Months: {oc.overlappingMonths.join(', ')} · Transit:{' '}
                    {oc.transitDaysBaseOrigin ?? '?'}d vs {oc.transitDaysCompetitor ?? '?'}d
                  </div>
                  <div className="text-[#334155]">{oc.competitivenessNote}</div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 'regulations' && (
        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'لوائح الاستيراد والاشتراطات' : 'Import Regulations & Buyer Rules'}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 space-y-2.5 text-xs">
            {regs.map((r) => (
              <div key={r.id} className="rounded border border-[#E2E8F0] p-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#0F172A]">
                    {locale === 'ar' ? r.arabicTitle : r.title}
                  </span>
                  <VerificationTag state={r.verificationState} locale={locale} />
                </div>
                <p className="text-[#334155]">{r.summary}</p>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
                  <MarketProvenanceTag provenance={r.regulationKind} locale={locale} />
                  <span>Issuing Body: {r.issuingBody}</span>
                  <span>Review Due: {r.reviewDueDate}</span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {activeTab === 'tariffs' && (
        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'التعريفات والاتفاقيات المطبقة' : 'Tariff Lines & Verification Status'}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>HS Code</TableHead>
                  <TableHead>MFN %</TableHead>
                  <TableHead>Effective Rate</TableHead>
                  <TableHead>Verification Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tariffs.map((tr) => {
                  const eff = computeEffectiveTariffRate(
                    tr,
                    state.settings.requireFullVerificationForPreferentialTariffs
                  );
                  return (
                    <TableRow key={tr.id}>
                      <TableCell className="font-mono font-semibold">{tr.hsCode}</TableCell>
                      <TableCell className="tabular-nums">
                        {tr.mfnRatePct !== null ? `${tr.mfnRatePct}%` : t.marketIntel.notReported}
                      </TableCell>
                      <TableCell className="tabular-nums font-semibold">
                        {eff.effectiveRatePct !== null
                          ? `${eff.effectiveRatePct}%`
                          : t.marketIntel.notReported}
                      </TableCell>
                      <TableCell className="text-xs">
                        {eff.preferentialBlockedReason ?? eff.rateBasis}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {activeTab === 'ports_logistics' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="py-3">
              <CardTitle>Ports & Terminals</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 space-y-2 text-xs">
              {ports.map((p) => (
                <div key={p.id} className="rounded border border-[#E2E8F0] p-2.5">
                  <div className="font-semibold text-[#0F172A]">
                    {p.name} ({p.unLocode})
                  </div>
                  <div className="text-[#64748B]">
                    {t.marketIntel.portTypes[p.portType]} · Reefer Plugs:{' '}
                    {p.reeferPlugsCount ?? t.marketIntel.notReported}
                  </div>
                  <div className="text-[#334155] mt-1">{p.coldStorageCapacityNote}</div>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="py-3">
              <CardTitle>Corridor Trade Routes</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 space-y-2 text-xs">
              {routes.map((r) => (
                <div key={r.id} className="rounded border border-[#E2E8F0] p-2.5">
                  <div className="font-semibold text-[#0F172A]">
                    {r.originPortName} → {r.destinationPortName}
                  </div>
                  <div className="text-[#475569] tabular-nums">
                    {r.transitDaysMin}–{r.transitDaysMax} days · {r.indicativeFreightUsdPerContainerOrKg}
                  </div>
                  <MarketProvenanceTag provenance={r.freightProvenance} locale={locale} />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'market_prices' && (
        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'الأسعار المسجلة في السوق (مقارنة موحدة)' : 'Market Price Observations (Normalized USD/kg)'}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product / Variety</TableHead>
                  <TableHead>Price Tier</TableHead>
                  <TableHead>Native Price</TableHead>
                  <TableHead>Normalized USD/kg</TableHead>
                  <TableHead>Provenance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {prices.map((pr) => (
                  <TableRow key={pr.id}>
                    <TableCell className="font-medium">
                      {pr.productName} · {pr.variety}
                    </TableCell>
                    <TableCell className="text-xs">
                      {t.marketIntel.priceTypes[pr.priceType]}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {pr.nativeAmount} {pr.nativeCurrency} / {pr.nativeUnitLabel}
                    </TableCell>
                    <TableCell className="tabular-nums font-semibold text-[#0F2942]">
                      ${pr.normalizedUsdPerKg.toFixed(2)} / kg
                    </TableCell>
                    <TableCell>
                      <MarketProvenanceTag provenance={pr.provenance} locale={locale} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {activeTab === 'opportunities' && (
        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'الفرص التصديرية في هذا السوق' : 'Assessed Market Opportunities'}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 space-y-2.5 text-xs">
            {opps.map((opp) => (
              <div
                key={opp.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E2E8F0] p-3"
              >
                <div>
                  <div className="font-semibold text-[#0F172A]">
                    {locale === 'ar' ? opp.arabicTitle : opp.title}
                  </div>
                  <div className="text-[#64748B]">
                    {opp.seasonalPeakMonths} · Completeness {opp.dataCompletenessPct}% · {opp.analystNotes}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <AttractivenessTierTag tier={opp.attractivenessTier} locale={locale} />
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => onConvertOpportunityToLead(opp.id)}
                  >
                    <span>{t.marketIntel.convertToLeadDiscovery}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {activeTab === 'research_history' && (
        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'سجل الأبحاث والتحديثات' : 'Country Research Audit History'}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 divide-y divide-[#F1F5F9] text-xs">
            {history.length === 0 ? (
              <div className="py-4 text-[#64748B]">No events logged for this market yet.</div>
            ) : (
              history.map((h) => (
                <div key={h.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-[#0F172A]">{h.summary}</div>
                    <div className="text-[11px] text-[#64748B]">
                      {h.actor} · {h.eventType}
                    </div>
                  </div>
                  <span className="text-[11px] text-[#64748B] tabular-nums">
                    {h.timestampIso.slice(0, 10)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </MarketModuleShell>
  );
}
