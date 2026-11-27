import { CheckCircle2, FileText, PlusCircle, Printer } from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import {
  generateMarketReportVersion,
  MarketIntelligenceState,
} from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { MarketReport } from '../../types/marketIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { MarketModuleShell, MarketProvenanceTag } from './MarketModuleShell';

interface MarketReportsPageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onSaveNewReport: (report: MarketReport) => void;
  onApproveReport: (reportId: string, approverName: string) => void;
}

export function MarketReportsPage({
  locale,
  state,
  onNavigate,
  onSaveNewReport,
  onApproveReport,
}: MarketReportsPageProps) {
  const t = getTranslations(locale);
  const [selectedReportId, setSelectedReportId] = useState<string>(
    state.reports[0]?.id ?? ''
  );
  const [genCountryId, setGenCountryId] = useState<string>('cty-nl');
  const [genProductId, setGenProductId] = useState<string>('prod-orange');
  const [genTemplate, setGenTemplate] =
    useState<MarketReport['templateType']>('country_entry_dossier');
  const [researcherNotes, setResearcherNotes] = useState<string>(
    'Seasonal opportunity aligned for Q1-Q2 export desk outreach.'
  );

  const activeReport =
    state.reports.find((r) => r.id === selectedReportId) ?? state.reports[0];

  const handleGenerate = () => {
    const newRep = generateMarketReportVersion(state, {
      countryId: genCountryId,
      productId: genProductId,
      templateType: genTemplate,
      preparedBy: 'Salma Hegazy',
      researcherNotes,
    });
    onSaveNewReport(newRep);
    setSelectedReportId(newRep.id);
  };

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_reports"
      title={t.modules.mi_reports.title}
      subtitle={t.modules.mi_reports.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
      actions={
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'طباعة / PDF' : 'Print / Export PDF'}</span>
        </Button>
      }
    >
      {/* Generator Controls */}
      <Card className="no-print">
        <CardHeader className="py-3.5">
          <CardTitle className="flex items-center gap-2">
            <PlusCircle className="h-4 w-4 text-[#0D9488]" />
            <span>
              {locale === 'ar'
                ? 'توليد تقرير أبحاث سوق من ١٦ قسماً'
                : 'Generate 16-Section Market Research Dossier'}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <Select value={genCountryId} onChange={(e) => setGenCountryId(e.target.value)}>
            {state.countries
              .filter((c) => c.role === 'target_market')
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {locale === 'ar' ? c.arabicName : c.name}
                </option>
              ))}
          </Select>
          <Select value={genProductId} onChange={(e) => setGenProductId(e.target.value)}>
            <option value="multi">All Monitored Products</option>
            <option value="prod-orange">Fresh Oranges</option>
            <option value="prod-strawberry">Fresh Strawberries</option>
            <option value="prod-grape">Fresh Table Grapes</option>
            <option value="prod-potato">Fresh Potatoes</option>
          </Select>
          <Select
            value={genTemplate}
            onChange={(e) =>
              setGenTemplate(e.target.value as MarketReport['templateType'])
            }
          >
            <option value="country_entry_dossier">Country Entry Dossier (16 Sections)</option>
            <option value="product_corridor_brief">Product Corridor Brief (16 Sections)</option>
            <option value="quarterly_season_review">Quarterly Season Review (16 Sections)</option>
          </Select>
          <Input
            value={researcherNotes}
            onChange={(e) => setResearcherNotes(e.target.value)}
            placeholder="Researcher notes"
          />
          <Button variant="default" size="sm" onClick={handleGenerate}>
            <FileText className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'إنشاء إصدار جديد' : 'Generate Version'}</span>
          </Button>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Version History Selector */}
        <div className="no-print lg:col-span-4 space-y-2">
          {state.reports.map((rep) => {
            const c = state.countries.find((ct) => ct.id === rep.countryId);
            const active = rep.id === activeReport?.id;
            return (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelectedReportId(rep.id)}
                className={
                  active
                    ? 'w-full rounded-md border border-[#0F2942] bg-[#F0FDFA] p-3 text-start space-y-1'
                    : 'w-full rounded-md border border-[#E2E8F0] bg-white p-3 text-start hover:border-[#CBD5E1] space-y-1'
                }
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                  <span>{rep.reportCode}</span>
                  <span className="text-[11px] uppercase text-[#0D9488]">
                    {rep.approvalStatus}
                  </span>
                </div>
                <div className="text-xs text-[#334155] line-clamp-2">{rep.title}</div>
                <div className="text-[11px] text-[#64748B]">
                  {c?.name} · v{rep.version} · {rep.sections.length} sections · {rep.updatedAt}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right 16-Section Print-Ready Preview */}
        {activeReport && (
          <Card className="lg:col-span-8">
            <CardHeader className="py-4 border-b border-[#E2E8F0]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono text-[#0D9488]">
                    {activeReport.reportCode} · v{activeReport.version} · {activeReport.sections.length} Sections
                  </div>
                  <CardTitle className="mt-1">{activeReport.title}</CardTitle>
                  <CardDescription>
                    Prepared by {activeReport.preparedBy} · Status: {activeReport.approvalStatus}
                    {activeReport.approvedBy ? ` · Approved by ${activeReport.approvedBy}` : ''}
                  </CardDescription>
                </div>
                {activeReport.approvalStatus !== 'approved' && (
                  <Button
                    variant="default"
                    size="sm"
                    className="no-print"
                    onClick={() => onApproveReport(activeReport.id, 'Hossam El-Gamal')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{locale === 'ar' ? 'اعتماد التقرير' : 'Approve Report'}</span>
                  </Button>
                )}
              </div>
              {activeReport.researcherNotes && (
                <div className="mt-2 rounded bg-[#F8FAFC] px-3 py-2 text-xs text-[#334155]">
                  <span className="font-semibold">Researcher Notes: </span>
                  {activeReport.researcherNotes}
                </div>
              )}
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {activeReport.sections.map((sec) => (
                <div key={sec.sectionNumber} className="border-b border-[#F1F5F9] pb-2.5 last:border-b-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-[#0F172A]">
                      {locale === 'ar' ? sec.arabicTitle : sec.title}
                    </h3>
                    <MarketProvenanceTag provenance={sec.provenanceTag} locale={locale} />
                  </div>
                  <p className="mt-1 text-xs text-[#334155] leading-relaxed">{sec.content}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </MarketModuleShell>
  );
}
