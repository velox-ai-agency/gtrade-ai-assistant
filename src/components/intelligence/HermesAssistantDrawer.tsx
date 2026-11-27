import { useEffect, useState } from 'react';
import { Bot, Send, ShieldAlert, X } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { runHermesDemoQuery } from '../../services/hermesService';
import { HermesQueryRequest, HermesQueryResponse } from '../../types/api';
import { Locale } from '../../types/domain';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

interface HermesAssistantDrawerProps {
  open: boolean;
  locale: Locale;
  companyId: string;
  branchId: string | null;
  initialPrompt?: string;
  onClose: () => void;
}

const PRESET_INTENTS: Array<HermesQueryRequest['intent']> = [
  'general_query',
  'lead_research',
  'buyer_due_diligence',
  'inquiry_analysis',
  'quotation_prep',
  'performance_analysis',
];

export function HermesAssistantDrawer({
  open,
  locale,
  companyId,
  branchId,
  initialPrompt,
  onClose,
}: HermesAssistantDrawerProps) {
  const t = getTranslations(locale);
  const [intent, setIntent] =
    useState<HermesQueryRequest['intent']>('general_query');
  const [prompt, setPrompt] = useState(initialPrompt || '');
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState<HermesQueryResponse[]>([]);

  useEffect(() => {
    if (initialPrompt) {
      setPrompt(initialPrompt);
    }
  }, [initialPrompt]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || running) return;
    setRunning(true);
    try {
      const response = await runHermesDemoQuery({
        companyId,
        branchId,
        prompt: trimmed,
        intent,
      });
      setHistory((prev) => [response, ...prev]);
      setPrompt('');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/40"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-s border-[#E2E8F0] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] bg-[#0B1C2E] px-5 py-4 text-white">
          <div className="flex items-start gap-2.5">
            <Bot className="mt-0.5 h-5 w-5 shrink-0 text-[#2DD4BF]" />
            <div>
              <h2 className="font-display text-sm font-bold">
                {t.hermesDrawer.title}
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-300 leading-relaxed">
                {t.hermesDrawer.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="rounded p-1 text-slate-300 hover:bg-[#15314F] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Boundary Warning */}
        <div className="flex items-start gap-2 border-b border-[#E2E8F0] bg-[#EFF6FF] px-5 py-3 text-[11px] text-[#1E3A5F]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2942]" />
          <p className="leading-relaxed">{t.hermesDrawer.boundaryNotice}</p>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="border-b border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-3"
        >
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-[#475569]">
              {t.hermesDrawer.selectIntent}
            </label>
            <Select
              value={intent}
              onChange={(e) =>
                setIntent(e.target.value as HermesQueryRequest['intent'])
              }
              className="w-full"
            >
              {PRESET_INTENTS.map((key) => (
                <option key={key} value={key}>
                  {t.hermesDrawer.intents[key]}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex gap-2">
            <Input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={t.hermesDrawer.inputPlaceholder}
            />
            <Button type="submit" disabled={running || !prompt.trim()}>
              <Send className="h-3.5 w-3.5" />
              <span>
                {running ? t.hermesDrawer.runningBtn : t.hermesDrawer.submitBtn}
              </span>
            </Button>
          </div>
        </form>

        {/* Simulated Output History */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {history.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CBD5E1] p-6 text-center text-xs text-[#64748B] space-y-2">
              <p>
                Select an agricultural trade workflow intent above and submit a
                query to inspect the Hermes-to-ERP API boundary.
              </p>
              <p className="font-mono text-[11px] text-[#475569]">
                directDbWriteAllowed: false · REST API mediated
              </p>
            </div>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                  <span className="font-semibold text-[#0F2942]">
                    {item.agentName} · {item.skillInvoked}
                  </span>
                  <span className="font-mono tabular-nums">
                    {new Date(item.timestamp).toLocaleTimeString()}
                  </span>
                </div>

                <p className="whitespace-pre-wrap text-xs text-[#0F172A] leading-relaxed">
                  {item.summary}
                </p>

                <div className="border-t border-[#E2E8F0] pt-2.5 space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#475569]">
                    {t.hermesDrawer.proposedActionsTitle}
                  </div>
                  {item.proposedErpActions.map((act, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#F8FAFC] px-3 py-2 text-[11px]"
                    >
                      <span className="font-medium text-[#0F172A]">
                        {act.actionLabel}
                      </span>
                      <span className="font-mono text-[#0D9488]">
                        {act.targetEndpoint}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
