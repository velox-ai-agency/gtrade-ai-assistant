import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  KeyRound,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  fetchSystemRuntimeSettings,
  saveSystemRuntimeSettings,
  testSystemRuntimeConnection,
} from '../../services/systemSettingsService';
import { Locale } from '../../types/domain';
import { HermesStatusPayload } from '../../types/hermes';
import {
  AppEnvironmentMode,
  LiveAiProvider,
  LiveDatabaseTarget,
  SystemRuntimeSettingsPayload,
} from '../../types/systemSettings';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

interface SystemConfigurationPageProps {
  locale: Locale;
  hermesStatus: HermesStatusPayload | null;
  onStatusUpdated: (nextStatus: HermesStatusPayload) => void;
}

export function SystemConfigurationPage({
  locale,
  hermesStatus,
  onStatusUpdated,
}: SystemConfigurationPageProps) {
  const t = getTranslations(locale);
  const copy = t.systemSettings;

  const [payload, setPayload] = useState<SystemRuntimeSettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [testedStatus, setTestedStatus] = useState<HermesStatusPayload | null>(
    hermesStatus
  );

  // Editable form state (strictly non-secret configuration fields only)
  const [mode, setMode] = useState<AppEnvironmentMode>('demo');
  const [liveProvider, setLiveProvider] = useState<LiveAiProvider>('hermes');
  const [hermesBaseUrl, setHermesBaseUrl] = useState('');
  const [hermesRuntimeMode, setHermesRuntimeMode] = useState<'live' | 'stub'>('live');
  const [customLlmBaseUrl, setCustomLlmBaseUrl] = useState('');
  const [customLlmModel, setCustomLlmModel] = useState('gpt-4o-mini');
  const [requestTimeoutMs, setRequestTimeoutMs] = useState('15000');
  const [databaseTarget, setDatabaseTarget] =
    useState<LiveDatabaseTarget>('local_json');

  const hydrateForm = (next: SystemRuntimeSettingsPayload) => {
    setPayload(next);
    setMode(next.settings.mode);
    setLiveProvider(next.settings.liveProvider);
    setHermesBaseUrl(next.settings.hermesBaseUrl);
    setHermesRuntimeMode(next.settings.hermesRuntimeMode);
    setCustomLlmBaseUrl(next.settings.customLlmBaseUrl);
    setCustomLlmModel(next.settings.customLlmModel);
    setRequestTimeoutMs(String(next.settings.requestTimeoutMs));
    setDatabaseTarget(next.settings.databaseTarget);
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchSystemRuntimeSettings()
      .then((res) => {
        if (!cancelled) {
          hydrateForm(res);
          setErrorMsg(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Unable to load system runtime configuration.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (hermesStatus) {
      setTestedStatus(hermesStatus);
    }
  }, [hermesStatus]);

  const handleSave = async (overrideMode?: AppEnvironmentMode) => {
    setSaving(true);
    setErrorMsg(null);
    setSavedNotice(null);
    const targetMode = overrideMode ?? mode;
    if (overrideMode) {
      setMode(overrideMode);
    }
    try {
      const parsedTimeout = Number(requestTimeoutMs);
      const res = await saveSystemRuntimeSettings({
        mode: targetMode,
        liveProvider,
        hermesBaseUrl,
        hermesRuntimeMode,
        customLlmBaseUrl,
        customLlmModel,
        requestTimeoutMs: Number.isFinite(parsedTimeout) ? parsedTimeout : 15000,
        databaseTarget: targetMode === 'demo' ? 'local_json' : databaseTarget,
      });
      hydrateForm(res);
      setTestedStatus(res.status);
      onStatusUpdated(res.status);
      setSavedNotice(copy.savedNotice);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save runtime settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setErrorMsg(null);
    try {
      const res = await testSystemRuntimeConnection();
      hydrateForm(res.runtime);
      setTestedStatus(res.status);
      onStatusUpdated(res.status);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Connection test failed.'
      );
    } finally {
      setTesting(false);
    }
  };

  const activeStatus = testedStatus ?? hermesStatus;
  const isHealthy = Boolean(activeStatus?.reachable && activeStatus?.status === 'reachable');

  return (
    <div className="space-y-6" data-testid="system-configuration-page">
      {/* Header & Action Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0D9488]">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{t.modules.system_configuration.title}</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">
            {copy.pageTitle}
          </h1>
          <p className="max-w-3xl text-sm text-[#475569] leading-relaxed">
            {copy.pageSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleTestConnection()}
            disabled={loading || testing || saving}
            data-testid="test-runtime-connection-btn"
          >
            <RefreshCw className={`h-4 w-4 ${testing ? 'animate-spin' : ''}`} />
            <span>{testing ? copy.testingButton : copy.testConnectionButton}</span>
          </Button>
          <Button
            type="button"
            variant="default"
            onClick={() => void handleSave()}
            disabled={loading || saving || testing}
            data-testid="save-runtime-settings-btn"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? copy.savingButton : copy.saveButton}</span>
          </Button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div
          role="alert"
          data-testid="settings-error-banner"
          className="flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          data-testid="settings-saved-banner"
          className="flex items-center gap-2.5 rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-4 py-3 text-xs font-medium text-[#0F766E]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Active Runtime Summary Strip */}
      {payload && (
        <div
          data-testid="effective-runtime-summary"
          className="grid grid-cols-1 gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="space-y-1">
            <div className="text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
              {copy.effectiveModeLabel}
            </div>
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
              <span
                className={`inline-block h-2.5 w-2.5 rounded-full ${
                  payload.effective.mode === 'demo'
                    ? 'bg-[#0D9488]'
                    : 'bg-[#0F2942]'
                }`}
              />
              <span>
                {payload.effective.mode === 'demo'
                  ? copy.activeBannerDemo
                  : copy.activeBannerLive}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
              {copy.effectiveAiLabel}
            </div>
            <div className="text-sm font-semibold text-[#0F172A]">
              {payload.effective.activeAiLabel}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
              {copy.effectiveDbLabel}
            </div>
            <div className="text-sm font-semibold text-[#0F172A]">
              {payload.effective.activeDatabaseLabel}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
              {copy.lastUpdatedLabel}
            </div>
            <div
              className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                isHealthy ? 'text-[#0D9488]' : 'text-[#B45309]'
              }`}
              data-testid="runtime-connection-health"
            >
              {isHealthy ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>
                {isHealthy ? copy.connectionHealthy : copy.connectionWarning}
              </span>
            </div>
            {activeStatus?.userMessage && (
              <p className="text-[11px] text-[#64748B]">
                {activeStatus.adminMessage || activeStatus.userMessage}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Demo / Live Mode Selector */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            {copy.modeSectionTitle}
          </h2>
          <p className="text-xs text-[#64748B]">{copy.modeSectionSubtitle}</p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Demo Mode Card */}
          <div
            data-testid="mode-card-demo"
            className={`rounded-xl border p-5 transition-colors space-y-3 ${
              mode === 'demo'
                ? 'border-[#0D9488] bg-[#F0FDFA]/50'
                : 'border-[#E2E8F0] bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0D9488]/10 text-[#0D9488]">
                  <Cpu className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    {copy.demoCardTitle}
                  </h3>
                </div>
              </div>
              {mode === 'demo' && (
                <span className="rounded-md bg-[#0D9488] px-2 py-0.5 text-[11px] font-semibold text-white">
                  {copy.selectedBadge}
                </span>
              )}
            </div>

            <p className="text-xs text-[#475569] leading-relaxed">
              {copy.demoCardDesc}
            </p>

            <div className="pt-1">
              <Button
                type="button"
                variant={mode === 'demo' ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => void handleSave('demo')}
                disabled={saving}
                data-testid="activate-demo-mode-btn"
              >
                {copy.selectDemoButton}
              </Button>
            </div>
          </div>

          {/* Live Mode Card */}
          <div
            data-testid="mode-card-live"
            className={`rounded-xl border p-5 transition-colors space-y-3 ${
              mode === 'live'
                ? 'border-[#0F2942] bg-[#F8FAFC]'
                : 'border-[#E2E8F0] bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F2942]/10 text-[#0F2942]">
                  <Server className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    {copy.liveCardTitle}
                  </h3>
                </div>
              </div>
              {mode === 'live' && (
                <span className="rounded-md bg-[#0F2942] px-2 py-0.5 text-[11px] font-semibold text-white">
                  {copy.selectedBadge}
                </span>
              )}
            </div>

            <p className="text-xs text-[#475569] leading-relaxed">
              {copy.liveCardDesc}
            </p>

            <div className="pt-1">
              <Button
                type="button"
                variant={mode === 'live' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setMode('live')}
                disabled={saving}
                data-testid="select-live-mode-btn"
              >
                {copy.selectLiveButton}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Configuration Grid: Demo Details vs Live Form */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Mode-specific configuration */}
        <div className="lg:col-span-7 space-y-6">
          {mode === 'demo' ? (
            <section
              data-testid="demo-mode-panel"
              className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4"
            >
              <div className="space-y-1">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  {copy.demoPanelTitle}
                </h2>
                <p className="text-xs text-[#64748B]">{copy.demoPanelSubtitle}</p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F2942]">
                    <Bot className="h-4 w-4 text-[#0D9488]" />
                    <span>{copy.demoAiEngineLabel}</span>
                  </div>
                  <div className="text-sm font-bold text-[#0F172A]">
                    {copy.demoAiEngineValue}
                  </div>
                </div>

                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F2942]">
                    <Database className="h-4 w-4 text-[#0D9488]" />
                    <span>{copy.demoDatabaseLabel}</span>
                  </div>
                  <div className="text-sm font-bold text-[#0F172A]">
                    {copy.demoDatabaseValue}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[#E2E8F0] bg-[#F0FDFA] p-3.5 text-xs text-[#0F2942] leading-relaxed">
                {copy.demoCapabilitiesNote}
              </div>
            </section>
          ) : (
            <section
              data-testid="live-mode-panel"
              className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5"
            >
              <div className="space-y-1">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  {copy.livePanelTitle}
                </h2>
                <p className="text-xs text-[#64748B]">{copy.livePanelSubtitle}</p>
              </div>

              {/* Live AI Provider Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#0F172A]">
                  {copy.liveProviderLabel}
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {(
                    [
                      {
                        id: 'hermes',
                        title: copy.providerHermesTitle,
                        desc: copy.providerHermesDesc,
                      },
                      {
                        id: 'custom_llm',
                        title: copy.providerCustomLlmTitle,
                        desc: copy.providerCustomLlmDesc,
                      },
                      {
                        id: 'gemini',
                        title: copy.providerGeminiTitle,
                        desc: copy.providerGeminiDesc,
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`live-provider-${opt.id}`}
                      onClick={() => setLiveProvider(opt.id)}
                      className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-start transition-colors ${
                        liveProvider === opt.id
                          ? 'border-[#0F2942] bg-[#F8FAFC]'
                          : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span className="text-xs font-bold text-[#0F172A]">
                        {opt.title}
                      </span>
                      <span className="text-[11px] text-[#64748B] leading-snug">
                        {opt.desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Provider-Specific Non-Secret Inputs */}
              {liveProvider === 'hermes' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label
                      htmlFor="hermes-base-url"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      {copy.hermesBaseUrlLabel}
                    </label>
                    <Input
                      id="hermes-base-url"
                      type="url"
                      value={hermesBaseUrl}
                      onChange={(e) => setHermesBaseUrl(e.target.value)}
                      placeholder={copy.hermesBaseUrlPlaceholder}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="hermes-runtime-mode"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      {copy.hermesRuntimeModeLabel}
                    </label>
                    <Select
                      id="hermes-runtime-mode"
                      value={hermesRuntimeMode}
                      onChange={(e) =>
                        setHermesRuntimeMode(
                          e.target.value === 'stub' ? 'stub' : 'live'
                        )
                      }
                    >
                      <option value="live">{copy.hermesRuntimeLive}</option>
                      <option value="stub">{copy.hermesRuntimeStub}</option>
                    </Select>
                  </div>
                </div>
              )}

              {liveProvider === 'custom_llm' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label
                      htmlFor="custom-llm-base-url"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      {copy.customLlmBaseUrlLabel}
                    </label>
                    <Input
                      id="custom-llm-base-url"
                      type="url"
                      value={customLlmBaseUrl}
                      onChange={(e) => setCustomLlmBaseUrl(e.target.value)}
                      placeholder={copy.customLlmBaseUrlPlaceholder}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="custom-llm-model"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      {copy.customLlmModelLabel}
                    </label>
                    <Input
                      id="custom-llm-model"
                      type="text"
                      value={customLlmModel}
                      onChange={(e) => setCustomLlmModel(e.target.value)}
                      placeholder={copy.customLlmModelPlaceholder}
                    />
                  </div>
                </div>
              )}

              {/* Common Live Timeout & Database Target */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-1 border-t border-[#E2E8F0]">
                <div className="space-y-1.5">
                  <label
                    htmlFor="runtime-timeout-ms"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    {copy.requestTimeoutLabel}
                  </label>
                  <Input
                    id="runtime-timeout-ms"
                    type="number"
                    min={2000}
                    max={120000}
                    step={1000}
                    value={requestTimeoutMs}
                    onChange={(e) => setRequestTimeoutMs(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="live-database-target"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    {copy.databaseTargetLabel}
                  </label>
                  <Select
                    id="live-database-target"
                    value={databaseTarget}
                    onChange={(e) =>
                      setDatabaseTarget(
                        e.target.value === 'postgres_external'
                          ? 'postgres_external'
                          : 'local_json'
                      )
                    }
                  >
                    <option value="local_json">{copy.dbLocalJson}</option>
                    <option value="postgres_external">
                      {copy.dbPostgresExternal}
                    </option>
                  </Select>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right: Read-only Server Environment Readiness (NEVER accepts or shows keys) */}
        <div className="lg:col-span-5">
          <section
            data-testid="server-secrets-readiness-panel"
            className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4"
          >
            <div className="flex items-start gap-2.5">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2942]" />
              <div className="space-y-1">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  {copy.secretsPanelTitle}
                </h2>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  {copy.secretsPanelNote}
                </p>
              </div>
            </div>

            {payload && (
              <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
                {[
                  {
                    label: copy.secretGeminiLabel,
                    present: payload.secretsReadiness.hasGeminiApiKey,
                  },
                  {
                    label: copy.secretHermesUrlLabel,
                    present: payload.secretsReadiness.hasHermesEnvUrl,
                  },
                  {
                    label: copy.secretHermesKeyLabel,
                    present: payload.secretsReadiness.hasHermesApiKey,
                  },
                  {
                    label: copy.secretCustomLlmUrlLabel,
                    present: payload.secretsReadiness.hasCustomLlmEnvUrl,
                  },
                  {
                    label: copy.secretCustomLlmKeyLabel,
                    present: payload.secretsReadiness.hasCustomLlmApiKey,
                  },
                  {
                    label: copy.secretDatabaseUrlLabel,
                    present: payload.secretsReadiness.hasDatabaseUrl,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <span className="font-medium text-[#334155]">
                      {item.label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
                        item.present ? 'text-[#0D9488]' : 'text-[#64748B]'
                      }`}
                    >
                      {item.present ? (
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      ) : null}
                      <span>
                        {item.present ? copy.secretConfigured : copy.secretMissing}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-1 text-[11px] text-[#64748B]">
              {payload?.settings.updatedAt
                ? `${copy.lastUpdatedLabel}: ${new Date(
                    payload.settings.updatedAt
                  ).toLocaleString()}`
                : copy.neverSavedLabel}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
