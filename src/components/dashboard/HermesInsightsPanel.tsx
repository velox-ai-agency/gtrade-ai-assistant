import { AlertTriangle, Bot, Compass, TrendingUp } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { HermesInsightItem, Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';

interface HermesInsightsPanelProps {
  locale: Locale;
  insights: HermesInsightItem[];
  onNavigateModule: (id: ModuleId) => void;
  onOpenHermesWithPrompt: (prompt: string) => void;
}

export function HermesInsightsPanel({
  locale,
  insights,
  onNavigateModule,
  onOpenHermesWithPrompt,
}: HermesInsightsPanelProps) {
  const t = getTranslations(locale);

  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>{t.dashboard.sections.insightsTitle}</CardTitle>
          <Bot className="h-4 w-4 text-[#0D9488] shrink-0" />
        </div>
        <CardDescription>
          {t.dashboard.sections.insightsSubtitle}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="divide-y divide-[#E2E8F0]">
          {insights.map((ins) => (
            <div key={ins.id} className="px-5 py-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[#0F2942] inline-flex items-center gap-1.5">
                  {ins.severity === 'risk' ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" />
                  ) : ins.severity === 'opportunity' ? (
                    <TrendingUp className="h-3.5 w-3.5 text-[#0D9488]" />
                  ) : (
                    <Compass className="h-3.5 w-3.5 text-[#0F2942]" />
                  )}
                  <span>{ins.agentName}</span>
                </span>
                <span className="font-mono text-[#64748B]">Demo Draft</span>
              </div>

              <p className="text-xs font-semibold text-[#0F172A]">
                {ins.title}
              </p>
              <p className="text-xs text-[#475569] leading-relaxed">
                {ins.summary}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    onNavigateModule(ins.targetModuleId as ModuleId)
                  }
                  className="font-semibold text-[#0F2942] hover:underline"
                >
                  {ins.proposedActionLabel}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenHermesWithPrompt(ins.title)}
                  className="font-semibold text-[#0D9488] hover:underline"
                >
                  {t.dashboard.sections.sendToHermes}
                </button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
