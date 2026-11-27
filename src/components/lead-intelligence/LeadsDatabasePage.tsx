import {
  ArrowUpDown,
  BookmarkCheck,
  Columns3,
  CopyCheck,
  Download,
  Search,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { getTranslations } from '../../i18n';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import {
  buildLeadsCsv,
  detectDuplicateLeads,
} from '../../services/riskAndQualificationEngine';
import { Locale } from '../../types/domain';
import { QualificationStatus, RiskLevel, SavedLeadFilter } from '../../types/leadIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { ConfirmDialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { LeadModuleShell, RiskIndicator } from './LeadModuleShell';

interface LeadsDatabasePageProps {
  locale: Locale;
  state: LeadIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onViewCompany: (leadId: string) => void;
  onStartDueDiligence: (leadId: string) => void;
  onAssignSalesperson: (leadIds: string[], salesperson: string) => void;
  onMergeDuplicate: (primaryLeadId: string, duplicateLeadId: string) => void;
  onSaveFilter: (filter: SavedLeadFilter) => void;
}

type OptionalColumnKey =
  | 'leadSource'
  | 'researchStatus'
  | 'lastContact'
  | 'nextFollowUp'
  | 'createdDate';

const PAGE_SIZE = 6;
const SALESPERSONS = ['Tarek El-Masry', 'Nadine Farouk', 'Karim Abdelrahman', 'Unassigned'];

export function LeadsDatabasePage({
  locale,
  state,
  onNavigate,
  onViewCompany,
  onStartDueDiligence,
  onAssignSalesperson,
  onMergeDuplicate,
  onSaveFilter,
}: LeadsDatabasePageProps) {
  const t = getTranslations(locale);
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('all');
  const [qualificationFilter, setQualificationFilter] = useState<QualificationStatus | 'all'>('all');
  const [riskFilter, setRiskFilter] = useState<RiskLevel | 'all'>('all');
  const [sortBy, setSortBy] = useState<'leadCode' | 'companyName' | 'createdAt'>('leadCode');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [assignTo, setAssignTo] = useState('Tarek El-Masry');
  const [showDuplicatesModal, setShowDuplicatesModal] = useState(false);
  const [showColumnsPopover, setShowColumnsPopover] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Record<OptionalColumnKey, boolean>>({
    leadSource: true,
    researchStatus: true,
    lastContact: true,
    nextFollowUp: true,
    createdDate: false,
  });

  const countries = Array.from(new Set(state.leads.map((l) => l.country))).sort();

  const duplicatePairs = useMemo(
    () =>
      detectDuplicateLeads(
        state.leads,
        state.companies,
        state.settings.duplicateRules
      ),
    [state.leads, state.companies, state.settings.duplicateRules]
  );

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.leads
      .filter((lead) => {
        if (q) {
          const hay = [
            lead.leadCode,
            lead.companyName,
            lead.country,
            lead.assignedSalesperson,
            lead.productInterests.join(' '),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (country !== 'all' && lead.country !== country) return false;
        if (
          qualificationFilter !== 'all' &&
          lead.qualificationStatus !== qualificationFilter
        )
          return false;
        if (riskFilter !== 'all' && lead.riskLevel !== riskFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const cmp = a[sortBy].localeCompare(b[sortBy]);
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [state.leads, search, country, qualificationFilter, riskFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedLeads = filteredLeads.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleExportCsv = () => {
    const csvContent = buildLeadsCsv(filteredLeads, state.companies);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `smart-ai-trader-leads-demo-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSaveCurrentFilter = () => {
    const name = `${country === 'all' ? 'All' : country} · ${riskFilter} risk`;
    onSaveFilter({
      id: `sf-${Date.now()}`,
      name,
      search,
      country,
      qualificationStatus: qualificationFilter,
      riskLevel: riskFilter,
    });
  };

  const applySavedFilter = (sf: SavedLeadFilter) => {
    setSearch(sf.search);
    setCountry(sf.country);
    setQualificationFilter(sf.qualificationStatus);
    setRiskFilter(sf.riskLevel);
    setPage(1);
  };

  return (
    <LeadModuleShell
      locale={locale}
      activeSubId="lg_leads"
      title={t.modules.lg_leads.title}
      subtitle={t.modules.lg_leads.shortDesc}
      onNavigate={onNavigate}
      actions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowDuplicatesModal(true)}
          >
            <CopyCheck className="h-3.5 w-3.5" />
            <span>
              {locale === 'ar'
                ? `فحص التكرار (${duplicatePairs.length})`
                : `Duplicates (${duplicatePairs.length})`}
            </span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowColumnsPopover((v) => !v)}
          >
            <Columns3 className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'الأعمدة' : 'Columns'}</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'تصدير CSV' : 'Export CSV'}</span>
          </Button>
        </>
      }
    >
      {/* Saved Filters & Column Customizer */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#64748B]">
            {locale === 'ar' ? 'فلاتر محفوظة:' : 'Saved Views:'}
          </span>
          {state.savedFilters.map((sf) => (
            <button
              key={sf.id}
              type="button"
              onClick={() => applySavedFilter(sf)}
              className="rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#F1F5F9]"
            >
              {sf.name}
            </button>
          ))}
          <button
            type="button"
            onClick={handleSaveCurrentFilter}
            className="inline-flex items-center gap-1 rounded border border-dashed border-[#CBD5E1] px-2.5 py-1 text-[11px] font-medium text-[#0D9488] hover:bg-[#ECFDF5]"
          >
            <BookmarkCheck className="h-3 w-3" />
            <span>{locale === 'ar' ? 'حفظ الفلتر الحالي' : 'Save Current View'}</span>
          </button>
        </div>

        {showColumnsPopover && (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs">
            {(Object.keys(visibleCols) as OptionalColumnKey[]).map((key) => (
              <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleCols[key]}
                  onChange={(e) =>
                    setVisibleCols({ ...visibleCols, [key]: e.target.checked })
                  }
                />
                <span>{key}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Filters & Bulk Actions */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-[#94A3B8]" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={
                  locale === 'ar'
                    ? 'بحث برقم العميل، الشركة، المنتج، المسؤول...'
                    : 'Search Lead ID, company, commodity, salesperson...'
                }
                className="ps-9"
              />
            </div>

            <Select
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">{locale === 'ar' ? 'كل الدول' : 'All Countries'}</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>

            <Select
              value={qualificationFilter}
              onChange={(e) => {
                setQualificationFilter(e.target.value as QualificationStatus | 'all');
                setPage(1);
              }}
            >
              <option value="all">{locale === 'ar' ? 'كل حالات التأهيل' : 'All Qualification Status'}</option>
              {(Object.keys(t.leadIntel.qualificationStatuses) as QualificationStatus[]).map(
                (q) => (
                  <option key={q} value={q}>
                    {t.leadIntel.qualificationStatuses[q]}
                  </option>
                )
              )}
            </Select>

            <Select
              value={riskFilter}
              onChange={(e) => {
                setRiskFilter(e.target.value as RiskLevel | 'all');
                setPage(1);
              }}
            >
              <option value="all">{locale === 'ar' ? 'كل مستويات المخاطر' : 'All Risk Levels'}</option>
              {(['low', 'medium', 'high', 'critical', 'unknown'] as RiskLevel[]).map(
                (r) => (
                  <option key={r} value={r}>
                    {t.leadIntel.riskLevels[r]}
                  </option>
                )
              )}
            </Select>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs">
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {selectedIds.length} {locale === 'ar' ? 'سجل محدد' : 'leads selected'}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={assignTo}
                  onChange={(e) => setAssignTo(e.target.value)}
                >
                  {SALESPERSONS.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </Select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onAssignSalesperson(selectedIds, assignTo);
                    setSelectedIds([]);
                  }}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'تعيين مسؤول المبيعات' : 'Assign Salesperson'}</span>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <input
                    type="checkbox"
                    aria-label="Select page leads"
                    checked={
                      paginatedLeads.length > 0 &&
                      paginatedLeads.every((l) => selectedIds.includes(l.id))
                    }
                    onChange={(e) =>
                      setSelectedIds(
                        e.target.checked ? paginatedLeads.map((l) => l.id) : []
                      )
                    }
                  />
                </TableHead>
                <TableHead>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 font-semibold"
                    onClick={() => {
                      setSortBy('leadCode');
                      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                    }}
                  >
                    <span>Lead ID</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </TableHead>
                <TableHead>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 font-semibold"
                    onClick={() => {
                      setSortBy('companyName');
                      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                    }}
                  >
                    <span>{locale === 'ar' ? 'الشركة والدولة' : 'Company & Country'}</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </TableHead>
                <TableHead>{locale === 'ar' ? 'الفئة والمنتجات' : 'Type & Products'}</TableHead>
                {visibleCols.leadSource && (
                  <TableHead>{locale === 'ar' ? 'المصدر' : 'Source'}</TableHead>
                )}
                <TableHead>{locale === 'ar' ? 'المسؤول' : 'Salesperson'}</TableHead>
                {visibleCols.researchStatus && (
                  <TableHead>{locale === 'ar' ? 'البحث والفحص' : 'Research & DD'}</TableHead>
                )}
                <TableHead>{locale === 'ar' ? 'المخاطر' : 'Risk'}</TableHead>
                <TableHead>{locale === 'ar' ? 'الأولوية والتأهيل' : 'Priority & Qualification'}</TableHead>
                {visibleCols.lastContact && (
                  <TableHead>{locale === 'ar' ? 'آخر تواصل' : 'Last Contact'}</TableHead>
                )}
                {visibleCols.nextFollowUp && (
                  <TableHead>{locale === 'ar' ? 'المتابعة القادمة' : 'Next Follow-Up'}</TableHead>
                )}
                {visibleCols.createdDate && (
                  <TableHead>{locale === 'ar' ? 'تاريخ الإنشاء' : 'Created'}</TableHead>
                )}
                <TableHead className="text-end">{locale === 'ar' ? 'إجراء' : 'Action'}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedLeads.map((lead) => (
                <TableRow key={lead.id}>
                  <TableCell>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(lead.id)}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          prev.includes(lead.id)
                            ? prev.filter((id) => id !== lead.id)
                            : [...prev, lead.id]
                        )
                      }
                      aria-label={`Select ${lead.leadCode}`}
                    />
                  </TableCell>
                  <TableCell className="font-mono text-xs font-semibold text-[#0F2942] tabular-nums">
                    {lead.leadCode}
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      onClick={() => onViewCompany(lead.id)}
                      className="text-start font-semibold text-[#0F172A] hover:text-[#0D9488] hover:underline"
                    >
                      {lead.companyName}
                    </button>
                    <div className="text-[11px] text-[#64748B]">{lead.country}</div>
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="text-[#0F172A]">
                      {t.leadIntel.buyerCategories[lead.buyerType]}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {lead.productInterests.join(', ')}
                    </div>
                  </TableCell>
                  {visibleCols.leadSource && (
                    <TableCell className="text-[11px] text-[#475569] max-w-[160px] truncate">
                      {lead.leadSourceName}
                    </TableCell>
                  )}
                  <TableCell className="text-xs text-[#334155]">
                    {lead.assignedSalesperson}
                  </TableCell>
                  {visibleCols.researchStatus && (
                    <TableCell className="text-[11px]">
                      <div className="font-medium text-[#0F172A]">
                        {t.leadIntel.researchStatuses[lead.researchStatus]}
                      </div>
                      <div className="text-[#64748B]">
                        {t.leadIntel.caseStatuses[lead.dueDiligenceStatus]}
                      </div>
                    </TableCell>
                  )}
                  <TableCell>
                    <RiskIndicator level={lead.riskLevel} locale={locale} />
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-semibold text-[#0F2942]">
                      {t.leadIntel.priorityTiers[lead.commercialPriority]}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {t.leadIntel.qualificationStatuses[lead.qualificationStatus]}
                    </div>
                  </TableCell>
                  {visibleCols.lastContact && (
                    <TableCell className="font-mono text-[11px] text-[#475569] tabular-nums">
                      {lead.lastContactAt ?? '—'}
                    </TableCell>
                  )}
                  {visibleCols.nextFollowUp && (
                    <TableCell className="font-mono text-[11px] text-[#475569] tabular-nums">
                      {lead.nextFollowUpAt ?? '—'}
                    </TableCell>
                  )}
                  {visibleCols.createdDate && (
                    <TableCell className="font-mono text-[11px] text-[#475569] tabular-nums">
                      {lead.createdAt}
                    </TableCell>
                  )}
                  <TableCell className="text-end">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onStartDueDiligence(lead.id)}
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>{locale === 'ar' ? 'فحص' : 'DD Case'}</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-[#E2E8F0] px-4 py-3 text-xs text-[#64748B]">
            <span className="tabular-nums">
              {locale === 'ar'
                ? `صفحة ${safePage} من ${totalPages} (${filteredLeads.length} سجل)`
                : `Page ${safePage} of ${totalPages} · ${filteredLeads.length} total records`}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {locale === 'ar' ? 'السابق' : 'Previous'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                {locale === 'ar' ? 'التالي' : 'Next'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Duplicate Detection & Merge Modal */}
      <ConfirmDialog
        open={showDuplicatesModal}
        title={locale === 'ar' ? 'كشف ودمج السجلات المكررة' : 'Duplicate Detection & Merge'}
        description={
          locale === 'ar'
            ? 'تطبيق قواعد المطابقة المحددة في إعدادات البحث (الاسم، السجل التجاري، الدومين).'
            : 'Evaluates matching rules configured in Research Settings (Legal Name, Registration #, Website Domain).'
        }
        confirmLabel={t.common.close}
        onConfirm={() => setShowDuplicatesModal(false)}
        onCancel={() => setShowDuplicatesModal(false)}
      >
        {duplicatePairs.length === 0 ? (
          <p className="text-xs text-[#059669]">
            {locale === 'ar'
              ? 'لا توجد سجلات مكررة مطابقة حالياً.'
              : 'No duplicate lead pairs detected under current rules.'}
          </p>
        ) : (
          <div className="space-y-3">
            {duplicatePairs.map((pair) => (
              <div
                key={`${pair.primaryLead.id}-${pair.duplicateLead.id}`}
                className="rounded border border-[#E2E8F0] p-3 text-xs space-y-2"
              >
                <div className="font-semibold text-[#0F172A]">
                  {pair.primaryLead.leadCode} ↔ {pair.duplicateLead.leadCode}
                </div>
                <div className="text-[11px] text-[#475569]">
                  {pair.primaryLead.companyName} · Matched by:{' '}
                  <span className="font-semibold text-[#0D9488]">
                    {pair.matchedFields.join(', ')}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onMergeDuplicate(pair.primaryLead.id, pair.duplicateLead.id);
                  }}
                >
                  {locale === 'ar'
                    ? `دمج ${pair.duplicateLead.leadCode} في ${pair.primaryLead.leadCode}`
                    : `Merge ${pair.duplicateLead.leadCode} into ${pair.primaryLead.leadCode}`}
                </Button>
              </div>
            ))}
          </div>
        )}
      </ConfirmDialog>
    </LeadModuleShell>
  );
}
