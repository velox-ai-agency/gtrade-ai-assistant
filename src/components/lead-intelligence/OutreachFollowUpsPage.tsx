import { CheckCircle2, Mail, Plus, Send, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import { Locale } from '../../types/domain';
import { FollowUp } from '../../types/leadIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { FormField } from '../ui/form-field';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { LeadModuleShell } from './LeadModuleShell';

interface OutreachFollowUpsPageProps {
  locale: Locale;
  state: LeadIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onApproveOutreachDraft: (followUpId: string) => void;
  onLogContactAttempt: (followUpId: string, responseSummary: string) => void;
  onCreateOutreachDraft: (input: {
    leadId: string;
    channel: FollowUp['channel'];
    subject: string;
    draftBody: string;
    templateName: string;
    nextActionDate: string;
  }) => void;
}

const TEMPLATES = [
  {
    name: 'EU Citrus Seasonal Program Intro',
    subject: '2026/27 Egyptian Valencia & Murcott Program — Cold-Chain Export Schedule',
    body: 'Dear Procurement Team,\n\nWe can supply GlobalG.A.P. and BRCGS-packed Valencia oranges and Murcott mandarins tailored to your weekly port schedule.\n\nPlease advise your preferred carton size and payment method (LC / CAD).',
  },
  {
    name: 'GCC Wholesale Trial Offer',
    subject: 'Egyptian Navel Oranges, Onions & Pomegranates — Jeddah / Dammam Allocation',
    body: 'Dear Import Desk,\n\nWe have weekly reefer allocations available for Red/Golden Onions and Navel Oranges. Kindly confirm your preferred specs so we can prepare a formal proforma draft.',
  },
  {
    name: 'Due Diligence Reference Follow-Up',
    subject: 'Onboarding Documentation Request — Trade References & Receiving Warehouse',
    body: 'Dear Buyer Compliance Team,\n\nTo finalize our buyer onboarding review, please share two trade references or confirm port cold-storage facility details.',
  },
];

export function OutreachFollowUpsPage({
  locale,
  state,
  onNavigate,
  onApproveOutreachDraft,
  onLogContactAttempt,
  onCreateOutreachDraft,
}: OutreachFollowUpsPageProps) {
  const t = getTranslations(locale);
  const [selectedLeadId, setSelectedLeadId] = useState(state.leads[0]?.id ?? '');
  const [templateIdx, setTemplateIdx] = useState(0);
  const [subject, setSubject] = useState(TEMPLATES[0].subject);
  const [draftBody, setDraftBody] = useState(TEMPLATES[0].body);
  const [nextDate, setNextDate] = useState('2026-12-02');
  const [attemptNotes, setAttemptNotes] = useState<Record<string, string>>({});

  const applyTemplate = (idx: number) => {
    setTemplateIdx(idx);
    setSubject(TEMPLATES[idx].subject);
    setDraftBody(TEMPLATES[idx].body);
  };

  const handleCreate = () => {
    if (!selectedLeadId || !subject.trim()) return;
    onCreateOutreachDraft({
      leadId: selectedLeadId,
      channel: 'email_draft',
      subject: subject.trim(),
      draftBody: draftBody.trim(),
      templateName: TEMPLATES[templateIdx].name,
      nextActionDate: nextDate,
    });
  };

  return (
    <LeadModuleShell
      locale={locale}
      activeSubId="lg_outreach"
      title={t.modules.lg_outreach.title}
      subtitle={t.modules.lg_outreach.shortDesc}
      onNavigate={onNavigate}
    >
      {/* Governance Notice */}
      <div className="flex items-start gap-2.5 rounded-[var(--radius-base)] border border-[var(--status-review-border)] bg-[var(--status-review-bg)] px-4 py-3 type-caption text-[var(--status-review-fg)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <div className="font-semibold">
            {locale === 'ar'
              ? 'الاعتماد البشري إلزامي — الإرسال التلقائي معطّل'
              : 'Explicit Human Approval Required · External Email Delivery Disconnected'}
          </div>
          <p className="mt-0.5">
            {locale === 'ar'
              ? 'جميع رسائل التواصل تبقى كمسودات تتطلب اعتماد الموظف المسؤول، ولا يتم إرسال بريد فعلي حتى ربط خادم SMTP أو n8n.'
              : 'No outreach emails are ever auto-sent. Salespersons draft, review, and approve templates here; live SMTP / CRM sending requires external connector configuration.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Create Draft & Templates */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>
              {locale === 'ar' ? 'إنشاء مسودة تواصل جديدة' : 'Create Outreach Draft'}
            </CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'اختر نموذجاً قياسياً وحدد العميل المحتمل.'
                : 'Uses configurable produce outreach templates.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <FormField id="outreach-lead" label="Lead Account">
              <Select
                className="w-full"
                value={selectedLeadId}
                onChange={(e) => setSelectedLeadId(e.target.value)}
              >
                {state.leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.leadCode} · {l.companyName}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField id="outreach-template" label="Outreach Template">
              <Select
                className="w-full"
                value={String(templateIdx)}
                onChange={(e) => applyTemplate(Number(e.target.value))}
              >
                {TEMPLATES.map((tpl, i) => (
                  <option key={tpl.name} value={String(i)}>
                    {tpl.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField id="outreach-subject" label="Email Subject">
              <Input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </FormField>

            <div className="space-y-1.5">
              <label
                htmlFor="outreach-body"
                className="block type-caption font-semibold text-[var(--text-secondary)]"
              >
                Draft Body
              </label>
              <textarea
                id="outreach-body"
                rows={5}
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                className="w-full rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 text-[13px] text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              />
            </div>

            <FormField id="outreach-next-date" label="Next Follow-Up Reminder Date">
              <Input
                type="date"
                value={nextDate}
                onChange={(e) => setNextDate(e.target.value)}
              />
            </FormField>

            <Button variant="primary" size="sm" className="w-full" onClick={handleCreate}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {locale === 'ar' ? 'حفظ كمسودة بانتظار الاعتماد' : 'Save Draft (Pending Approval)'}
              </span>
            </Button>
          </CardContent>
        </Card>

        {/* Active Outreach Queue & Attempt Tracker */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>
              {locale === 'ar' ? 'قائمة مسودات التواصل والمتابعات' : 'Outreach Queue & Follow-Up Schedule'}
            </CardTitle>
            <CardDescription className="tabular-nums">
              {state.followUps.length} {locale === 'ar' ? 'سجلات متابعة' : 'tracked follow-up threads'}
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
            {state.followUps.map((fu) => (
              <div key={fu.id} className="space-y-2.5 p-4 type-caption">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="type-body font-semibold text-[var(--text-primary)]">
                      {fu.companyName}
                    </div>
                    <div className="mt-0.5 font-medium text-[var(--primary)]">{fu.subject}</div>
                  </div>
                  <span className="font-mono font-semibold text-[var(--primary)] tabular-nums">
                    Next: {fu.nextActionDate}
                  </span>
                </div>

                <pre className="whitespace-pre-wrap rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 font-sans leading-relaxed text-[var(--text-secondary)]">
                  {fu.draftBody}
                </pre>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--text-muted)]">
                  <span>
                    Salesperson: <strong className="text-[var(--text-primary)]">{fu.assignedSalesperson}</strong> · Attempts:{' '}
                    <strong className="tabular-nums text-[var(--text-primary)]">{fu.contactAttemptCount}</strong> · Status:{' '}
                    <strong className="text-[var(--text-primary)]">{fu.status.replace(/_/g, ' ')}</strong>
                  </span>
                  <span>{fu.lastResponseSummary ?? 'No buyer reply recorded yet.'}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {fu.status === 'draft_pending_approval' ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => onApproveOutreachDraft(fu.id)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{locale === 'ar' ? 'اعتماد المسودة' : 'Approve Draft'}</span>
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled
                      title="External SMTP / email delivery connector is not connected yet."
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Send Disabled (SMTP Disconnected)</span>
                    </Button>
                  )}

                  <Input
                    className="h-8 min-w-[180px] flex-1"
                    value={attemptNotes[fu.id] ?? ''}
                    onChange={(e) =>
                      setAttemptNotes({ ...attemptNotes, [fu.id]: e.target.value })
                    }
                    placeholder="Log manual outreach / call response note..."
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const note = attemptNotes[fu.id]?.trim() || 'Logged manual phone/email follow-up attempt.';
                      onLogContactAttempt(fu.id, note);
                      setAttemptNotes({ ...attemptNotes, [fu.id]: '' });
                    }}
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{locale === 'ar' ? 'تسجيل محاولة' : 'Log Attempt'}</span>
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </LeadModuleShell>
  );
}
