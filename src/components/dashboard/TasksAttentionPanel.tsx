import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { AttentionTaskItem, Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';
import { EmptyState } from '../ui/states';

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
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{t.dashboard.sections.tasksTitle}</CardTitle>
        <CardDescription>{t.dashboard.sections.tasksSubtitle}</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {tasks.length === 0 ? (
          <EmptyState title={t.topBar.noNotifications} />
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {tasks.map((task) => {
              const title = locale === 'ar' ? task.titleAr : task.title;
              const isHigh = task.priority === 'high';

              return (
                <div key={task.id} className="px-5 py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-[#0F2942]">
                      {task.referenceNumber}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        isHigh ? 'text-[#D97706]' : 'text-[#475569]'
                      }`}
                    >
                      {isHigh ? (
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                      ) : task.status === 'review' ? (
                        <Clock className="h-3 w-3 shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                      )}
                      <span>
                        {task.priority.toUpperCase()} · {task.dueLabel}
                      </span>
                    </span>
                  </div>

                  <p className="text-xs font-medium text-[#0F172A] leading-relaxed">
                    {title}
                  </p>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                    <span>{task.assignedRole}</span>
                    <button
                      type="button"
                      onClick={() => onNavigateModule(task.moduleRef as ModuleId)}
                      className="inline-flex items-center gap-1 font-semibold text-[#0D9488] hover:underline"
                    >
                      <span>{t.dashboard.sections.inspectAction}</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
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
