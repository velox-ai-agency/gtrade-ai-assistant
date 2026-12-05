import { ArrowLeft, Bot, Database, Lock, ShieldCheck, Workflow } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { Locale } from '../../types/domain';
import { ModuleDefinition } from '../../types/navigation';
import { Button } from '../ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';
import { StatusBadge } from '../ui/status-badge';

interface ModulePlaceholderPageProps {
  locale: Locale;
  module: ModuleDefinition;
  onReturnDashboard: () => void;
}

export function ModulePlaceholderPage({
  locale,
  module,
  onReturnDashboard,
}: ModulePlaceholderPageProps) {
  const t = getTranslations(locale);
  const copy = t.modules[module.id];
  const sectionLabel = t.navSections[module.sectionId];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 type-caption">
            <span className="font-semibold text-[var(--text-primary)]">{sectionLabel}</span>
            <span aria-hidden="true">·</span>
            <StatusBadge status="review" label={t.placeholder.statusLabel} showIcon={false} />
            <span aria-hidden="true">·</span>
            <span>
              {t.placeholder.phasePrefix}: {module.phaseHint}
            </span>
          </div>
          <h1 className="mt-1 type-page-title">{copy.title}</h1>
          <p className="mt-1 type-caption max-w-2xl">{copy.shortDesc}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onReturnDashboard}>
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            <span>{t.placeholder.returnToDashboard}</span>
          </Button>
        </div>
      </div>

      {/* Module Technical Blueprint */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--primary)]" />
              <CardTitle>{t.placeholder.erpResponsibilitiesTitle}</CardTitle>
            </div>
            <CardDescription>{t.placeholder.noDirectDbNote}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 type-body">
            <ul className="list-disc ps-4 space-y-1.5 text-[var(--text-secondary)]">
              {module.erpResponsibilities.map((item, idx) => (
                <li key={idx} className="leading-relaxed">
                  {item}
                </li>
              ))}
            </ul>

            {module.supportedFulfillmentModes && (
              <div className="border-t border-[var(--border-subtle)] pt-3">
                <div className="type-caption font-semibold text-[var(--text-secondary)] mb-1">
                  {t.placeholder.fulfillmentTitle}
                </div>
                <div className="text-[var(--text-primary)]">
                  {module.supportedFulfillmentModes.join(' · ')}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-2">
              <div>
                <div className="flex items-center gap-1 type-caption">
                  <Lock className="h-3 w-3" />
                  <span>{t.placeholder.permissionLabel}</span>
                </div>
                <div className="mt-0.5 font-mono type-caption font-semibold text-[var(--text-primary)]">
                  {module.requiredPermission}
                </div>
              </div>
              <div>
                <div className="type-caption">{t.placeholder.routeLabel}</div>
                <div className="mt-0.5 font-mono type-caption font-semibold text-[var(--primary)]">
                  {module.routePath}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[var(--primary)]" />
              <CardTitle>{t.placeholder.plannedSchemaTitle}</CardTitle>
            </div>
            <CardDescription>
              PostgreSQL multi-tenant schema entities scoped by tenant_id, company_id, and branch_id.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5 type-body">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {module.plannedEntities.map((table) => (
                <div
                  key={table}
                  className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3 py-2 font-mono type-caption font-medium text-[var(--text-primary)]"
                >
                  public.{table}
                </div>
              ))}
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
              <div className="flex items-center gap-1.5 type-caption font-semibold text-[var(--text-primary)]">
                <Bot className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>{t.placeholder.hermesTouchpointsTitle}</span>
              </div>
              <ul className="list-disc ps-4 space-y-1 type-caption text-[var(--text-secondary)]">
                {module.hermesAgentTouchpoints.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
              <div className="flex items-center gap-1.5 type-caption font-semibold text-[var(--text-primary)]">
                <Workflow className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>{t.placeholder.n8nTitle}</span>
              </div>
              <ul className="list-disc ps-4 space-y-1 type-caption text-[var(--text-secondary)]">
                {module.n8nAutomations.map((auto, idx) => (
                  <li key={idx}>{auto}</li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
