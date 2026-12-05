import { PlusCircle } from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import { formatDateLabel } from '../../lib/utils';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import { Locale } from '../../types/domain';
import { LeadSource } from '../../types/leadIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { DataTable, DataTableColumn } from '../ui/data-table';
import { FormField } from '../ui/form-field';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { StatusBadge } from '../ui/status-badge';
import { LeadModuleShell } from './LeadModuleShell';

interface LeadSourcesPageProps {
  locale: Locale;
  state: LeadIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onAddLeadSource: (input: {
    name: string;
    sourceType: LeadSource['sourceType'];
    statusNote: string;
  }) => void;
}

export function LeadSourcesPage({
  locale,
  state,
  onNavigate,
  onAddLeadSource,
}: LeadSourcesPageProps) {
  const t = getTranslations(locale);
  const [name, setName] = useState('');
  const [sourceType, setSourceType] =
    useState<LeadSource['sourceType']>('exhibition');
  const [statusNote, setStatusNote] = useState(
    'Manual upload / offline batch source in demonstration workspace.'
  );
  const [nameError, setNameError] = useState<string | null>(null);

  const handleAdd = () => {
    if (!name.trim()) {
      setNameError('Source name is required.');
      return;
    }
    setNameError(null);
    onAddLeadSource({
      name: name.trim(),
      sourceType,
      statusNote: statusNote.trim(),
    });
    setName('');
  };

  const columns: DataTableColumn<LeadSource>[] = [
    {
      id: 'name',
      header: 'Source Name',
      render: (src) => (
        <div>
          <div className="font-semibold text-[var(--text-primary)]">{src.name}</div>
          <div className="type-caption text-[var(--text-muted)]">{src.statusNote}</div>
        </div>
      ),
    },
    {
      id: 'type',
      header: 'Type',
      render: (src) => (
        <span className="type-caption text-[var(--text-secondary)]">
          {src.sourceType.replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Connector Status',
      render: (src) =>
        src.integrationConnected ? (
          <StatusBadge status="verified" label="Manual Desk Active" />
        ) : (
          <StatusBadge status="review" label="Disconnected" />
        ),
    },
    {
      id: 'leads',
      header: 'Leads',
      align: 'end',
      render: (src) => (
        <span className="font-mono type-caption font-semibold tabular-nums text-[var(--text-primary)]">
          {src.leadsCount}
        </span>
      ),
    },
    {
      id: 'sync',
      header: 'Last Sync',
      render: (src) => (
        <span className="font-mono type-caption tabular-nums text-[var(--text-muted)]">
          {src.lastSyncAt ? formatDateLabel(src.lastSyncAt, locale) : 'Never synced'}
        </span>
      ),
    },
  ];

  return (
    <LeadModuleShell
      locale={locale}
      activeSubId="lg_sources"
      title={t.modules.lg_sources.title}
      subtitle={t.modules.lg_sources.shortDesc}
      onNavigate={onNavigate}
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              {locale === 'ar'
                ? 'مصادر العملاء المحتملين وحالة الربط'
                : 'Registered Lead Channels & Integration Readiness'}
            </CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'تظهر القنوات الخارجية كغير متصلة حتى ربط مفاتيح API الفعلية.'
                : 'External trade directories and customs APIs remain honestly marked disconnected until provisioned.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <DataTable
              data={state.sources}
              columns={columns}
              getRowKey={(src) => src.id}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {locale === 'ar' ? 'تسجيل مصدر عملاء جديد' : 'Register New Lead Source'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <FormField
              id="lead-source-name"
              label="Source Name"
              required
              error={nameError}
            >
              <Input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder="e.g. Gulfood 2027 Buyer Roster"
              />
            </FormField>
            <FormField id="lead-source-type" label="Channel Type">
              <Select
                className="w-full"
                value={sourceType}
                onChange={(e) =>
                  setSourceType(e.target.value as LeadSource['sourceType'])
                }
              >
                <option value="exhibition">Exhibition / Trade Fair</option>
                <option value="manual_entry">Manual Entry</option>
                <option value="trade_directory">Trade Directory (API)</option>
                <option value="customs_feed">Customs Feed (API)</option>
                <option value="inbound_inquiry">Inbound Inquiry</option>
                <option value="hermes_discovery">Automated Discovery (Backend API)</option>
              </Select>
            </FormField>
            <FormField id="lead-source-note" label="Status / Connector Note">
              <Input
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="Source description / connector note"
              />
            </FormField>
            <Button variant="primary" size="sm" className="w-full" onClick={handleAdd}>
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{locale === 'ar' ? 'إضافة المصدر' : 'Register Lead Source'}</span>
            </Button>
          </CardContent>
        </Card>
      </div>
    </LeadModuleShell>
  );
}
