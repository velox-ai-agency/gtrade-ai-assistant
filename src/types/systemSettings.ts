export type AppEnvironmentMode = 'demo' | 'live';

export type LiveAiProvider = 'hermes' | 'custom_llm' | 'gemini';

export type LiveDatabaseTarget = 'local_json' | 'postgres_external';

export interface SystemRuntimeSettings {
  mode: AppEnvironmentMode;
  liveProvider: LiveAiProvider;
  hermesBaseUrl: string;
  hermesRuntimeMode: 'live' | 'stub';
  customLlmBaseUrl: string;
  customLlmModel: string;
  requestTimeoutMs: number;
  databaseTarget: LiveDatabaseTarget;
  updatedAt: string | null;
}

export interface ServerSecretsReadiness {
  hasGeminiApiKey: boolean;
  hasHermesApiKey: boolean;
  hasHermesEnvUrl: boolean;
  hasCustomLlmApiKey: boolean;
  hasCustomLlmEnvUrl: boolean;
  hasDatabaseUrl: boolean;
}

export interface EffectiveRuntimeSummary {
  mode: AppEnvironmentMode;
  activeAiEngine: 'demo_gemini' | LiveAiProvider;
  activeAiLabel: string;
  activeDatabaseEngine: LiveDatabaseTarget;
  activeDatabaseLabel: string;
  sourceOfMode: 'persisted_settings' | 'env_hermes_default' | 'demo_default';
}

export interface SystemRuntimeSettingsPayload {
  settings: SystemRuntimeSettings;
  secretsReadiness: ServerSecretsReadiness;
  effective: EffectiveRuntimeSummary;
}

export interface UpdateSystemRuntimeSettingsInput {
  mode?: AppEnvironmentMode;
  liveProvider?: LiveAiProvider;
  hermesBaseUrl?: string;
  hermesRuntimeMode?: 'live' | 'stub';
  customLlmBaseUrl?: string;
  customLlmModel?: string;
  requestTimeoutMs?: number;
  databaseTarget?: LiveDatabaseTarget;
}
