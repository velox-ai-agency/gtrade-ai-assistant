import { CheckCircle2, PlusCircle, Unplug } from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import { formatDateLabel } from '../../lib/utils';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import { Locale } from '../../types/domain';
import { LeadSource } from '../../types/leadIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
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

  const handleAdd = () => {
    if (!name.trim()) return;
    onAddLeadSource({
      name: name.trim(),
      sourceType,
      statusNote: statusNote.trim(),
    });
    setName('');
  };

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
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Connector Status</TableHead>
                  <TableHead className="text-end">Leads</TableHead>
                  <TableHead>Last Sync</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {state.sources.map((src) => (
                  <TableRow key={src.id}>
                    <TableCell>
                      <div className="font-semibold text-[#0F172A]">{src.name}</div>
                      <div className="text-[11px] text-[#64748B]">{src.statusNote}</div>
                    </TableCell>
                    <TableCell className="text-xs text-[#334155]">
                      {src.sourceType.replace(/_/g, ' ')}
                    </TableCell>
                    <TableCell>
                      {src.integrationConnected ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#059669]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Manual Desk Active</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B45309]">
                          <Unplug className="h-3.5 w-3.5" />
                          <span>Disconnected</span>
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-end font-mono text-xs font-semibold tabular-nums">
                      {src.leadsCount}
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-[#64748B] tabular-nums">
                      {src.lastSyncAt ? formatDateLabel(src.lastSyncAt, locale) : 'Never synced'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {locale === 'ar' ? 'تسجيل مصدر عملاء جديد' : 'Register New Lead Source'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3 text-xs">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Gulfood 2027 Buyer Roster"
            />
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
            <Input
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              placeholder="Source description / connector note"
            />
            <Button variant="default" size="sm" className="w-full" onClick={handleAdd}>
              <PlusCircle className="h-3.5 w-3.5" />
              <span>{locale === 'ar' ? 'إضافة المصدر' : 'Register Lead Source'}</span>
            </Button>
          </CardContent>
        </Card>
      </div>
    </LeadModuleShell>
  );
}
