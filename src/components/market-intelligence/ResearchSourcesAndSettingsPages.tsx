import { CheckCircle2, Cpu, Database, SlidersHorizontal, Unplug } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getTranslations } from '../../i18n';
import { companyFetch } from '../../services/companyContext';
import { MarketIntelligenceState } from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { MarketSettingsState } from '../../types/marketIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { MarketModuleShell } from './MarketModuleShell';

export function ResearchSourcesPage({
  locale,
  state,
  onNavigate,
}: {
  locale: Locale;
  state: MarketIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
}) {
  const t = getTranslations(locale);

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_sources"
      title={t.modules.mi_sources.title}
      subtitle={t.modules.mi_sources.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {state.sources.map((src) => (
          <Card key={src.id}>
            <CardHeader className="py-3.5">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-xs font-bold">
                  <Database className="h-4 w-4 text-[#0D9488]" />
                  <span>{src.name}</span>
                </CardTitle>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                  {src.integrationConnected ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                      <span>Connected</span>
                    </>
                  ) : (
                    <>
                      <Unplug className="h-3.5 w-3.5 text-[#D97706]" />
                      <span>Disconnected (Demo Snapshot)</span>
                    </>
                  )}
                </span>
              </div>
              <CardDescription>
                {src.coverageRegion} · {src.updateFrequency} · Reliability: {src.reliabilityRating}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-0 text-xs text-[#334155]">
              {src.urlOrNote}
            </CardContent>
          </Card>
        ))}
      </div>
    </MarketModuleShell>
  );
}

export function MarketSettingsPage({
  locale,
  state,
  onNavigate,
  onUpdateSettings,
}: {
  locale: Locale;
  state: MarketIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onUpdateSettings: (patch: Partial<MarketSettingsState>) => void;
}) {
  const t = getTranslations(locale);
  const [backendStatus, setBackendStatus] = useState<{
    checked: boolean;
    engineActive: boolean;
    llmConfigured: boolean;
    skillsCount: number;
  }>({ checked: false, engineActive: false, llmConfigured: false, skillsCount: 0 });

  useEffect(() => {
    let active = true;
    Promise.all([
      companyFetch('/api/health').then((r) => r.json()).catch(() => null),
      companyFetch('/api/intelligence/skills').then((r) => r.json()).catch(() => null),
    ]).then(([health, skills]) => {
      if (!active) return;
      setBackendStatus({
        checked: true,
        engineActive: Boolean(health?.capabilities?.hermesBackendEngine),
        llmConfigured: Boolean(health?.capabilities?.hermesLlmConfigured),
        skillsCount: Array.isArray(skills?.skills) ? skills.skills.length : 0,
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const originCandidates = [
    { id: 'cty-eg', name: 'Egypt' },
    { id: 'cty-ma', name: 'Morocco' },
    { id: 'cty-es', name: 'Spain' },
    { id: 'cty-tr', name: 'Turkey' },
    { id: 'cty-za', name: 'South Africa' },
  ];

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_settings"
      title={t.modules.mi_settings.title}
      subtitle={t.modules.mi_settings.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="py-3.5">
            <CardTitle className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#0D9488]" />
              <span>Export Origin, HS Policy & Scoring Rules</span>
            </CardTitle>
            <CardDescription>
              Configurable for exporters operating from any country (Egypt preloaded as demonstration origin).
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-0 space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium text-[#334155]">
                Configured Base Exporting Origin Country
              </label>
              <Select
                value={state.settings.defaultExportOriginName}
                onChange={(e) => {
                  const chosen = originCandidates.find((o) => o.name === e.target.value);
                  onUpdateSettings({
                    defaultExportOriginCountryId: chosen?.id ?? 'cty-custom',
                    defaultExportOriginName: e.target.value,
                  });
                }}
              >
                {originCandidates.map((o) => (
                  <option key={o.id} value={o.name}>
                    {o.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <label className="font-medium text-[#334155]">Default HS Schedule Version</label>
              <Select
                value={state.settings.defaultHsScheduleVersion}
                onChange={(e) =>
                  onUpdateSettings({ defaultHsScheduleVersion: e.target.value })
                }
              >
                <option value="HS 2022">HS 2022</option>
                <option value="EU CN 2026">EU CN 2026</option>
                <option value="GCC Unified Tariff">GCC Unified Tariff</option>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-medium text-[#334155]">Min Completeness for Tier A (%)</label>
                <Input
                  type="number"
                  min={50}
                  max={100}
                  value={state.settings.minimumCompletenessForTierAPct}
                  onChange={(e) =>
                    onUpdateSettings({
                      minimumCompletenessForTierAPct: Math.max(
                        50,
                        Math.min(100, Number(e.target.value) || 80)
                      ),
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium text-[#334155]">Regulation Review Cycle (Days)</label>
                <Input
                  type="number"
                  min={30}
                  max={365}
                  value={state.settings.regulationReviewCycleDays}
                  onChange={(e) =>
                    onUpdateSettings({
                      regulationReviewCycleDays: Math.max(
                        30,
                        Math.min(365, Number(e.target.value) || 90)
                      ),
                    })
                  }
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0]">
              <span className="font-medium text-[#334155]">
                Block Preferential Tariffs Until 3-Check Verified
              </span>
              <Button
                variant={state.settings.requireFullVerificationForPreferentialTariffs ? 'default' : 'outline'}
                size="sm"
                onClick={() =>
                  onUpdateSettings({
                    requireFullVerificationForPreferentialTariffs:
                      !state.settings.requireFullVerificationForPreferentialTariffs,
                  })
                }
              >
                <span>
                  {state.settings.requireFullVerificationForPreferentialTariffs
                    ? 'Enforced'
                    : 'Advisory Only'}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="py-3.5">
            <CardTitle className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#0D9488]" />
              <span>Backend Market Intelligence LLM Engine (Server-Side)</span>
            </CardTitle>
            <CardDescription>
              Runs strictly on the Node.js Express backend via Hermes API Server; never called directly from the browser.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-0 space-y-2.5 text-xs">
            <div className="flex justify-between border-b border-[#F1F5F9] py-2">
              <span className="text-[#64748B]">Server Endpoint:</span>
              <span className="font-mono font-semibold text-[#0F172A]">
                POST /api/intelligence/market-analyze
              </span>
            </div>
            <div className="flex justify-between border-b border-[#F1F5F9] py-2">
              <span className="text-[#64748B]">Backend Engine Mounted:</span>
              <span className="font-semibold text-[#065F46]">
                {backendStatus.checked ? (backendStatus.engineActive ? 'Active' : 'Offline') : 'Checking...'}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#F1F5F9] py-2">
              <span className="text-[#64748B]">Server LLM Key Configured:</span>
              <span className="font-semibold text-[#0F2942]">
                {backendStatus.checked
                  ? backendStatus.llmConfigured
                    ? 'Configured (Server-Only)'
                    : 'Not Configured (Server Env Required)'
                  : 'Checking...'}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#64748B]">Registered Backend Market Skills:</span>
              <span className="font-semibold tabular-nums text-[#0F172A]">
                {backendStatus.skillsCount || 12} skills
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </MarketModuleShell>
  );
}
