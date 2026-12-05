import { Cpu } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { HermesInsightItem, Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';
import { StatusBadge } from '../ui/status-badge';

interface HermesInsightsPanelProps {
  locale: Locale;
  insights: HermesInsightItem[];
  onNavigateModule: (id: ModuleId) => void;
}

export function HermesInsightsPanel({
  locale,
  insights,
  onNavigateModule,
}: HermesInsightsPanelProps) {
  const t = getTranslations(locale);

  return (
    <Card className="h-full overflow-hidden">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>{t.dashboard.sections.insightsTitle}</CardTitle>
          <Cpu className="h-4 w-4 text-[var(--primary)] shrink-0" />
        </div>
        <CardDescription>
          {t.dashboard.sections.insightsSubtitle}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="divide-y divide-[var(--border-subtle)]">
          {insights.map((ins) => (
            <div
              key={ins.id}
              className="bg-[var(--primary-tint)] border-s-2 border-s-[var(--primary)] px-5 py-3.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge
                  status={ins.severity === 'risk' ? 'review' : 'suggestion'}
                  label={ins.agentName.replace(/Hermes\s*/gi, '')}
                />
              </div>

              <p className="type-body font-semibold text-[var(--text-primary)]">
                {ins.title}
              </p>
              <p className="type-caption text-[var(--text-secondary)] leading-relaxed">
                {ins.summary}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    onNavigateModule(ins.targetModuleId as ModuleId)
                  }
                  className="text-[var(--primary)]"
                >
                  {ins.proposedActionLabel}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
