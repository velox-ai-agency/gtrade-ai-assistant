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

interface ModulePlaceholderPageProps {
  locale: Locale;
  module: ModuleDefinition;
  onReturnDashboard: () => void;
  onAskHermes: (prompt: string) => void;
}

export function ModulePlaceholderPage({
  locale,
  module,
  onReturnDashboard,
  onAskHermes,
}: ModulePlaceholderPageProps) {
  const t = getTranslations(locale);
  const copy = t.modules[module.id];
  const sectionLabel = t.navSections[module.sectionId];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E2E8F0] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
            <span className="font-semibold text-[#0F2942]">{sectionLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[#D97706]">
              {t.placeholder.statusLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.placeholder.phasePrefix}: {module.phaseHint}
            </span>
          </div>
          <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
            {copy.title}
          </h1>
          <p className="mt-1 text-xs text-[#64748B] max-w-2xl">
            {copy.shortDesc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={onReturnDashboard}>
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            <span>{t.placeholder.returnToDashboard}</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              onAskHermes(
                `Explain the planned API contracts and agent workflow for ${copy.title}.`
              )
            }
          >
            <Bot className="h-3.5 w-3.5" />
            <span>{t.placeholder.askHermesAboutModule}</span>
          </Button>
        </div>
      </div>

      {/* Module Technical Blueprint */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0F2942]" />
              <CardTitle>{t.placeholder.erpResponsibilitiesTitle}</CardTitle>
            </div>
            <CardDescription>{t.placeholder.noDirectDbNote}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <ul className="list-disc ps-4 space-y-1.5 text-[#0F172A]">
              {module.erpResponsibilities.map((item, idx) => (
                <li key={idx} className="leading-relaxed">
                  {item}
                </li>
              ))}
            </ul>

            {module.supportedFulfillmentModes && (
              <div className="border-t border-[#E2E8F0] pt-3">
                <div className="font-semibold text-[#475569] mb-1">
                  {t.placeholder.fulfillmentTitle}
                </div>
                <div className="text-[#0F172A]">
                  {module.supportedFulfillmentModes.join(' · ')}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-3 sm:grid-cols-2">
              <div>
                <div className="flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                  <Lock className="h-3 w-3" />
                  <span>{t.placeholder.permissionLabel}</span>
                </div>
                <div className="mt-0.5 font-mono text-[11px] font-semibold text-[#0F172A]">
                  {module.requiredPermission}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[#64748B]">
                  {t.placeholder.routeLabel}
                </div>
                <div className="mt-0.5 font-mono text-[11px] font-semibold text-[#0D9488]">
                  {module.routePath}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#0D9488]" />
              <CardTitle>{t.placeholder.plannedSchemaTitle}</CardTitle>
            </div>
            <CardDescription>
              PostgreSQL multi-tenant schema entities scoped by tenant_id, company_id, and branch_id.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5 text-xs">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {module.plannedEntities.map((table) => (
                <div
                  key={table}
                  className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono text-[11px] font-medium text-[#0F172A]"
                >
                  public.{table}
                </div>
              ))}
            </div>

            <div className="border-t border-[#E2E8F0] pt-3 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-[#0F2942]">
                <Bot className="h-3.5 w-3.5 text-[#0D9488]" />
                <span>{t.placeholder.hermesTouchpointsTitle}</span>
              </div>
              <ul className="list-disc ps-4 space-y-1 text-[#475569]">
                {module.hermesAgentTouchpoints.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[#E2E8F0] pt-3 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-[#0F2942]">
                <Workflow className="h-3.5 w-3.5 text-[#0F2942]" />
                <span>{t.placeholder.n8nTitle}</span>
              </div>
              <ul className="list-disc ps-4 space-y-1 text-[#475569]">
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
