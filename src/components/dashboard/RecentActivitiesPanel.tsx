import { getTranslations } from '../../i18n';
import { ActivityAuditEntry, Locale } from '../../types/domain';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';
import { EmptyState } from '../ui/states';

interface RecentActivitiesPanelProps {
  locale: Locale;
  activities: ActivityAuditEntry[];
}

export function RecentActivitiesPanel({
  locale,
  activities,
}: RecentActivitiesPanelProps) {
  const t = getTranslations(locale);

  const actorSourceLabel = (type: ActivityAuditEntry['actorType']) => {
    if (type === 'hermes_draft') return 'Backend Draft';
    if (type === 'n8n_trigger') return 'n8n Event';
    return 'ERP User';
  };

  return (
    <Card className="h-full overflow-hidden">
      <CardHeader>
        <CardTitle>{t.dashboard.sections.activitiesTitle}</CardTitle>
        <CardDescription>
          {t.dashboard.sections.activitiesSubtitle}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {activities.length === 0 ? (
          <EmptyState title="No recent activities recorded for the selected branch filter." />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {activities.map((entry) => (
              <div key={entry.id} className="px-5 py-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 type-caption text-[var(--text-muted)]">
                  <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                    {entry.documentNumber} · {actorSourceLabel(entry.actorType)}
                  </span>
                  <span className="font-mono tabular-nums">
                    {new Date(entry.timestampIso).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <p className="type-body text-[var(--text-primary)] leading-relaxed">
                  {locale === 'ar' ? entry.actionTextAr : entry.actionText}
                </p>

                <div className="type-caption text-[var(--text-muted)]">
                  {entry.actorName} · {entry.moduleLabel}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
