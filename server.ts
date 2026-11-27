import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  approveStagedEdit,
  cancelStagedEdit,
  confirmCompanyProfile,
  createEmptyCompanyDraft,
  deleteCompanyProfile,
  readCompanyProfilesStore,
  selectActiveCompanyProfile,
  StagedEditPatchInput,
  UpdateCompanyDraftInput,
  updateCompanyProfileDraft,
  upsertStagedEdit,
} from './server/companyProfilesStore';
import {
  createBuyerInquiry,
  CreateBuyerInquiryInput,
  deleteBuyerInquiry,
  readInquiriesStore,
} from './server/inquiriesStore';
import { extractBuyerInquiryFromEmail } from './server/inquiryExtractor';
import {
  BACKEND_MARKET_INTELLIGENCE_SKILLS,
  MarketIntelligenceRunRequest,
  runBackendHermesMarketAgent,
} from './server/hermesEngine';
import {
  callHermesBackend,
  checkHermesHealthAndCapabilities,
  verifyHermesRuntimeControls,
} from './server/hermesClient';
import {
  buildScopedContextPacket,
  formatContextPacketForPrompt,
} from './server/contextPacketBuilder';
import {
  appendConversationTurn,
  readConversationForRecord,
} from './server/assistantConversationStore';
import {
  AssistantConversationMessage,
  DataClassificationMode,
  ScopedRecordType,
  ScopedTaskType,
} from './src/types/hermes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req: Request, res: Response) => {
    const hermes = await checkHermesHealthAndCapabilities();
    res.json({
      ok: true,
      service: 'smart-ai-trader-backend',
      mode: 'test-prototype-local-json',
      capabilities: {
        postgresqlConnected: false,
        authenticationConnected: false,
        hermesBackendEngine: true,
        hermesConfigured: hermes.configured,
        hermesReachable: hermes.reachable,
        hermesStatus: hermes.status,
        hermesRuntimeKind: hermes.runtimeKind,
        hermesCapabilities: hermes.capabilities,
        hermesControlsVerified: hermes.controlsVerification.verified,
        companyDraftPersistenceConnected: true,
        n8nConnected: false,
      },
      message:
        'Single-user TEST prototype backend active. Hermes AI runs strictly from the server.',
    });
  });

  // US-0.1: Backend-only Hermes status, capabilities, and runtime controls verification (never exposes URL or key)
  app.get('/api/hermes/status', async (_req: Request, res: Response) => {
    try {
      const status = await checkHermesHealthAndCapabilities();
      res.json(status);
    } catch (err) {
      res.status(500).json({
        error: 'HERMES_STATUS_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to check Hermes connection status.',
      });
    }
  });

  app.post('/api/hermes/verify-controls', async (_req: Request, res: Response) => {
    try {
      const updated = await verifyHermesRuntimeControls();
      res.json(updated);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 503).json({
        error: errObj.code ?? 'HERMES_VERIFY_ERROR',
        message:
          errObj.message || 'Unable to verify Hermes runtime tool controls.',
      });
    }
  });

  app.get('/api/hermes/assistant/history', async (req: Request, res: Response) => {
    try {
      const recordTypeRaw = String(req.query.recordType ?? 'workspace');
      const recordType: ScopedRecordType =
        recordTypeRaw === 'company_profile' ||
        recordTypeRaw === 'buyer_inquiry' ||
        recordTypeRaw === 'quotation'
          ? recordTypeRaw
          : 'workspace';
      const recordId =
        typeof req.query.recordId === 'string' && req.query.recordId.trim()
          ? req.query.recordId.trim()
          : 'default';

      const messages = await readConversationForRecord(recordType, recordId);
      res.json({ recordType, recordId, messages });
    } catch (err) {
      res.status(500).json({
        error: 'HISTORY_READ_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load assistant conversation history.',
      });
    }
  });

  app.post('/api/hermes/assistant/ask', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        message?: string;
        screenName?: string;
        dataScope?: DataClassificationMode;
        recordType?: ScopedRecordType;
        recordId?: string;
        taskType?: ScopedTaskType;
        exporterProfileId?: string | null;
        openDraftSnapshot?: Record<string, unknown> | null;
      };
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Please enter a question for the assistant.',
        });
        return;
      }
      const dataScope: DataClassificationMode =
        body.dataScope === 'real_data' ? 'real_data' : 'test_data';
      const screenName =
        typeof body.screenName === 'string' && body.screenName.trim()
          ? body.screenName.trim()
          : 'Workspace';
      const recordType: ScopedRecordType =
        body.recordType === 'company_profile' ||
        body.recordType === 'buyer_inquiry' ||
        body.recordType === 'quotation'
          ? body.recordType
          : 'workspace';
      const recordId =
        typeof body.recordId === 'string' && body.recordId.trim()
          ? body.recordId.trim()
          : 'default';
      const taskType: ScopedTaskType =
        body.taskType === 'profile_start' ||
        body.taskType === 'profile_review' ||
        body.taskType === 'inquiry_extract' ||
        body.taskType === 'inquiry_assist' ||
        body.taskType === 'quote_assist'
          ? body.taskType
          : recordType === 'buyer_inquiry'
            ? 'inquiry_assist'
            : recordType === 'company_profile'
              ? 'profile_start'
              : 'workspace_assist';

      // Build authoritative backend scoped packet (blocks draft profile on quote/inquiry tasks; excludes all other records & keys)
      const packet = await buildScopedContextPacket({
        screenName,
        recordType,
        recordId,
        taskType,
        exporterProfileId: body.exporterProfileId,
        userMessage: message,
        openDraftSnapshot: body.openDraftSnapshot ?? null,
      });

      // Load ONLY prior turns for this exact recordType + recordId
      const priorTurns = await readConversationForRecord(
        packet.openRecord?.recordType ?? recordType,
        packet.openRecord?.recordId ?? recordId
      );
      const recentTurns = priorTurns.slice(-6);
      const historyBlock =
        recentTurns.length > 0
          ? [
              '',
              'PRIOR_RECORD_CONVERSATION (this record only):',
              ...recentTurns.map(
                (t) => `User: ${t.question}\nAssistant: ${t.reply}`
              ),
            ].join('\n')
          : '';

      const result = await callHermesBackend({
        feature: 'run_submission',
        dataScope,
        systemPrompt:
          'You are the side assistant inside Smart AI Trader (single-user export prototype). Answer strictly using ONLY the SCOPED_CONTEXT_PACKET provided by the backend. Never invent missing fields, prices, or records. Your output is always an AI suggestion.',
        userPrompt: `${formatContextPacketForPrompt(packet)}${historyBlock}\n\nUser question: ${message}`,
        sessionId: packet.sessionId,
      });

      const savedMessage: AssistantConversationMessage = {
        id: result.operationId,
        recordType: packet.openRecord?.recordType ?? recordType,
        recordId: packet.openRecord?.recordId ?? recordId,
        taskType: packet.taskType,
        sessionId: packet.sessionId,
        scopeLabel: packet.scopeLabel,
        question: message,
        reply: result.text || 'No response text returned from Hermes.',
        label: 'AI suggestion',
        createdAt: new Date().toISOString(),
      };
      await appendConversationTurn(savedMessage);

      res.json({
        ok: true,
        label: 'AI suggestion',
        reply: savedMessage.reply,
        operationId: result.operationId,
        idempotencyKey: result.idempotencyKey,
        runId: result.runId,
        runtimeKind: result.runtimeKind,
        dataScope,
        scopeLabel: packet.scopeLabel,
        sessionId: packet.sessionId,
        message: savedMessage,
      });
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 503).json({
        error: errObj.code ?? 'HERMES_ASSISTANT_ERROR',
        message: errObj.message || 'AI is unavailable right now',
      });
    }
  });

  // US-0.2: Screen intelligence endpoint sharing the exact same buildScopedContextPacket builder
  app.post('/api/hermes/screen-hint', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        screenName?: string;
        dataScope?: DataClassificationMode;
        recordType?: ScopedRecordType;
        recordId?: string;
        taskType?: ScopedTaskType;
        exporterProfileId?: string | null;
        openDraftSnapshot?: Record<string, unknown> | null;
        prompt?: string;
      };
      const dataScope: DataClassificationMode =
        body.dataScope === 'real_data' ? 'real_data' : 'test_data';
      const screenName =
        typeof body.screenName === 'string' && body.screenName.trim()
          ? body.screenName.trim()
          : 'Workspace';
      const recordType: ScopedRecordType =
        body.recordType === 'company_profile' ||
        body.recordType === 'buyer_inquiry' ||
        body.recordType === 'quotation'
          ? body.recordType
          : 'workspace';
      const recordId =
        typeof body.recordId === 'string' && body.recordId.trim()
          ? body.recordId.trim()
          : 'default';
      const taskType: ScopedTaskType =
        body.taskType === 'profile_start' ||
        body.taskType === 'profile_review' ||
        body.taskType === 'inquiry_extract' ||
        body.taskType === 'inquiry_assist' ||
        body.taskType === 'quote_assist'
          ? body.taskType
          : recordType === 'company_profile'
            ? 'profile_start'
            : 'inquiry_assist';

      const prompt =
        typeof body.prompt === 'string' && body.prompt.trim()
          ? body.prompt.trim()
          : taskType === 'profile_start'
            ? 'Give a short, helpful hint for the current company onboarding step using only the draft answers so far (explicitly marked unconfirmed).'
            : 'Review this single open record and highlight any missing or incomplete fields as an advisory AI suggestion.';

      const packet = await buildScopedContextPacket({
        screenName,
        recordType,
        recordId,
        taskType,
        exporterProfileId: body.exporterProfileId,
        userMessage: prompt,
        openDraftSnapshot: body.openDraftSnapshot ?? null,
      });

      const result = await callHermesBackend({
        feature: 'run_submission',
        dataScope,
        systemPrompt:
          'You provide concise in-screen guidance inside Smart AI Trader (single-user export prototype). Rely ONLY on SCOPED_CONTEXT_PACKET. Never invent values or confirm unconfirmed drafts. Your output is always an AI suggestion.',
        userPrompt: `${formatContextPacketForPrompt(packet)}\n\nTask: ${prompt}`,
        sessionId: packet.sessionId,
      });

      res.json({
        ok: true,
        label: 'AI suggestion',
        hint: result.text || 'No suggestion returned from Hermes.',
        operationId: result.operationId,
        idempotencyKey: result.idempotencyKey,
        runId: result.runId,
        runtimeKind: result.runtimeKind,
        dataScope,
        scopeLabel: packet.scopeLabel,
        sessionId: packet.sessionId,
      });
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 503).json({
        error: errObj.code ?? 'HERMES_SCREEN_HINT_ERROR',
        message: errObj.message || 'AI is unavailable right now',
      });
    }
  });

  // Company Onboarding Draft Persistence API
  app.get('/api/company-profiles', async (_req: Request, res: Response) => {
    try {
      const snapshot = await readCompanyProfilesStore();
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: 'STORAGE_READ_ERROR',
        message: err instanceof Error ? err.message : 'Unable to read company profiles.',
      });
    }
  });

  app.post('/api/company-profiles', async (_req: Request, res: Response) => {
    try {
      const created = await createEmptyCompanyDraft();
      res.status(201).json(created);
    } catch (err) {
      res.status(500).json({
        error: 'STORAGE_WRITE_ERROR',
        message: err instanceof Error ? err.message : 'Unable to create company draft.',
      });
    }
  });

  app.patch('/api/company-profiles/:id', async (req: Request, res: Response) => {
    try {
      const updated = await updateCompanyProfileDraft(
        req.params.id,
        req.body as UpdateCompanyDraftInput
      );
      res.json(updated);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number };
      const status = errObj.statusCode ?? 500;
      res.status(status).json({
        error: status === 400 ? 'VALIDATION_ERROR' : status === 404 ? 'NOT_FOUND' : 'STORAGE_WRITE_ERROR',
        message: errObj.message || 'Unable to update company draft.',
      });
    }
  });

  app.post('/api/company-profiles/:id/select', async (req: Request, res: Response) => {
    try {
      const snapshot = await selectActiveCompanyProfile(req.params.id);
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number };
      const status = errObj.statusCode ?? 500;
      res.status(status).json({
        error: status === 404 ? 'NOT_FOUND' : 'STORAGE_WRITE_ERROR',
        message: errObj.message || 'Unable to select company profile.',
      });
    }
  });

  app.post('/api/company-profiles/:id/confirm', async (req: Request, res: Response) => {
    try {
      const confirmed = await confirmCompanyProfile(req.params.id);
      res.json(confirmed);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number };
      const status = errObj.statusCode ?? 500;
      res.status(status).json({
        error: status === 400 ? 'INCOMPLETE_DRAFT' : status === 404 ? 'NOT_FOUND' : 'STORAGE_WRITE_ERROR',
        message: errObj.message || 'Unable to confirm company profile.',
      });
    }
  });

  app.put(
    ['/api/company-profiles/:id/staged-edit', '/api/company-profiles/:id/staged-edit'],
    async (req: Request, res: Response) => {
      try {
        const result = await upsertStagedEdit(
          req.params.id,
          (req.body ?? {}) as StagedEditPatchInput
        );
        res.json(result);
      } catch (err) {
        const errObj = err as Error & { statusCode?: number };
        const status = errObj.statusCode ?? 500;
        res.status(status).json({
          error:
            status === 400
              ? 'VALIDATION_ERROR'
              : status === 404
                ? 'NOT_FOUND'
                : status === 409
                  ? 'INVALID_STATE'
                  : 'STORAGE_WRITE_ERROR',
          message: errObj.message || 'Unable to save staged edit.',
        });
      }
    }
  );

  app.post('/api/company-profiles/:id/staged-edit', async (req: Request, res: Response) => {
    try {
      const result = await upsertStagedEdit(
        req.params.id,
        (req.body ?? {}) as StagedEditPatchInput
      );
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number };
      const status = errObj.statusCode ?? 500;
      res.status(status).json({
        error:
          status === 400
            ? 'VALIDATION_ERROR'
            : status === 404
              ? 'NOT_FOUND'
              : status === 409
                ? 'INVALID_STATE'
                : 'STORAGE_WRITE_ERROR',
        message: errObj.message || 'Unable to stage profile edit.',
      });
    }
  });

  app.patch('/api/company-profiles/:id/staged-edit', async (req: Request, res: Response) => {
    try {
      const result = await upsertStagedEdit(
        req.params.id,
        (req.body ?? {}) as StagedEditPatchInput
      );
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number };
      const status = errObj.statusCode ?? 500;
      res.status(status).json({
        error:
          status === 400
            ? 'VALIDATION_ERROR'
            : status === 404
              ? 'NOT_FOUND'
              : status === 409
                ? 'INVALID_STATE'
                : 'STORAGE_WRITE_ERROR',
        message: errObj.message || 'Unable to update staged edit.',
      });
    }
  });

  app.post('/api/company-profiles/:id/staged-edit/approve', async (req: Request, res: Response) => {
    try {
      const result = await approveStagedEdit(req.params.id);
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number };
      const status = errObj.statusCode ?? 500;
      res.status(status).json({
        error:
          status === 404
            ? 'NOT_FOUND'
            : status === 409
              ? 'INVALID_STATE'
              : 'STORAGE_WRITE_ERROR',
        message: errObj.message || 'Unable to approve staged edit.',
      });
    }
  });

  app.delete('/api/company-profiles/:id/staged-edit', async (req: Request, res: Response) => {
    try {
      const result = await cancelStagedEdit(req.params.id);
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number };
      const status = errObj.statusCode ?? 500;
      res.status(status).json({
        error: status === 404 ? 'NOT_FOUND' : 'STORAGE_WRITE_ERROR',
        message: errObj.message || 'Unable to cancel staged edit.',
      });
    }
  });

  app.delete('/api/company-profiles/:id', async (req: Request, res: Response) => {
    try {
      const snapshot = await deleteCompanyProfile(req.params.id);
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: 'STORAGE_WRITE_ERROR',
        message: err instanceof Error ? err.message : 'Unable to delete company profile.',
      });
    }
  });

  // Sales & Buyer Inquiries API (strictly requires confirmed company profile)
  app.get('/api/inquiries', async (_req: Request, res: Response) => {
    try {
      const inquiries = await readInquiriesStore();
      res.json({ inquiries });
    } catch (err) {
      res.status(500).json({
        error: 'STORAGE_READ_ERROR',
        message: err instanceof Error ? err.message : 'Unable to read inquiries.',
      });
    }
  });

  app.post('/api/inquiries/extract', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        rawText?: string;
        exporterProfileId?: string;
        inquiryId?: string;
        openDraftSnapshot?: Record<string, unknown> | null;
        dataScope?: DataClassificationMode;
      };
      const result = await extractBuyerInquiryFromEmail({
        rawText: body.rawText ?? '',
        exporterProfileId: body.exporterProfileId,
        inquiryId: body.inquiryId,
        openDraftSnapshot: body.openDraftSnapshot ?? null,
        dataScope: body.dataScope === 'real_data' ? 'real_data' : 'test_data',
      });
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      const status = errObj.statusCode ?? 502;
      res.status(status).json({
        error: errObj.code ?? 'INQUIRY_EXTRACT_ERROR',
        message:
          errObj.message || 'Unable to extract buyer inquiry requirements.',
      });
    }
  });

  app.post('/api/inquiries', async (req: Request, res: Response) => {
    try {
      const result = await createBuyerInquiry(req.body as CreateBuyerInquiryInput);
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      const status = errObj.statusCode ?? 500;
      res.status(status).json({
        error: errObj.code ?? 'INQUIRY_CREATE_ERROR',
        message: errObj.message || 'Unable to create buyer inquiry.',
      });
    }
  });

  app.delete('/api/inquiries/:id', async (req: Request, res: Response) => {
    try {
      const inquiries = await deleteBuyerInquiry(req.params.id);
      res.json({ inquiries });
    } catch (err) {
      res.status(500).json({
        error: 'STORAGE_WRITE_ERROR',
        message: err instanceof Error ? err.message : 'Unable to delete inquiry.',
      });
    }
  });

  app.get('/api/intelligence/skills', async (_req: Request, res: Response) => {
    const hermes = await checkHermesHealthAndCapabilities();
    res.json({
      skills: BACKEND_MARKET_INTELLIGENCE_SKILLS,
      llmConfigured: hermes.configured && hermes.reachable,
      hermesStatus: hermes.status,
    });
  });

  app.post(
    ['/api/intelligence/market-analyze', '/api/hermes/execute'],
    async (req: Request, res: Response) => {
      try {
        const body = req.body as Partial<MarketIntelligenceRunRequest>;
        if (!body.skillId || !body.destinationCountry || !body.productName) {
          res.status(400).json({
            error: 'INVALID_REQUEST',
            message:
              'skillId, destinationCountry, and productName are required.',
          });
          return;
        }
        const result = await runBackendHermesMarketAgent({
          skillId: body.skillId,
          locale: body.locale === 'ar' ? 'ar' : 'en',
          originCountry: body.originCountry || 'Egypt',
          destinationCountry: body.destinationCountry,
          productName: body.productName,
          hsCode: body.hsCode,
          contextSummary: body.contextSummary || 'No additional summary provided.',
          dataScope: body.dataScope === 'real_data' ? 'real_data' : 'test_data',
        });
        res.json(result);
      } catch (err) {
        const errorObj = err as Error & { statusCode?: number; code?: string };
        const status = errorObj.statusCode ?? 502;
        res.status(status).json({
          error: errorObj.code ?? 'BACKEND_LLM_ERROR',
          message:
            errorObj.message ||
            'Backend intelligence service encountered an error executing the request.',
        });
      }
    }
  );

  app.all('/api/v1/*', (req: Request, res: Response) => {
    res.status(501).json({
      error: 'NOT_IMPLEMENTED',
      endpoint: req.originalUrl,
      message:
        'Backend REST API endpoint is architectural scaffolding only. Database persistence and live external trade data feeds are not connected yet.',
    });
  });

  return app;
}

async function start() {
  const PORT = Number(process.env.PORT) || 3000;
  const app = createApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const startupHermes = await checkHermesHealthAndCapabilities();
  console.log(
    `[Hermes startup check] status=${startupHermes.status} configured=${startupHermes.configured} reachable=${startupHermes.reachable} runtime=${startupHermes.runtimeKind}`
  );

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart AI Trader shell listening on http://0.0.0.0:${PORT}`);
  });
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  start().catch((err) => {
    console.error('Failed to start Smart AI Trader server:', err);
    process.exit(1);
  });
}
