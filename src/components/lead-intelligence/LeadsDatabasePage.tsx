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
import { Lead, QualificationStatus, RiskLevel, SavedLeadFilter } from '../../types/leadIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { DataTable, DataTableColumn } from '../ui/data-table';
import { ConfirmDialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { StatusBadge } from '../ui/status-badge';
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

  const columns: DataTableColumn<Lead>[] = [
    {
      id: 'select',
      hideOnMobile: true,
      header: (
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
      ),
      render: (lead) => (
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
      ),
    },
    {
      id: 'leadCode',
      mobileLabel: 'Lead ID',
      header: (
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
      ),
      cellClassName: 'font-mono type-caption font-semibold text-[var(--text-secondary)] tabular-nums',
      render: (lead) => lead.leadCode,
    },
    {
      id: 'companyName',
      mobileLabel: locale === 'ar' ? 'الشركة والدولة' : 'Company & Country',
      header: (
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
      ),
      render: (lead) => {
        const company = state.companies.find((c) => c.id === lead.buyerCompanyId);
        const isAiUnverified =
          lead.dueDiligenceStatus === 'not_started' &&
          (lead.leadSourceName.toLowerCase().includes('ai') ||
            company?.businessActivity.provenance === 'ai_inference');
        return (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onViewCompany(lead.id)}
                className="text-start font-semibold text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline"
              >
                {lead.companyName}
              </button>
              {isAiUnverified && (
                <StatusBadge
                  status="review"
                  label={t.dashboard.decisions.unverifiedTag}
                />
              )}
            </div>
            <div className="type-caption text-[var(--text-muted)]">{lead.country}</div>
          </div>
        );
      },
    },
    {
      id: 'type',
      header: locale === 'ar' ? 'الفئة والمنتجات' : 'Type & Products',
      render: (lead) => (
        <div>
          <div className="text-[var(--text-primary)]">
            {t.leadIntel.buyerCategories[lead.buyerType]}
          </div>
          <div className="type-caption text-[var(--text-muted)]">
            {lead.productInterests.join(', ')}
          </div>
        </div>
      ),
    },
    ...(visibleCols.leadSource
      ? [
          {
            id: 'leadSource',
            header: locale === 'ar' ? 'المصدر' : 'Source',
            cellClassName: 'type-caption text-[var(--text-secondary)] max-w-[160px] truncate',
            render: (lead: Lead) => lead.leadSourceName,
          },
        ]
      : []),
    {
      id: 'salesperson',
      header: locale === 'ar' ? 'المسؤول' : 'Salesperson',
      cellClassName: 'type-caption text-[var(--text-secondary)]',
      render: (lead) => lead.assignedSalesperson,
    },
    ...(visibleCols.researchStatus
      ? [
          {
            id: 'researchStatus',
            header: locale === 'ar' ? 'البحث والفحص' : 'Research & DD',
            render: (lead: Lead) => (
              <div className="type-caption">
                <div className="font-medium text-[var(--text-primary)]">
                  {t.leadIntel.researchStatuses[lead.researchStatus]}
                </div>
                <div className="text-[var(--text-muted)]">
                  {t.leadIntel.caseStatuses[lead.dueDiligenceStatus]}
                </div>
              </div>
            ),
          },
        ]
      : []),
    {
      id: 'risk',
      header: locale === 'ar' ? 'المخاطر' : 'Risk',
      render: (lead) => <RiskIndicator level={lead.riskLevel} locale={locale} />,
    },
    {
      id: 'priority',
      header: locale === 'ar' ? 'الأولوية والتأهيل' : 'Priority & Qualification',
      render: (lead) => (
        <div className="type-caption">
          <div className="font-semibold text-[var(--text-primary)]">
            {t.leadIntel.priorityTiers[lead.commercialPriority]}
          </div>
          <div className="text-[var(--text-muted)]">
            {t.leadIntel.qualificationStatuses[lead.qualificationStatus]}
          </div>
        </div>
      ),
    },
    ...(visibleCols.lastContact
      ? [
          {
            id: 'lastContact',
            header: locale === 'ar' ? 'آخر تواصل' : 'Last Contact',
            cellClassName: 'font-mono type-caption text-[var(--text-muted)] tabular-nums',
            render: (lead: Lead) => lead.lastContactAt ?? '—',
          },
        ]
      : []),
    ...(visibleCols.nextFollowUp
      ? [
          {
            id: 'nextFollowUp',
            header: locale === 'ar' ? 'المتابعة القادمة' : 'Next Follow-Up',
            cellClassName: 'font-mono type-caption text-[var(--text-muted)] tabular-nums',
            render: (lead: Lead) => lead.nextFollowUpAt ?? '—',
          },
        ]
      : []),
    ...(visibleCols.createdDate
      ? [
          {
            id: 'createdDate',
            header: locale === 'ar' ? 'تاريخ الإنشاء' : 'Created',
            cellClassName: 'font-mono type-caption text-[var(--text-muted)] tabular-nums',
            render: (lead: Lead) => lead.createdAt,
          },
        ]
      : []),
  ];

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
            variant="ghost"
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
            variant="ghost"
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
          <span className="type-caption font-semibold text-[var(--text-muted)]">
            {locale === 'ar' ? 'فلاتر محفوظة:' : 'Saved Views:'}
          </span>
          {state.savedFilters.map((sf) => (
            <Button
              key={sf.id}
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => applySavedFilter(sf)}
            >
              {sf.name}
            </Button>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleSaveCurrentFilter}
            className="text-[var(--primary)]"
          >
            <BookmarkCheck className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'حفظ الفلتر الحالي' : 'Save Current View'}</span>
          </Button>
        </div>

        {showColumnsPopover && (
          <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 type-caption text-[var(--text-primary)]">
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
              <Search className="pointer-events-none absolute top-3 start-3 h-4 w-4 text-[var(--text-muted)]" />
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
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2 type-caption">
              <span className="font-semibold text-[var(--text-primary)] tabular-nums">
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
                  variant="secondary"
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

      {/* Main Dense Table / Mobile Cards */}
      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <DataTable
            data={paginatedLeads}
            columns={columns}
            getRowKey={(lead) => lead.id}
            actionsHeader={locale === 'ar' ? 'إجراء' : 'Action'}
            renderRowActions={(lead) => (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onStartDueDiligence(lead.id)}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>{locale === 'ar' ? 'فحص' : 'DD Case'}</span>
              </Button>
            )}
          />

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-3 type-caption text-[var(--text-muted)]">
            <span className="tabular-nums">
              {locale === 'ar'
                ? `صفحة ${safePage} من ${totalPages} (${filteredLeads.length} سجل)`
                : `Page ${safePage} of ${totalPages} · ${filteredLeads.length} total records`}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {locale === 'ar' ? 'السابق' : 'Previous'}
              </Button>
              <Button
                variant="ghost"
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
          <p className="type-caption text-[var(--status-verified-fg)]">
            {locale === 'ar'
              ? 'لا توجد سجلات مكررة مطابقة حالياً.'
              : 'No duplicate lead pairs detected under current rules.'}
          </p>
        ) : (
          <div className="space-y-3">
            {duplicatePairs.map((pair) => (
              <div
                key={`${pair.primaryLead.id}-${pair.duplicateLead.id}`}
                className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] p-3 type-caption space-y-2"
              >
                <div className="font-semibold text-[var(--text-primary)]">
                  {pair.primaryLead.leadCode} ↔ {pair.duplicateLead.leadCode}
                </div>
                <div className="text-[var(--text-secondary)]">
                  {pair.primaryLead.companyName} · Matched by:{' '}
                  <span className="font-semibold text-[var(--primary)]">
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
