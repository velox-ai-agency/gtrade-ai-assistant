import { ArrowUpRight } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { AttentionTaskItem, Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';
import { EmptyState } from '../ui/states';
import { StatusBadge } from '../ui/status-badge';

interface TasksAttentionPanelProps {
  locale: Locale;
  tasks: AttentionTaskItem[];
  onNavigateModule: (id: ModuleId) => void;
}

export function TasksAttentionPanel({
  locale,
  tasks,
  onNavigateModule,
}: TasksAttentionPanelProps) {
  const t = getTranslations(locale);

  return (
    <Card className="h-full overflow-hidden">
      <CardHeader>
        <CardTitle>{t.dashboard.sections.tasksTitle}</CardTitle>
        <CardDescription>{t.dashboard.sections.tasksSubtitle}</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {tasks.length === 0 ? (
          <EmptyState title={t.topBar.noNotifications} />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {tasks.map((task) => {
              const title = locale === 'ar' ? task.titleAr : task.title;
              const isHigh = task.priority === 'high';

              return (
                <div key={task.id} className="px-5 py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono type-caption font-semibold text-[var(--text-secondary)] tabular-nums">
                      {task.referenceNumber}
                    </span>
                    <StatusBadge
                      status={
                        isHigh
                          ? 'review'
                          : task.status === 'review'
                            ? 'unknown'
                            : 'verified'
                      }
                      label={`${task.priority.charAt(0).toUpperCase() + task.priority.slice(1)} · ${task.dueLabel}`}
                    />
                  </div>

                  <p className="type-body font-medium text-[var(--text-primary)] leading-relaxed">
                    {title}
                  </p>

                  <div className="flex items-center justify-between gap-2 type-caption text-[var(--text-muted)]">
                    <span>{task.assignedRole}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onNavigateModule(task.moduleRef as ModuleId)}
                      className="text-[var(--primary)]"
                    >
                      <span>{t.dashboard.sections.inspectAction}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
