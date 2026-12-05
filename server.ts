import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { companyScopeMiddleware } from './server/companyScope';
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
  updateBuyerInquiry,
  UpdateBuyerInquiryInput,
} from './server/inquiriesStore';
import {
  createSellableItem,
  CreateSellableItemInput,
  deleteSellableItem,
  explainInquiryItemPricingWithVerification,
  loadLabeledTestSellableItems,
  readSellableItemsStore,
} from './server/sellableItemsStore';
import {
  approveInquiryQuotation,
  computeInquiryPriceInCode,
  createNewQuotationVersion,
  runQuotationConsistencyCheck,
  saveQuotationDraftEdit,
} from './server/pricingQuotationEngine';
import {
  BACKEND_MARKET_INTELLIGENCE_SKILLS,
  MarketIntelligenceRunRequest,
  runBackendHermesMarketAgent,
} from './server/hermesEngine';
import {
  checkHermesHealthAndCapabilities,
  verifyHermesRuntimeControls,
} from './server/hermesClient';
import { buildScopedContextPacket } from './server/contextPacketBuilder';
import { readConversationForRecord } from './server/assistantConversationStore';
import {
  applyStoredProposal,
  confirmPartialProposal,
  dismissStoredProposal,
} from './server/proposalValidator';
import { readCustomProducts } from './server/productCatalogExtrasStore';
import {
  createCustomLead,
  CreateCustomLeadInput,
  readCustomLeads,
} from './server/customLeadsStore';
import {
  BuyerDiscoveryRequest,
  discoverBuyerCandidates,
} from './server/buyerDiscoveryEngine';
import {
  getOperationById,
  listOperationsForRecord,
  prepareOperationForAction,
} from './server/hermesOperationsStore';
import {
  checkStatusOnExistingOperation,
  runNewTrackedOperation,
  startRetryNewAttemptOnOperation,
  stopOperationById,
} from './server/hermesOperationExecutor';
import {
  getSystemRuntimeSettingsPayload,
  updateSystemRuntimeSettings,
} from './server/systemSettingsStore';
import {
  createAutomationWorkflow,
  createCustomPlaybookSkill,
  decideAgentTaskRun,
  getPhase07State,
  runSpecialistAgentTask,
  testCustomSkillExecution,
  triggerAutomationWorkflow,
  updateAutomationWorkflow,
  updateCustomPlaybookSkillVersion,
  updatePromptPolicySettings,
  updateSpecialistAgent,
} from './server/phase07Store';
import {
  DataClassificationMode,
  HermesOperationKind,
  ScopedRecordType,
  ScopedTaskType,
} from './src/types/hermes';
import {
  AiPromptPolicySettings,
  CustomPlaybookSkill,
  ErpDomainEventType,
  SpecialistAgentId,
  WorkflowChannel,
} from './src/types/phase07';
import { UpdateSystemRuntimeSettingsInput } from './src/types/systemSettings';
import {
  createCustomApprovalRequest,
  createTaskAssignment,
  createWorkflowRule,
  decideUnifiedApprovalItem,
  escalateOverdueWorkflowItems,
  generateWorkflowAdvisoryTriage,
  getWorkflowEngineSnapshot,
  updateTaskAssignment,
  updateWorkflowRule,
} from './server/workflowEngineStore';
import {
  ApprovalDecisionAction,
  TaskAssignmentStatus,
  WorkflowDomainCategory,
  WorkflowPriority,
} from './src/types/workflow';
import { ModuleId } from './src/types/navigation';
import {
  addCustomerContact,
  addCustomerDestinationPort,
  convertLeadToCrmCustomer,
  createCrmCustomer,
  generateCrmCustomerBrief,
  getCrmCustomersSnapshot,
  stageCreditLimitReviewInWorkflow,
  updateCrmCustomer,
} from './server/crmCustomersStore';
import {
  CrmCustomerAccount,
  CrmCustomerContact,
  CrmDestinationPort,
  CustomerAccountStatus,
  IncotermCode,
  PaymentTermCode,
} from './src/types/crm';
import {
  addSupplierFarmBlock,
  approveSupplyChainPurchaseOrder,
  cancelSupplyChainPurchaseOrder,
  createSupplyChainPurchaseOrder,
  createSupplyChainSupplier,
  generateSupplyChainAdvisory,
  getSupplyChainSnapshot,
  recordGoodsReceiptAndQc,
  updateQcInspectionLabAndDecision,
  updateSupplyChainSupplier,
} from './server/supplyChainStore';
import {
  MrlLabStatus,
  ProcurementModel,
  SupplierKind,
  SupplierPaymentTerm,
  SupplierStatus,
} from './src/types/supplyChain';
import {
  advanceOrCompleteProductionBatch,
  advanceShipmentMilestone,
  createExportDocumentPacket,
  createProductionBatch,
  createShipmentBooking,
  generatePhase05Advisory,
  getPhase05Snapshot,
  recordColdRoomTelemetry,
  reserveInventoryLotForOrder,
  updateOrApproveDocumentPacket,
} from './server/phase05OperationsStore';
import {
  ExportDocumentPacket,
  FreightMode,
  PackingLineStage,
  PhytoDocStatus,
  ShipmentMilestoneStatus,
} from './src/types/phase05';
import {
  createFinanceLedgerItem,
  createOrSyncTraceabilityChain,
  generatePhase06Advisory,
  getPhase06Snapshot,
  postBalancedJournalEntry,
  recordFinanceSettlement,
  runRecallSimulation,
  upsertShipmentCostSheet,
} from './server/phase06OperationsStore';
import { FinanceLedgerItem, JournalEntryLine } from './src/types/phase06';
import {
  generatePhase08Advisory,
  getPhase08Snapshot,
  inviteErpUser,
  recordComplianceAttestation,
  updateErpUser,
  updateRoleDefinition,
  verifyGovernanceAuditChain,
} from './server/phase08GovernanceStore';
import { AiExecutionCeiling, ErpUserStatus } from './src/types/phase08';
import { DueDiligenceRequest } from './src/types/dueDiligenceVerification';
import {
  listDueDiligenceRuns,
  runCounterpartyDueDiligence,
} from './server/dueDiligence/dueDiligenceEngine';
import { loadSanctionsStore } from './server/dueDiligence/sanctionsStore';
import {
  runDailySanctionsRefreshJob,
  startSanctionsRefreshScheduler,
} from './server/dueDiligence/sanctionsScheduler';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(['/api', '/due-diligence'], companyScopeMiddleware);

  app.get('/api/health', async (_req: Request, res: Response) => {
    const [hermes, runtime, phase07] = await Promise.all([
      checkHermesHealthAndCapabilities(),
      getSystemRuntimeSettingsPayload(),
      getPhase07State().catch(() => null),
    ]);
    res.json({
      ok: true,
      service: 'smart-ai-trader-backend',
      mode: runtime.effective.mode,
      activeAiEngine: runtime.effective.activeAiEngine,
      activeDatabaseEngine: runtime.effective.activeDatabaseEngine,
      capabilities: {
        postgresqlConnected: runtime.secretsReadiness.hasDatabaseUrl,
        authenticationConnected: false,
        hermesBackendEngine: true,
        hermesConfigured: hermes.configured,
        hermesReachable: hermes.reachable,
        hermesStatus: hermes.status,
        hermesRuntimeKind: hermes.runtimeKind,
        hermesCapabilities: hermes.capabilities,
        hermesControlsVerified: hermes.controlsVerification.verified,
        companyDraftPersistenceConnected: true,
        n8nConnected: Boolean(
          phase07?.workflows.some((w) => w.enabled && Boolean(w.webhookUrl)) ||
            phase07?.secretsReadiness.hasWebhookSigningSecret
        ),
      },
      message:
        'Smart AI Trader backend active. All AI calls and secrets run strictly on the server.',
    });
  });

  // System Configuration: Demo / Live AI & Database Runtime Settings (never returns or accepts API keys)
  app.get('/api/settings/runtime', async (_req: Request, res: Response) => {
    try {
      const payload = await getSystemRuntimeSettingsPayload();
      res.json(payload);
    } catch (err) {
      res.status(500).json({
        error: 'SETTINGS_READ_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load system runtime settings.',
      });
    }
  });

  app.put('/api/settings/runtime', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as UpdateSystemRuntimeSettingsInput;
      const updated = await updateSystemRuntimeSettings(body);
      const status = await checkHermesHealthAndCapabilities();
      res.json({ ...updated, status });
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'SETTINGS_UPDATE_ERROR',
        message:
          errObj.message || 'Unable to save system runtime settings.',
      });
    }
  });

  app.post('/api/settings/runtime/test-connection', async (_req: Request, res: Response) => {
    try {
      const [runtime, status] = await Promise.all([
        getSystemRuntimeSettingsPayload(),
        checkHermesHealthAndCapabilities(),
      ]);
      res.json({ runtime, status });
    } catch (err) {
      res.status(500).json({
        error: 'SETTINGS_TEST_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to test active runtime connection.',
      });
    }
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

  app.get('/api/hermes/operations', async (req: Request, res: Response) => {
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
      const operations = await listOperationsForRecord(recordType, recordId);
      res.json({ operations });
    } catch (err) {
      res.status(500).json({
        error: 'OPERATIONS_READ_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load Hermes operation history.',
      });
    }
  });

  app.post('/api/hermes/operations/init', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        kind?: HermesOperationKind;
        actionLabel?: string;
        requestedOperationId?: string | null;
        screenName?: string;
        dataScope?: DataClassificationMode;
        recordType?: ScopedRecordType;
        recordId?: string;
        taskType?: ScopedTaskType;
        exporterProfileId?: string | null;
        openDraftSnapshot?: Record<string, unknown> | null;
        message?: string;
        rawText?: string;
        prompt?: string;
      };
      const kind: HermesOperationKind =
        body.kind === 'inquiry_extract' ||
        body.kind === 'screen_hint' ||
        body.kind === 'quote_draft' ||
        body.kind === 'market_analyze'
          ? body.kind
          : 'assistant_ask';
      const dataScope: DataClassificationMode =
        body.dataScope === 'real_data' ? 'real_data' : 'test_data';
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
          : 'workspace_assist';

      const prep = await prepareOperationForAction({
        requestedOperationId: body.requestedOperationId ?? null,
        actionLabel: body.actionLabel,
        requestSnapshot: {
          kind,
          screenName:
            typeof body.screenName === 'string' && body.screenName.trim()
              ? body.screenName.trim()
              : 'Workspace',
          dataScope,
          recordType,
          recordId,
          taskType,
          exporterProfileId: body.exporterProfileId ?? null,
          openDraftSnapshot: body.openDraftSnapshot ?? null,
          message: body.message,
          rawText: body.rawText,
          prompt: body.prompt,
        },
      });
      res.json({
        ok: true,
        operation: prep.operation,
        attempt: prep.attempt,
        operationId: prep.operation.operationId,
        attemptId: prep.attempt.attemptId,
        idempotencyKey: prep.attempt.idempotencyKey,
        createdNewOperationBecauseInputChanged:
          prep.createdNewOperationBecauseInputChanged,
      });
    } catch (err) {
      res.status(500).json({
        error: 'OPERATION_INIT_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to initialize Hermes operation.',
      });
    }
  });

  app.get('/api/hermes/operations/:id', async (req: Request, res: Response) => {
    try {
      const operation = await getOperationById(req.params.id);
      if (!operation) {
        res.status(404).json({
          error: 'OPERATION_NOT_FOUND',
          message: 'Operation not found.',
        });
        return;
      }
      res.json({ operation });
    } catch (err) {
      res.status(500).json({
        error: 'OPERATION_READ_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to read operation status.',
      });
    }
  });

  app.post('/api/hermes/operations/:id/stop', async (req: Request, res: Response) => {
    try {
      const operation = await stopOperationById(req.params.id);
      if (!operation) {
        res.status(404).json({
          error: 'OPERATION_NOT_FOUND',
          message: 'Operation not found.',
        });
        return;
      }
      res.json({
        ok: true,
        status: 'cancelled',
        message: 'stopped',
        operation,
      });
    } catch (err) {
      res.status(500).json({
        error: 'OPERATION_STOP_ERROR',
        message:
          err instanceof Error ? err.message : 'Unable to stop operation.',
      });
    }
  });

  app.post('/api/hermes/operations/:id/check-status', async (req: Request, res: Response) => {
    try {
      const result = await checkStatusOnExistingOperation(req.params.id);
      res.json(result);
    } catch (err) {
      const errObj = err as Error & Record<string, unknown> & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 503).json({
        error: errObj.code ?? 'HERMES_CHECK_STATUS_ERROR',
        message: errObj.message || 'AI is unavailable right now',
        operationId: errObj.operationId,
        attemptId: errObj.attemptId,
        runId: errObj.runId,
        attemptStatus: errObj.attemptStatus,
        recoveryAction: errObj.recoveryAction,
        retryAfterSeconds: errObj.retryAfterSeconds,
        retryAvailableAt: errObj.retryAvailableAt,
        newOperationId: errObj.newOperationId,
        newAttemptId: errObj.newAttemptId,
        newIdempotencyKey: errObj.newIdempotencyKey,
        malformedOutput: errObj.malformedOutput,
        rawOutputNote: errObj.rawOutputNote,
        operation: errObj.operation,
      });
    }
  });

  app.post('/api/hermes/operations/:id/retry', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { allowUnknownExplicitRetry?: boolean };
      const result = await startRetryNewAttemptOnOperation({
        operationId: req.params.id,
        allowUnknownExplicitRetry: Boolean(body.allowUnknownExplicitRetry),
      });
      res.json(result);
    } catch (err) {
      const errObj = err as Error & Record<string, unknown> & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 503).json({
        error: errObj.code ?? 'HERMES_RETRY_ERROR',
        message: errObj.message || 'AI is unavailable right now',
        operationId: errObj.operationId,
        attemptId: errObj.attemptId,
        runId: errObj.runId,
        attemptStatus: errObj.attemptStatus,
        recoveryAction: errObj.recoveryAction,
        retryAfterSeconds: errObj.retryAfterSeconds,
        retryAvailableAt: errObj.retryAvailableAt,
        newOperationId: errObj.newOperationId,
        newAttemptId: errObj.newAttemptId,
        newIdempotencyKey: errObj.newIdempotencyKey,
        malformedOutput: errObj.malformedOutput,
        rawOutputNote: errObj.rawOutputNote,
        operation: errObj.operation,
      });
    }
  });

  app.post('/api/hermes/assistant/ask', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        operationId?: string | null;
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

      // Verify scoped packet before starting tracked operation when profile is unconfirmed
      await buildScopedContextPacket({
        screenName,
        recordType,
        recordId,
        taskType,
        exporterProfileId: body.exporterProfileId,
        userMessage: message,
        openDraftSnapshot: body.openDraftSnapshot ?? null,
      });

      const payload = await runNewTrackedOperation({
        requestedOperationId: body.operationId ?? null,
        requestSnapshot: {
          kind: 'assistant_ask',
          screenName,
          dataScope,
          recordType,
          recordId,
          taskType,
          exporterProfileId: body.exporterProfileId ?? null,
          openDraftSnapshot: body.openDraftSnapshot ?? null,
          message,
        },
      });
      res.json(payload);
    } catch (err) {
      const errObj = err as Error & Record<string, unknown> & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 503).json({
        error: errObj.code ?? 'HERMES_ASSISTANT_ERROR',
        message: errObj.message || 'AI is unavailable right now',
        operationId: errObj.operationId,
        attemptId: errObj.attemptId,
        runId: errObj.runId,
        attemptStatus: errObj.attemptStatus,
        recoveryAction: errObj.recoveryAction,
        retryAfterSeconds: errObj.retryAfterSeconds,
        retryAvailableAt: errObj.retryAvailableAt,
        newOperationId: errObj.newOperationId,
        newAttemptId: errObj.newAttemptId,
        newIdempotencyKey: errObj.newIdempotencyKey,
        malformedOutput: errObj.malformedOutput,
        rawOutputNote: errObj.rawOutputNote,
        operation: errObj.operation,
      });
    }
  });

  app.post('/api/hermes/proposals/:id/confirm-partial', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        recordType?: ScopedRecordType;
        recordId?: string;
      };
      const recordType: ScopedRecordType =
        body.recordType === 'company_profile' ||
        body.recordType === 'buyer_inquiry' ||
        body.recordType === 'quotation' ||
        body.recordType === 'workspace'
          ? body.recordType
          : 'buyer_inquiry';
      const recordId =
        typeof body.recordId === 'string' && body.recordId.trim()
          ? body.recordId.trim()
          : '';
      if (!recordId) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'recordId is required to confirm a partial proposal.',
        });
        return;
      }

      const proposal = await confirmPartialProposal({
        recordType,
        recordId,
        proposalId: req.params.id,
      });
      res.json({ ok: true, proposal });
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 500).json({
        error: errObj.code ?? 'PROPOSAL_CONFIRM_ERROR',
        message: errObj.message || 'Unable to confirm partial proposal.',
      });
    }
  });

  app.post('/api/hermes/proposals/:id/apply', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        recordType?: ScopedRecordType;
        recordId?: string;
        createNewVersion?: boolean;
      };
      const recordType: ScopedRecordType =
        body.recordType === 'company_profile' ||
        body.recordType === 'buyer_inquiry' ||
        body.recordType === 'quotation' ||
        body.recordType === 'workspace'
          ? body.recordType
          : 'buyer_inquiry';
      const recordId =
        typeof body.recordId === 'string' && body.recordId.trim()
          ? body.recordId.trim()
          : '';
      if (!recordId) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'recordId is required to apply a proposal.',
        });
        return;
      }

      const applied = await applyStoredProposal({
        recordType,
        recordId,
        proposalId: req.params.id,
        createNewVersion: Boolean(body.createNewVersion),
      });
      res.json({ ok: true, ...applied });
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 500).json({
        error: errObj.code ?? 'PROPOSAL_APPLY_ERROR',
        message: errObj.message || 'Unable to apply proposal.',
      });
    }
  });

  app.post('/api/hermes/proposals/:id/dismiss', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        recordType?: ScopedRecordType;
        recordId?: string;
      };
      const recordType: ScopedRecordType =
        body.recordType === 'company_profile' ||
        body.recordType === 'buyer_inquiry' ||
        body.recordType === 'quotation' ||
        body.recordType === 'workspace'
          ? body.recordType
          : 'buyer_inquiry';
      const recordId =
        typeof body.recordId === 'string' && body.recordId.trim()
          ? body.recordId.trim()
          : '';
      if (!recordId) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'recordId is required to dismiss a proposal.',
        });
        return;
      }

      const proposal = await dismissStoredProposal({
        recordType,
        recordId,
        proposalId: req.params.id,
      });
      res.json({ ok: true, proposal });
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 500).json({
        error: errObj.code ?? 'PROPOSAL_DISMISS_ERROR',
        message: errObj.message || 'Unable to dismiss proposal.',
      });
    }
  });

  // US-0.2: Screen intelligence endpoint sharing the exact same buildScopedContextPacket builder
  app.post('/api/hermes/screen-hint', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        operationId?: string | null;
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

      await buildScopedContextPacket({
        screenName,
        recordType,
        recordId,
        taskType,
        exporterProfileId: body.exporterProfileId,
        userMessage: prompt,
        openDraftSnapshot: body.openDraftSnapshot ?? null,
      });

      const payload = await runNewTrackedOperation({
        requestedOperationId: body.operationId ?? null,
        requestSnapshot: {
          kind: 'screen_hint',
          screenName,
          dataScope,
          recordType,
          recordId,
          taskType,
          exporterProfileId: body.exporterProfileId ?? null,
          openDraftSnapshot: body.openDraftSnapshot ?? null,
          prompt,
        },
      });
      res.json(payload);
    } catch (err) {
      const errObj = err as Error & Record<string, unknown> & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 503).json({
        error: errObj.code ?? 'HERMES_SCREEN_HINT_ERROR',
        message: errObj.message || 'AI is unavailable right now',
        operationId: errObj.operationId,
        attemptId: errObj.attemptId,
        runId: errObj.runId,
        attemptStatus: errObj.attemptStatus,
        recoveryAction: errObj.recoveryAction,
        retryAfterSeconds: errObj.retryAfterSeconds,
        retryAvailableAt: errObj.retryAvailableAt,
        operation: errObj.operation,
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
        operationId?: string | null;
        rawText?: string;
        exporterProfileId?: string;
        inquiryId?: string;
        openDraftSnapshot?: Record<string, unknown> | null;
        dataScope?: DataClassificationMode;
      };
      const rawText = typeof body.rawText === 'string' ? body.rawText.trim() : '';
      if (!rawText) {
        res.status(400).json({
          error: 'EMPTY_INQUIRY_TEXT',
          message: 'Please paste a buyer inquiry email before extracting.',
        });
        return;
      }

      const recordId = body.inquiryId?.trim() || 'draft-new';
      await buildScopedContextPacket({
        screenName: 'Buyer Inquiries & Quotations',
        recordType: 'buyer_inquiry',
        recordId,
        taskType: 'inquiry_extract',
        exporterProfileId: body.exporterProfileId,
        openDraftSnapshot: {
          ...(body.openDraftSnapshot ?? {}),
          rawEmailText: rawText,
        },
      });

      const result = await runNewTrackedOperation({
        requestedOperationId: body.operationId ?? null,
        requestSnapshot: {
          kind: 'inquiry_extract',
          screenName: 'Buyer Inquiries & Quotations',
          dataScope: body.dataScope === 'real_data' ? 'real_data' : 'test_data',
          recordType: 'buyer_inquiry',
          recordId,
          taskType: 'inquiry_extract',
          exporterProfileId: body.exporterProfileId ?? null,
          openDraftSnapshot: body.openDraftSnapshot ?? null,
          rawText,
        },
      });
      res.json(result);
    } catch (err) {
      const errObj = err as Error & Record<string, unknown> & { statusCode?: number; code?: string };
      const status = errObj.statusCode ?? 502;
      res.status(status).json({
        error: errObj.code ?? 'INQUIRY_EXTRACT_ERROR',
        message:
          errObj.message || 'Unable to extract buyer inquiry requirements.',
        operationId: errObj.operationId,
        attemptId: errObj.attemptId,
        runId: errObj.runId,
        attemptStatus: errObj.attemptStatus,
        recoveryAction: errObj.recoveryAction,
        retryAfterSeconds: errObj.retryAfterSeconds,
        retryAvailableAt: errObj.retryAvailableAt,
        newOperationId: errObj.newOperationId,
        newAttemptId: errObj.newAttemptId,
        newIdempotencyKey: errObj.newIdempotencyKey,
        malformedOutput: errObj.malformedOutput,
        rawOutputNote: errObj.rawOutputNote,
        operation: errObj.operation,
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

  app.patch('/api/inquiries/:id', async (req: Request, res: Response) => {
    try {
      const result = await updateBuyerInquiry(req.params.id, {
        ...(req.body as UpdateBuyerInquiryInput),
        changeSource: 'manual_edit',
      });
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      const status = errObj.statusCode ?? 500;
      res.status(status).json({
        error: errObj.code ?? 'INQUIRY_UPDATE_ERROR',
        message: errObj.message || 'Unable to update buyer inquiry.',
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

  // Custom Product Master Catalog items persisted from AI Assistant proposals
  app.get('/api/products/custom', async (_req: Request, res: Response) => {
    try {
      const products = await readCustomProducts();
      res.json({ products });
    } catch (err) {
      res.status(500).json({
        error: 'STORAGE_READ_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to read custom catalog products.',
      });
    }
  });

  // Persistent custom/AI-discovered buyer leads & AI buyer discovery search
  app.get('/api/leads/custom', async (_req: Request, res: Response) => {
    try {
      const data = await readCustomLeads();
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: 'STORAGE_READ_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to read custom buyer leads.',
      });
    }
  });

  app.post('/api/leads/custom', async (req: Request, res: Response) => {
    try {
      const created = await createCustomLead(
        (req.body ?? {}) as CreateCustomLeadInput
      );
      res.status(201).json({ ok: true, ...created });
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'LEAD_CREATE_ERROR',
        message:
          errObj.message || 'Unable to create buyer lead record.',
      });
    }
  });

  app.post('/api/leads/discover', async (req: Request, res: Response) => {
    try {
      const result = await discoverBuyerCandidates(
        (req.body ?? {}) as BuyerDiscoveryRequest
      );
      res.json(result);
    } catch (err) {
      const errObj = err as Error & Record<string, unknown> & {
        statusCode?: number;
        code?: string;
      };
      res.status(errObj.statusCode ?? 503).json({
        error: errObj.code ?? 'BUYER_DISCOVERY_ERROR',
        message: errObj.message || 'AI buyer discovery is unavailable right now.',
        retryAfterSeconds: errObj.retryAfterSeconds,
      });
    }
  });

  // US-2.2 & US-2.2b: Sellable Items Catalog (empty by default) & Number-Verified Item/Pricing Intelligence
  app.get('/api/sellable-items', async (_req: Request, res: Response) => {
    try {
      const items = await readSellableItemsStore();
      res.json({ items });
    } catch (err) {
      res.status(500).json({
        error: 'STORAGE_READ_ERROR',
        message: err instanceof Error ? err.message : 'Unable to read sellable items catalog.',
      });
    }
  });

  app.post('/api/sellable-items', async (req: Request, res: Response) => {
    try {
      const result = await createSellableItem(req.body as CreateSellableItemInput);
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'VALIDATION_ERROR',
        message: errObj.message || 'Unable to define sellable item.',
      });
    }
  });

  app.post('/api/sellable-items/load-test-data', async (_req: Request, res: Response) => {
    try {
      const result = await loadLabeledTestSellableItems();
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: 'STORAGE_WRITE_ERROR',
        message: err instanceof Error ? err.message : 'Unable to load labeled test data items.',
      });
    }
  });

  app.delete('/api/sellable-items/:id', async (req: Request, res: Response) => {
    try {
      const items = await deleteSellableItem(req.params.id);
      res.json({ items });
    } catch (err) {
      res.status(500).json({
        error: 'STORAGE_WRITE_ERROR',
        message: err instanceof Error ? err.message : 'Unable to delete sellable item.',
      });
    }
  });

  app.post('/api/inquiries/:id/explain-item-pricing', async (req: Request, res: Response) => {
    try {
      const inquiries = await readInquiriesStore();
      const inquiry = inquiries.find((i) => i.id === req.params.id);
      if (!inquiry) {
        res.status(404).json({
          error: 'NOT_FOUND',
          message: 'Buyer inquiry not found.',
        });
        return;
      }
      const body = (req.body ?? {}) as { dataScope?: DataClassificationMode };
      const explanation = await explainInquiryItemPricingWithVerification({
        inquiry,
        dataScope: body.dataScope,
      });
      res.json(explanation);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 502).json({
        error: errObj.code ?? 'PRICING_EXPLANATION_ERROR',
        message:
          errObj.message ||
          'Unable to generate item and pricing explanation right now.',
      });
    }
  });

  // US-2.3: Server-side code-only price computation (no AI calls)
  app.post('/api/inquiries/:id/compute-price', async (req: Request, res: Response) => {
    try {
      const result = await computeInquiryPriceInCode(req.params.id);
      res.json(result);
    } catch (err) {
      const errObj = err as Error & {
        statusCode?: number;
        code?: string;
        missingInputs?: string[];
      };
      res.status(errObj.statusCode ?? 500).json({
        error: errObj.code ?? 'PRICE_COMPUTATION_ERROR',
        message: errObj.message || 'Unable to compute price.',
        missingInputs: errObj.missingInputs ?? [],
      });
    }
  });

  // US-2.4: Quotation draft via Hermes (tracked operation) + manual edit + consistency check
  app.post('/api/inquiries/:id/quotation/draft', async (req: Request, res: Response) => {
    try {
      const inquiries = await readInquiriesStore();
      const inquiry = inquiries.find((i) => i.id === req.params.id);
      if (!inquiry) {
        res.status(404).json({ error: 'NOT_FOUND', message: 'Buyer inquiry not found.' });
        return;
      }
      if (inquiry.status === 'approved') {
        res.status(409).json({
          error: 'APPROVED_QUOTATION_LOCKED',
          message: 'Approved quotations are locked. Create a new version to draft changes.',
        });
        return;
      }
      if (!inquiry.quotationCalculation) {
        res.status(409).json({
          error: 'PRICE_INCOMPLETE',
          message: 'Compute a complete price in code before drafting a quotation.',
        });
        return;
      }

      const body = (req.body ?? {}) as {
        operationId?: string | null;
        dataScope?: DataClassificationMode;
      };
      const result = await runNewTrackedOperation({
        requestedOperationId: body.operationId ?? null,
        actionLabel: 'Draft quotation',
        requestSnapshot: {
          kind: 'quote_draft',
          screenName: 'Quotation Draft',
          dataScope: body.dataScope === 'real_data' ? 'real_data' : 'test_data',
          recordType: 'buyer_inquiry',
          recordId: inquiry.id,
          taskType: 'quote_assist',
          exporterProfileId: inquiry.exporterProfileId,
          openDraftSnapshot: {
            computedPriceBreakdown: inquiry.quotationCalculation,
            unitPriceUsd: inquiry.quotationCalculation.authoritativeUnitPrice,
            totalPriceUsd: inquiry.quotationCalculation.reconciledTotalPrice,
            currency: inquiry.quotationCalculation.quoteCurrency,
          },
        },
      });
      res.json(result);
    } catch (err) {
      const errObj = err as Error & Record<string, unknown> & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 502).json({
        error: errObj.code ?? 'QUOTATION_DRAFT_ERROR',
        message: errObj.message || 'Unable to generate quotation draft.',
        operationId: errObj.operationId,
        attemptId: errObj.attemptId,
        runId: errObj.runId,
        attemptStatus: errObj.attemptStatus,
        recoveryAction: errObj.recoveryAction,
        retryAfterSeconds: errObj.retryAfterSeconds,
        retryAvailableAt: errObj.retryAvailableAt,
        operation: errObj.operation,
      });
    }
  });

  app.patch('/api/inquiries/:id/quotation/draft', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        draftText?: string;
        source?: 'manual_edit' | 'assistant_proposal';
        proposalId?: string;
      };
      if (typeof body.draftText !== 'string') {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'draftText must be a string.',
        });
        return;
      }
      const result = await saveQuotationDraftEdit(req.params.id, body.draftText, {
        source: body.source,
        proposalId: body.proposalId,
      });
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 500).json({
        error: errObj.code ?? 'QUOTATION_SAVE_ERROR',
        message: errObj.message || 'Unable to save quotation draft.',
      });
    }
  });

  app.post('/api/inquiries/:id/quotation/check-consistency', async (req: Request, res: Response) => {
    try {
      const result = await runQuotationConsistencyCheck(req.params.id);
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 500).json({
        error: errObj.code ?? 'CONSISTENCY_CHECK_ERROR',
        message: errObj.message || 'Unable to check quotation consistency.',
      });
    }
  });

  // US-2.5: Approve with immutable snapshot & create new version
  app.post('/api/inquiries/:id/quotation/approve', async (req: Request, res: Response) => {
    try {
      const result = await approveInquiryQuotation(req.params.id);
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 500).json({
        error: errObj.code ?? 'QUOTATION_APPROVAL_ERROR',
        message: errObj.message || 'Unable to approve quotation.',
      });
    }
  });

  app.post('/api/inquiries/:id/quotation/new-version', async (req: Request, res: Response) => {
    try {
      const result = await createNewQuotationVersion(req.params.id);
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 500).json({
        error: errObj.code ?? 'QUOTATION_VERSION_ERROR',
        message: errObj.message || 'Unable to create a new quotation version.',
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

  // Phase 07: AI Workforce, Skills & Knowledge, and n8n Automation Workflows
  app.get('/api/intelligence/workforce/state', async (_req: Request, res: Response) => {
    try {
      const state = await getPhase07State();
      res.json(state);
    } catch (err) {
      res.status(500).json({
        error: 'PHASE07_READ_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load Phase 07 Intelligence workspace state.',
      });
    }
  });

  app.patch('/api/intelligence/workforce/agents/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        enabled?: boolean;
        allowedDataScope?: DataClassificationMode;
      };
      const state = await updateSpecialistAgent(
        req.params.id as SpecialistAgentId,
        body
      );
      res.json(state);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'AGENT_UPDATE_ERROR',
        message: errObj.message || 'Unable to update specialist agent.',
      });
    }
  });

  app.post('/api/intelligence/workforce/run', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        agentId?: SpecialistAgentId;
        skillId?: string;
        skillTitle?: string;
        targetContext?: string;
        prompt?: string;
        dataScope?: DataClassificationMode;
      };
      if (!body.agentId) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'agentId is required.',
        });
        return;
      }
      const result = await runSpecialistAgentTask({
        agentId: body.agentId,
        skillId: body.skillId,
        skillTitle: body.skillTitle,
        targetContext: body.targetContext ?? '',
        prompt: body.prompt ?? '',
        dataScope: body.dataScope,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 502).json({
        error: errObj.code ?? 'WORKFORCE_RUN_ERROR',
        message:
          errObj.message || 'Unable to execute specialist AI agent task.',
      });
    }
  });

  app.post('/api/intelligence/workforce/runs/:id/decision', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        decision?: 'approved' | 'rejected';
        reviewerNote?: string;
      };
      if (body.decision !== 'approved' && body.decision !== 'rejected') {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'decision must be "approved" or "rejected".',
        });
        return;
      }
      const state = await decideAgentTaskRun(
        req.params.id,
        body.decision,
        body.reviewerNote
      );
      res.json(state);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'WORKFORCE_DECISION_ERROR',
        message: errObj.message || 'Unable to record approval decision.',
      });
    }
  });

  app.post('/api/intelligence/skills', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        title?: string;
        titleAr?: string;
        category?: CustomPlaybookSkill['category'];
        erpBoundary?: string;
        summary?: string;
        systemGuidance?: string;
      };
      const state = await createCustomPlaybookSkill({
        title: body.title ?? '',
        titleAr: body.titleAr,
        category: body.category,
        erpBoundary: body.erpBoundary,
        summary: body.summary ?? '',
        systemGuidance: body.systemGuidance ?? '',
      });
      res.status(201).json(state);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'SKILL_CREATE_ERROR',
        message: errObj.message || 'Unable to create skill playbook.',
      });
    }
  });

  app.post('/api/intelligence/skills/:id/version', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        summary?: string;
        systemGuidance?: string;
        erpBoundary?: string;
        status?: 'active' | 'archived';
      };
      const state = await updateCustomPlaybookSkillVersion(req.params.id, body);
      res.json(state);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'SKILL_VERSION_ERROR',
        message: errObj.message || 'Unable to update skill version.',
      });
    }
  });

  app.patch('/api/intelligence/skills/policy', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Partial<
        Omit<AiPromptPolicySettings, 'updatedAt'>
      >;
      const state = await updatePromptPolicySettings(body);
      res.json(state);
    } catch (err) {
      res.status(400).json({
        error: 'POLICY_UPDATE_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to update prompt policy settings.',
      });
    }
  });

  app.post('/api/intelligence/skills/:id/test', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { sampleInput?: string };
      const result = await testCustomSkillExecution(
        req.params.id,
        body.sampleInput ?? ''
      );
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 502).json({
        error: errObj.code ?? 'SKILL_TEST_ERROR',
        message: errObj.message || 'Unable to run skill test.',
      });
    }
  });

  app.post('/api/intelligence/workflows', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        name?: string;
        nameAr?: string;
        eventType?: ErpDomainEventType;
        channel?: WorkflowChannel;
        triggerMode?: 'event_driven' | 'scheduled';
        scheduleLabel?: string;
        webhookUrl?: string;
        description?: string;
      };
      const state = await createAutomationWorkflow({
        name: body.name ?? '',
        nameAr: body.nameAr,
        eventType: body.eventType ?? 'inquiry.saved',
        channel: body.channel ?? 'n8n_webhook',
        triggerMode: body.triggerMode,
        scheduleLabel: body.scheduleLabel,
        webhookUrl: body.webhookUrl,
        description: body.description,
      });
      res.status(201).json(state);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'WORKFLOW_CREATE_ERROR',
        message: errObj.message || 'Unable to create automation workflow.',
      });
    }
  });

  app.patch('/api/intelligence/workflows/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        enabled?: boolean;
        webhookUrl?: string;
      };
      const state = await updateAutomationWorkflow(req.params.id, body);
      res.json(state);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'WORKFLOW_UPDATE_ERROR',
        message: errObj.message || 'Unable to update automation workflow.',
      });
    }
  });

  app.post('/api/intelligence/workflows/:id/trigger', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        sampleContext?: Record<string, unknown>;
      };
      const result = await triggerAutomationWorkflow(
        req.params.id,
        body.sampleContext
      );
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'WORKFLOW_TRIGGER_ERROR',
        message: errObj.message || 'Unable to trigger automation workflow.',
      });
    }
  });

  // Phase 02: Core Workflow Engine & Tasks & Approvals
  app.get('/api/workflow/state', async (_req: Request, res: Response) => {
    try {
      const snapshot = await getWorkflowEngineSnapshot();
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: 'WORKFLOW_READ_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load workflow & approval queue state.',
      });
    }
  });

  app.post('/api/workflow/rules', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        name?: string;
        nameAr?: string;
        category?: WorkflowDomainCategory;
        triggerCondition?: string;
        firstRoleLabel?: string;
        secondRoleLabel?: string;
        slaHours?: number;
      };
      const snapshot = await createWorkflowRule({
        name: body.name ?? '',
        nameAr: body.nameAr,
        category: body.category ?? 'commercial_quotation',
        triggerCondition: body.triggerCondition ?? '',
        firstRoleLabel: body.firstRoleLabel ?? '',
        secondRoleLabel: body.secondRoleLabel,
        slaHours: body.slaHours,
      });
      res.status(201).json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'WORKFLOW_RULE_CREATE_ERROR',
        message: errObj.message || 'Unable to create workflow approval rule.',
      });
    }
  });

  app.patch('/api/workflow/rules/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        enabled?: boolean;
        slaHours?: number;
      };
      const snapshot = await updateWorkflowRule(req.params.id, body);
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'WORKFLOW_RULE_UPDATE_ERROR',
        message: errObj.message || 'Unable to update workflow rule.',
      });
    }
  });

  app.post('/api/workflow/approvals', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        title?: string;
        workflowRuleId?: string;
        priority?: WorkflowPriority;
        requestedBy?: string;
        summary?: string;
        amountDisplay?: string;
        linkedModuleId?: ModuleId;
        referenceCode?: string;
      };
      const snapshot = await createCustomApprovalRequest({
        title: body.title ?? '',
        workflowRuleId: body.workflowRuleId ?? '',
        priority: body.priority,
        requestedBy: body.requestedBy,
        summary: body.summary ?? '',
        amountDisplay: body.amountDisplay,
        linkedModuleId: body.linkedModuleId,
        referenceCode: body.referenceCode,
      });
      res.status(201).json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'APPROVAL_STAGE_ERROR',
        message: errObj.message || 'Unable to stage multi-stage approval request.',
      });
    }
  });

  app.post(
    '/api/workflow/approvals/:source/:id/decision',
    async (req: Request, res: Response) => {
      try {
        const body = (req.body ?? {}) as {
          action?: ApprovalDecisionAction;
          reviewerNote?: string;
          actorLabel?: string;
        };
        const snapshot = await decideUnifiedApprovalItem({
          source: req.params.source,
          id: req.params.id,
          action: body.action as ApprovalDecisionAction,
          reviewerNote: body.reviewerNote,
          actorLabel: body.actorLabel,
        });
        res.json(snapshot);
      } catch (err) {
        const errObj = err as Error & { statusCode?: number; code?: string };
        res.status(errObj.statusCode ?? 400).json({
          error: errObj.code ?? 'APPROVAL_DECISION_ERROR',
          message: errObj.message || 'Unable to record approval decision.',
        });
      }
    }
  );

  app.post('/api/workflow/tasks', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        title?: string;
        category?: WorkflowDomainCategory;
        assigneeName?: string;
        assigneeRole?: string;
        priority?: WorkflowPriority;
        dueDate?: string;
        linkedModuleId?: ModuleId;
        linkedRecordRef?: string;
        notes?: string;
      };
      const snapshot = await createTaskAssignment({
        title: body.title ?? '',
        category: body.category,
        assigneeName: body.assigneeName ?? '',
        assigneeRole: body.assigneeRole,
        priority: body.priority,
        dueDate: body.dueDate ?? '',
        linkedModuleId: body.linkedModuleId,
        linkedRecordRef: body.linkedRecordRef,
        notes: body.notes,
      });
      res.status(201).json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'TASK_CREATE_ERROR',
        message: errObj.message || 'Unable to create task assignment.',
      });
    }
  });

  app.patch('/api/workflow/tasks/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        status?: TaskAssignmentStatus;
        priority?: WorkflowPriority;
        assigneeName?: string;
        notes?: string;
      };
      const snapshot = await updateTaskAssignment(req.params.id, body);
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'TASK_UPDATE_ERROR',
        message: errObj.message || 'Unable to update task assignment.',
      });
    }
  });

  app.post('/api/workflow/tasks/escalate-overdue', async (_req: Request, res: Response) => {
    try {
      const result = await escalateOverdueWorkflowItems();
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 500).json({
        error: errObj.code ?? 'SLA_ESCALATION_ERROR',
        message: errObj.message || 'Unable to escalate overdue items.',
      });
    }
  });

  app.post('/api/workflow/triage', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { dataScope?: DataClassificationMode };
      const snapshot = await generateWorkflowAdvisoryTriage(
        body.dataScope === 'real_data' ? 'real_data' : 'test_data'
      );
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 502).json({
        error: errObj.code ?? 'WORKFLOW_TRIAGE_ERROR',
        message:
          errObj.message || 'Unable to generate advisory priority triage right now.',
      });
    }
  });

  // Phase 03: CRM Customers & Verified Buyer Accounts
  app.get('/api/crm/customers', async (_req: Request, res: Response) => {
    try {
      const snapshot = await getCrmCustomersSnapshot();
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: 'CRM_READ_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load CRM customer accounts.',
      });
    }
  });

  app.post('/api/crm/customers', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        legalName?: string;
        tradingName?: string;
        country?: string;
        city?: string;
        buyerType?: string;
        accountManager?: string;
        paymentTerm?: PaymentTermCode;
        preferredIncoterm?: IncotermCode;
        preferredCurrency?: CrmCustomerAccount['preferredCurrency'];
        creditLimitUsd?: number;
        productFocus?: string[];
        requiredCertifications?: string[];
        primaryContactName?: string;
        primaryContactEmail?: string;
        primaryContactPhone?: string;
        portName?: string;
        unLocode?: string;
        notes?: string;
      };
      const result = await createCrmCustomer({
        legalName: body.legalName ?? '',
        tradingName: body.tradingName,
        country: body.country ?? '',
        city: body.city,
        buyerType: body.buyerType,
        accountManager: body.accountManager,
        paymentTerm: body.paymentTerm,
        preferredIncoterm: body.preferredIncoterm,
        preferredCurrency: body.preferredCurrency,
        creditLimitUsd: body.creditLimitUsd,
        productFocus: body.productFocus,
        requiredCertifications: body.requiredCertifications,
        primaryContactName: body.primaryContactName,
        primaryContactEmail: body.primaryContactEmail,
        primaryContactPhone: body.primaryContactPhone,
        portName: body.portName,
        unLocode: body.unLocode,
        notes: body.notes,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'CRM_CREATE_ERROR',
        message: errObj.message || 'Unable to create CRM customer account.',
      });
    }
  });

  app.post('/api/crm/customers/convert-lead', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        sourceLeadId?: string;
        sourceLeadCode?: string;
        legalName?: string;
        country?: string;
        city?: string;
        buyerType?: string;
        accountManager?: string;
        riskTier?: 'low' | 'medium' | 'high';
        dueDiligenceApproved?: boolean;
        productFocus?: string[];
        requiredCertifications?: string[];
        primaryContact?: {
          fullName?: string;
          roleTitle?: string;
          email?: string;
          phone?: string;
        };
        portName?: string;
      };
      const result = await convertLeadToCrmCustomer({
        sourceLeadId: body.sourceLeadId ?? '',
        sourceLeadCode: body.sourceLeadCode,
        legalName: body.legalName ?? '',
        country: body.country ?? '',
        city: body.city,
        buyerType: body.buyerType,
        accountManager: body.accountManager,
        riskTier: body.riskTier,
        dueDiligenceApproved: body.dueDiligenceApproved,
        productFocus: body.productFocus,
        requiredCertifications: body.requiredCertifications,
        primaryContact: body.primaryContact,
        portName: body.portName,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'CRM_CONVERT_ERROR',
        message: errObj.message || 'Unable to convert lead into CRM customer.',
      });
    }
  });

  app.patch('/api/crm/customers/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        status?: CustomerAccountStatus;
        paymentTerm?: PaymentTermCode;
        preferredIncoterm?: IncotermCode;
        preferredCurrency?: CrmCustomerAccount['preferredCurrency'];
        creditLimitUsd?: number;
        openExposureUsd?: number;
        accountManager?: string;
        notes?: string;
      };
      const snapshot = await updateCrmCustomer(req.params.id, body);
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'CRM_UPDATE_ERROR',
        message: errObj.message || 'Unable to update CRM customer account.',
      });
    }
  });

  app.post('/api/crm/customers/:id/contacts', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        fullName?: string;
        roleTitle?: string;
        email?: string;
        phone?: string;
        receivingRole?: CrmCustomerContact['receivingRole'];
        isPrimary?: boolean;
      };
      const snapshot = await addCustomerContact(req.params.id, {
        fullName: body.fullName ?? '',
        roleTitle: body.roleTitle,
        email: body.email,
        phone: body.phone,
        receivingRole: body.receivingRole,
        isPrimary: body.isPrimary,
      });
      res.status(201).json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'CRM_CONTACT_ERROR',
        message: errObj.message || 'Unable to add customer contact.',
      });
    }
  });

  app.post('/api/crm/customers/:id/ports', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        portName?: string;
        unLocode?: string;
        country?: string;
        preferredTransport?: CrmDestinationPort['preferredTransport'];
        customsBrokerNote?: string;
      };
      const snapshot = await addCustomerDestinationPort(req.params.id, {
        portName: body.portName ?? '',
        unLocode: body.unLocode,
        country: body.country,
        preferredTransport: body.preferredTransport,
        customsBrokerNote: body.customsBrokerNote,
      });
      res.status(201).json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'CRM_PORT_ERROR',
        message: errObj.message || 'Unable to add destination port.',
      });
    }
  });

  app.post('/api/crm/customers/:id/stage-credit-review', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        proposedCreditLimitUsd?: number;
        proposedPaymentTerm?: PaymentTermCode;
        justification?: string;
      };
      const snapshot = await stageCreditLimitReviewInWorkflow(req.params.id, {
        proposedCreditLimitUsd: Number(body.proposedCreditLimitUsd),
        proposedPaymentTerm: body.proposedPaymentTerm,
        justification: body.justification ?? '',
      });
      res.status(201).json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'CRM_CREDIT_REVIEW_ERROR',
        message:
          errObj.message || 'Unable to stage credit review in Tasks & Approvals.',
      });
    }
  });

  app.post('/api/crm/customers/:id/brief', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { dataScope?: DataClassificationMode };
      const brief = await generateCrmCustomerBrief(
        req.params.id,
        body.dataScope === 'real_data' ? 'real_data' : 'test_data'
      );
      res.json(brief);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 502).json({
        error: errObj.code ?? 'CRM_BRIEF_ERROR',
        message:
          errObj.message || 'Unable to generate advisory account brief right now.',
      });
    }
  });

  // Phase 04: Supply Chain (Farms & Suppliers, Procurement & Sourcing, Receiving & QC)
  app.get('/api/supply-chain/snapshot', async (_req: Request, res: Response) => {
    try {
      const snapshot = await getSupplyChainSnapshot();
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: 'SUPPLY_CHAIN_READ_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load supply chain workspace.',
      });
    }
  });

  app.post('/api/supply-chain/suppliers', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        legalName?: string;
        tradingName?: string;
        kind?: SupplierKind;
        governorateOrRegion?: string;
        country?: string;
        ggnNumber?: string;
        ggnExpiryDate?: string;
        certifications?: string[];
        cropsSupplied?: string[];
        defaultPaymentTerm?: SupplierPaymentTerm;
        capacityMtPerWeek?: number;
        primaryContactName?: string;
        primaryContactPhone?: string;
        initialBlockCode?: string;
        notes?: string;
      };
      const result = await createSupplyChainSupplier({
        legalName: body.legalName ?? '',
        tradingName: body.tradingName,
        kind: body.kind,
        governorateOrRegion: body.governorateOrRegion ?? '',
        country: body.country,
        ggnNumber: body.ggnNumber,
        ggnExpiryDate: body.ggnExpiryDate,
        certifications: body.certifications,
        cropsSupplied: body.cropsSupplied,
        defaultPaymentTerm: body.defaultPaymentTerm,
        capacityMtPerWeek: body.capacityMtPerWeek,
        primaryContactName: body.primaryContactName,
        primaryContactPhone: body.primaryContactPhone,
        initialBlockCode: body.initialBlockCode,
        notes: body.notes,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'SUPPLIER_CREATE_ERROR',
        message: errObj.message || 'Unable to register farm or supplier.',
      });
    }
  });

  app.patch('/api/supply-chain/suppliers/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        status?: SupplierStatus;
        ggnNumber?: string;
        ggnExpiryDate?: string;
        capacityMtPerWeek?: number;
        defaultPaymentTerm?: SupplierPaymentTerm;
        notes?: string;
      };
      const snapshot = await updateSupplyChainSupplier(req.params.id, body);
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'SUPPLIER_UPDATE_ERROR',
        message: errObj.message || 'Unable to update supplier record.',
      });
    }
  });

  app.post('/api/supply-chain/suppliers/:id/blocks', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        blockCode?: string;
        region?: string;
        cropFocus?: string;
        acreageFeddans?: number;
        ggnPlotRef?: string;
      };
      const snapshot = await addSupplierFarmBlock(req.params.id, {
        blockCode: body.blockCode ?? '',
        region: body.region,
        cropFocus: body.cropFocus ?? '',
        acreageFeddans: body.acreageFeddans,
        ggnPlotRef: body.ggnPlotRef,
      });
      res.status(201).json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'BLOCK_CREATE_ERROR',
        message: errObj.message || 'Unable to add farm block.',
      });
    }
  });

  app.post('/api/supply-chain/purchase-orders', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        supplierId?: string;
        procurementModel?: ProcurementModel;
        linkedInquiryCode?: string | null;
        productName?: string;
        variety?: string;
        grade?: string;
        packagingSpec?: string;
        orderedQuantityMt?: number;
        unitPriceUsdPerMt?: number;
        expectedDeliveryDate?: string;
        receivingFacility?: string;
        notes?: string;
        createdBy?: string;
      };
      const result = await createSupplyChainPurchaseOrder({
        supplierId: body.supplierId ?? '',
        procurementModel: body.procurementModel,
        linkedInquiryCode: body.linkedInquiryCode,
        productName: body.productName ?? '',
        variety: body.variety,
        grade: body.grade,
        packagingSpec: body.packagingSpec,
        orderedQuantityMt: Number(body.orderedQuantityMt),
        unitPriceUsdPerMt: Number(body.unitPriceUsdPerMt),
        expectedDeliveryDate: body.expectedDeliveryDate,
        receivingFacility: body.receivingFacility,
        notes: body.notes,
        createdBy: body.createdBy,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'PO_CREATE_ERROR',
        message: errObj.message || 'Unable to issue purchase order.',
      });
    }
  });

  app.post('/api/supply-chain/purchase-orders/:id/approve', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { actorName?: string };
      const snapshot = await approveSupplyChainPurchaseOrder(
        req.params.id,
        body.actorName
      );
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'PO_APPROVE_ERROR',
        message: errObj.message || 'Unable to approve purchase order.',
      });
    }
  });

  app.post('/api/supply-chain/purchase-orders/:id/cancel', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { reason?: string };
      const snapshot = await cancelSupplyChainPurchaseOrder(
        req.params.id,
        body.reason
      );
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'PO_CANCEL_ERROR',
        message: errObj.message || 'Unable to cancel purchase order.',
      });
    }
  });

  app.post('/api/supply-chain/qc-receipts', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        poId?: string;
        farmBlockCode?: string;
        grossWeightKg?: number;
        tareWeightKg?: number;
        pulpTempC?: number;
        brixPercent?: number | null;
        defectPercent?: number;
        maxAllowedDefectPercent?: number;
        mrlLabRef?: string;
        mrlStatus?: MrlLabStatus;
        inspectorName?: string;
        notes?: string;
      };
      const result = await recordGoodsReceiptAndQc({
        poId: body.poId ?? '',
        farmBlockCode: body.farmBlockCode,
        grossWeightKg: Number(body.grossWeightKg),
        tareWeightKg:
          body.tareWeightKg !== undefined ? Number(body.tareWeightKg) : 0,
        pulpTempC: Number(body.pulpTempC),
        brixPercent:
          body.brixPercent !== undefined && body.brixPercent !== null
            ? Number(body.brixPercent)
            : null,
        defectPercent: Number(body.defectPercent),
        maxAllowedDefectPercent:
          body.maxAllowedDefectPercent !== undefined
            ? Number(body.maxAllowedDefectPercent)
            : undefined,
        mrlLabRef: body.mrlLabRef,
        mrlStatus: body.mrlStatus,
        inspectorName: body.inspectorName,
        notes: body.notes,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'QC_RECEIPT_ERROR',
        message: errObj.message || 'Unable to log inbound receipt and QC.',
      });
    }
  });

  app.patch('/api/supply-chain/qc-receipts/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        mrlStatus?: MrlLabStatus;
        mrlLabRef?: string;
        defectPercent?: number;
        decision?: 'released' | 'quarantined_mrl_hold' | 'rejected_return';
        inspectorName?: string;
        notes?: string;
      };
      const snapshot = await updateQcInspectionLabAndDecision(
        req.params.id,
        body
      );
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'QC_DECISION_ERROR',
        message: errObj.message || 'Unable to update QC inspection record.',
      });
    }
  });

  app.post('/api/supply-chain/advisory', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        moduleId?: 'farms_suppliers' | 'procurement_sourcing' | 'receiving_qc';
        dataScope?: DataClassificationMode;
      };
      const moduleId =
        body.moduleId === 'procurement_sourcing' ||
        body.moduleId === 'receiving_qc'
          ? body.moduleId
          : 'farms_suppliers';
      const advisory = await generateSupplyChainAdvisory(
        moduleId,
        body.dataScope === 'real_data' ? 'real_data' : 'test_data'
      );
      res.json(advisory);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 502).json({
        error: errObj.code ?? 'SUPPLY_CHAIN_ADVISORY_ERROR',
        message:
          errObj.message ||
          'Unable to generate supply chain advisory right now.',
      });
    }
  });

  // Phase 05: Packing-House Production, Cold-Chain Inventory, Export Docs & Shipping Logistics
  app.get('/api/phase05/snapshot', async (_req: Request, res: Response) => {
    try {
      const snapshot = await getPhase05Snapshot();
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: 'PHASE05_LOAD_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load Phase 05 operations snapshot.',
      });
    }
  });

  app.post('/api/phase05/packing-batches', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        sourceLotCode?: string;
        facilityName?: string;
        lineName?: string;
        grade?: string;
        cartonSpec?: string;
        rawInputKg?: number;
        targetColdRoomId?: string;
        supervisorName?: string;
        notes?: string;
      };
      const result = await createProductionBatch({
        sourceLotCode: body.sourceLotCode ?? '',
        facilityName: body.facilityName,
        lineName: body.lineName,
        grade: body.grade,
        cartonSpec: body.cartonSpec ?? '',
        rawInputKg: Number(body.rawInputKg),
        targetColdRoomId: body.targetColdRoomId,
        supervisorName: body.supervisorName,
        notes: body.notes,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'BATCH_CREATE_ERROR',
        message: errObj.message || 'Unable to create production batch.',
      });
    }
  });

  app.patch('/api/phase05/packing-batches/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        stage?: PackingLineStage;
        packedOutputKg?: number;
        cullsWasteKg?: number;
        cartonCount?: number;
        palletCount?: number;
        transferToColdRoom?: boolean;
      };
      const snapshot = await advanceOrCompleteProductionBatch(req.params.id, {
        stage: body.stage,
        packedOutputKg:
          body.packedOutputKg !== undefined ? Number(body.packedOutputKg) : undefined,
        cullsWasteKg:
          body.cullsWasteKg !== undefined ? Number(body.cullsWasteKg) : undefined,
        cartonCount:
          body.cartonCount !== undefined ? Number(body.cartonCount) : undefined,
        palletCount:
          body.palletCount !== undefined ? Number(body.palletCount) : undefined,
        transferToColdRoom: body.transferToColdRoom,
      });
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'BATCH_UPDATE_ERROR',
        message: errObj.message || 'Unable to update production batch.',
      });
    }
  });

  app.post('/api/phase05/cold-rooms/:id/telemetry', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        currentTempC?: number;
        relativeHumidityPct?: number;
      };
      const snapshot = await recordColdRoomTelemetry(req.params.id, {
        currentTempC: Number(body.currentTempC),
        relativeHumidityPct:
          body.relativeHumidityPct !== undefined
            ? Number(body.relativeHumidityPct)
            : undefined,
      });
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'TELEMETRY_ERROR',
        message: errObj.message || 'Unable to record cold-room telemetry.',
      });
    }
  });

  app.post('/api/phase05/inventory/:id/reserve', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        quantityKg?: number;
        orderCode?: string;
        actorName?: string;
      };
      const snapshot = await reserveInventoryLotForOrder(req.params.id, {
        quantityKg: Number(body.quantityKg),
        orderCode: body.orderCode ?? '',
        actorName: body.actorName,
      });
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'INVENTORY_RESERVE_ERROR',
        message: errObj.message || 'Unable to reserve inventory lot.',
      });
    }
  });

  app.post('/api/phase05/document-packets', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        linkedOrderCode?: string;
        buyerName?: string;
        buyerCountry?: string;
        destinationPort?: string;
        incoterm?: string;
        paymentTerm?: string;
        invoiceTotalUsd?: number;
        lcClauseCheckNote?: string;
      };
      const result = await createExportDocumentPacket({
        linkedOrderCode: body.linkedOrderCode ?? '',
        buyerName: body.buyerName ?? '',
        buyerCountry: body.buyerCountry ?? '',
        destinationPort: body.destinationPort ?? '',
        incoterm: body.incoterm,
        paymentTerm: body.paymentTerm,
        invoiceTotalUsd: Number(body.invoiceTotalUsd ?? 0),
        lcClauseCheckNote: body.lcClauseCheckNote,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'DOC_PACKET_CREATE_ERROR',
        message: errObj.message || 'Unable to create export document packet.',
      });
    }
  });

  app.patch('/api/phase05/document-packets/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        commercialInvoiceReady?: boolean;
        packingListReady?: boolean;
        phytoStatus?: PhytoDocStatus;
        originEur1Status?: ExportDocumentPacket['originEur1Status'];
        lcClauseCheckNote?: string;
        approveFinal?: boolean;
        actorName?: string;
      };
      const snapshot = await updateOrApproveDocumentPacket(req.params.id, body);
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'DOC_PACKET_UPDATE_ERROR',
        message: errObj.message || 'Unable to update export document packet.',
      });
    }
  });

  app.post('/api/phase05/shipments', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        bookingRef?: string;
        freightMode?: FreightMode;
        carrierName?: string;
        vesselOrFlight?: string;
        containerOrAwbNumber?: string;
        originPort?: string;
        destinationPort?: string;
        destinationCountry?: string;
        buyerName?: string;
        linkedOrderCode?: string;
        linkedPacketId?: string | null;
        totalNetWeightKg?: number;
        reeferTempSetpointC?: number;
        ventilationCbmPerHr?: number;
        etdDate?: string;
        etaDate?: string;
        notes?: string;
      };
      const result = await createShipmentBooking({
        bookingRef: body.bookingRef ?? '',
        freightMode: body.freightMode,
        carrierName: body.carrierName ?? '',
        vesselOrFlight: body.vesselOrFlight ?? '',
        containerOrAwbNumber: body.containerOrAwbNumber,
        originPort: body.originPort ?? '',
        destinationPort: body.destinationPort ?? '',
        destinationCountry: body.destinationCountry ?? '',
        buyerName: body.buyerName ?? '',
        linkedOrderCode: body.linkedOrderCode ?? '',
        linkedPacketId: body.linkedPacketId,
        totalNetWeightKg: Number(body.totalNetWeightKg),
        reeferTempSetpointC: Number(body.reeferTempSetpointC),
        ventilationCbmPerHr:
          body.ventilationCbmPerHr !== undefined
            ? Number(body.ventilationCbmPerHr)
            : undefined,
        etdDate: body.etdDate,
        etaDate: body.etaDate,
        notes: body.notes,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'SHIPMENT_CREATE_ERROR',
        message: errObj.message || 'Unable to create shipment booking.',
      });
    }
  });

  app.patch('/api/phase05/shipments/:id/milestone', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        milestoneStatus?: ShipmentMilestoneStatus;
      };
      const snapshot = await advanceShipmentMilestone(
        req.params.id,
        body.milestoneStatus as ShipmentMilestoneStatus
      );
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'SHIPMENT_MILESTONE_ERROR',
        message: errObj.message || 'Unable to advance shipment milestone.',
      });
    }
  });

  app.post('/api/phase05/advisory', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        moduleId?:
          | 'packing_house_production'
          | 'inventory_warehousing'
          | 'export_documentation'
          | 'shipping_logistics';
        dataScope?: DataClassificationMode;
      };
      const moduleId =
        body.moduleId === 'inventory_warehousing' ||
        body.moduleId === 'export_documentation' ||
        body.moduleId === 'shipping_logistics'
          ? body.moduleId
          : 'packing_house_production';
      const advisory = await generatePhase05Advisory(
        moduleId,
        body.dataScope === 'real_data' ? 'real_data' : 'test_data'
      );
      res.json(advisory);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 502).json({
        error: errObj.code ?? 'PHASE05_ADVISORY_ERROR',
        message:
          errObj.message ||
          'Unable to generate Phase 05 operations advisory right now.',
      });
    }
  });

  // Phase 06: Compliance & Traceability, Finance & Accounting, Costing & Profitability, Reports & Analytics
  app.get('/api/phase06/snapshot', async (_req: Request, res: Response) => {
    try {
      const snapshot = await getPhase06Snapshot();
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: 'PHASE06_LOAD_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load Phase 06 workspace snapshot.',
      });
    }
  });

  app.post('/api/phase06/traceability', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        farmBlockCode?: string;
        qcLotCode?: string;
        batchCode?: string | null;
        inventoryCode?: string | null;
        packetCode?: string | null;
        shipmentCode?: string | null;
        containerOrAwb?: string | null;
        buyerName?: string;
        destinationCountry?: string;
        notes?: string;
      };
      const result = await createOrSyncTraceabilityChain({
        farmBlockCode: body.farmBlockCode ?? '',
        qcLotCode: body.qcLotCode ?? '',
        batchCode: body.batchCode,
        inventoryCode: body.inventoryCode,
        packetCode: body.packetCode,
        shipmentCode: body.shipmentCode,
        containerOrAwb: body.containerOrAwb,
        buyerName: body.buyerName ?? '',
        destinationCountry: body.destinationCountry ?? '',
        notes: body.notes,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'TRACE_CREATE_ERROR',
        message: errObj.message || 'Unable to record traceability chain.',
      });
    }
  });

  app.post('/api/phase06/recall-simulations', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        direction?: 'backward_from_container' | 'forward_from_block';
        triggerQuery?: string;
        executedBy?: string;
      };
      const result = await runRecallSimulation({
        direction:
          body.direction === 'forward_from_block'
            ? 'forward_from_block'
            : 'backward_from_container',
        triggerQuery: body.triggerQuery ?? '',
        executedBy: body.executedBy,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'RECALL_SIM_ERROR',
        message: errObj.message || 'Unable to run recall simulation.',
      });
    }
  });

  app.post('/api/phase06/finance/entries', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        direction?: 'receivable_ar' | 'payable_ap';
        counterpartyName?: string;
        referenceCode?: string;
        linkedShipmentCode?: string | null;
        currency?: 'USD' | 'EUR' | 'GBP' | 'EGP';
        originalAmount?: number;
        fxRateToUsd?: number;
        dueDate?: string;
        paymentInstrument?: FinanceLedgerItem['paymentInstrument'];
        notes?: string;
      };
      const result = await createFinanceLedgerItem({
        direction:
          body.direction === 'payable_ap' ? 'payable_ap' : 'receivable_ar',
        counterpartyName: body.counterpartyName ?? '',
        referenceCode: body.referenceCode ?? '',
        linkedShipmentCode: body.linkedShipmentCode,
        currency: body.currency,
        originalAmount: Number(body.originalAmount),
        fxRateToUsd:
          body.fxRateToUsd !== undefined ? Number(body.fxRateToUsd) : undefined,
        dueDate: body.dueDate,
        paymentInstrument: body.paymentInstrument,
        notes: body.notes,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'FINANCE_CREATE_ERROR',
        message: errObj.message || 'Unable to create ledger entry.',
      });
    }
  });

  app.post('/api/phase06/finance/entries/:id/settle', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        settlementUsd?: number;
        actorName?: string;
        memo?: string;
      };
      const snapshot = await recordFinanceSettlement(req.params.id, {
        settlementUsd: Number(body.settlementUsd),
        actorName: body.actorName,
        memo: body.memo,
      });
      res.json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'FINANCE_SETTLEMENT_ERROR',
        message: errObj.message || 'Unable to post financial settlement.',
      });
    }
  });

  app.post('/api/phase06/finance/journals', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        referenceCode?: string;
        memo?: string;
        lines?: JournalEntryLine[];
        postedBy?: string;
      };
      const result = await postBalancedJournalEntry({
        referenceCode: body.referenceCode ?? '',
        memo: body.memo ?? '',
        lines: Array.isArray(body.lines) ? body.lines : [],
        postedBy: body.postedBy,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'JOURNAL_POST_ERROR',
        message: errObj.message || 'Unable to post journal entry.',
      });
    }
  });

  app.post('/api/phase06/cost-sheets', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        id?: string;
        shipmentCode?: string;
        linkedOrderCode?: string;
        buyerName?: string;
        destinationPort?: string;
        productName?: string;
        netWeightKg?: number;
        quotedMarginPct?: number;
        revenueUsd?: number;
        rawProcurementCostUsd?: number;
        packingLaborOverheadUsd?: number;
        packagingMaterialsUsd?: number;
        coldStorageLocalTransportUsd?: number;
        freightInsuranceFeesUsd?: number;
        notes?: string;
      };
      const result = await upsertShipmentCostSheet({
        id: body.id,
        shipmentCode: body.shipmentCode ?? '',
        linkedOrderCode: body.linkedOrderCode ?? '',
        buyerName: body.buyerName ?? '',
        destinationPort: body.destinationPort ?? '',
        productName: body.productName ?? '',
        netWeightKg: Number(body.netWeightKg),
        quotedMarginPct: Number(body.quotedMarginPct ?? 15),
        revenueUsd: Number(body.revenueUsd),
        rawProcurementCostUsd: Number(body.rawProcurementCostUsd),
        packingLaborOverheadUsd: Number(body.packingLaborOverheadUsd),
        packagingMaterialsUsd: Number(body.packagingMaterialsUsd),
        coldStorageLocalTransportUsd: Number(body.coldStorageLocalTransportUsd),
        freightInsuranceFeesUsd: Number(body.freightInsuranceFeesUsd),
        notes: body.notes,
      });
      res.status(body.id ? 200 : 201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'COST_SHEET_ERROR',
        message: errObj.message || 'Unable to save landed cost sheet.',
      });
    }
  });

  app.post('/api/phase06/advisory', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        moduleId?:
          | 'compliance_traceability'
          | 'finance_accounting'
          | 'costing_profitability'
          | 'reports_analytics';
        dataScope?: DataClassificationMode;
      };
      const moduleId =
        body.moduleId === 'finance_accounting' ||
        body.moduleId === 'costing_profitability' ||
        body.moduleId === 'reports_analytics'
          ? body.moduleId
          : 'compliance_traceability';
      const advisory = await generatePhase06Advisory(
        moduleId,
        body.dataScope === 'real_data' ? 'real_data' : 'test_data'
      );
      res.json(advisory);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 502).json({
        error: errObj.code ?? 'PHASE06_ADVISORY_ERROR',
        message:
          errObj.message || 'Unable to generate Phase 06 advisory right now.',
      });
    }
  });

  // Phase 08: Users & Permissions (RBAC) + Cryptographic Audit Logs
  app.get('/api/phase08/snapshot', async (_req: Request, res: Response) => {
    try {
      const snapshot = await getPhase08Snapshot();
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: 'PHASE08_LOAD_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to load Phase 08 governance snapshot.',
      });
    }
  });

  app.post('/api/phase08/users', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        fullName?: string;
        email?: string;
        title?: string;
        department?: string;
        roleId?: string;
        assignedBranches?: string[];
        aiExecutionCeiling?: AiExecutionCeiling;
        mfaEnabled?: boolean;
        actorName?: string;
      };
      const result = await inviteErpUser({
        fullName: body.fullName ?? '',
        email: body.email ?? '',
        title: body.title ?? '',
        department: body.department ?? '',
        roleId: body.roleId ?? '',
        assignedBranches: Array.isArray(body.assignedBranches)
          ? body.assignedBranches
          : [],
        aiExecutionCeiling: body.aiExecutionCeiling ?? 'draft_proposals',
        mfaEnabled: Boolean(body.mfaEnabled),
        actorName: body.actorName,
      });
      res.status(201).json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'USER_INVITE_ERROR',
        message: errObj.message || 'Unable to invite ERP user.',
      });
    }
  });

  app.patch('/api/phase08/users/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        roleId?: string;
        status?: ErpUserStatus;
        assignedBranches?: string[];
        aiExecutionCeiling?: AiExecutionCeiling;
        mfaEnabled?: boolean;
        actorName?: string;
      };
      const result = await updateErpUser(req.params.id, {
        roleId: body.roleId,
        status: body.status,
        assignedBranches: body.assignedBranches,
        aiExecutionCeiling: body.aiExecutionCeiling,
        mfaEnabled: body.mfaEnabled,
        actorName: body.actorName,
      });
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'USER_UPDATE_ERROR',
        message: errObj.message || 'Unable to update ERP user.',
      });
    }
  });

  app.put('/api/phase08/roles/:id', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        permissions?: string[];
        approvalLimitUsd?: number | null;
        actorName?: string;
      };
      const result = await updateRoleDefinition(req.params.id, {
        permissions: body.permissions,
        approvalLimitUsd:
          body.approvalLimitUsd === undefined
            ? undefined
            : body.approvalLimitUsd === null
              ? null
              : Number(body.approvalLimitUsd),
        actorName: body.actorName,
      });
      res.json(result);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'ROLE_UPDATE_ERROR',
        message: errObj.message || 'Unable to update role policy.',
      });
    }
  });

  app.post('/api/phase08/audit/verify', async (_req: Request, res: Response) => {
    try {
      const result = await verifyGovernanceAuditChain();
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: 'AUDIT_VERIFY_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to verify cryptographic audit chain.',
      });
    }
  });

  app.post('/api/phase08/audit/attest', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        actorName?: string;
        summary?: string;
      };
      const snapshot = await recordComplianceAttestation({
        actorName: body.actorName ?? '',
        summary: body.summary ?? '',
        moduleId: 'audit_logs',
      });
      res.status(201).json(snapshot);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 400).json({
        error: errObj.code ?? 'AUDIT_ATTEST_ERROR',
        message: errObj.message || 'Unable to post audit attestation.',
      });
    }
  });

  app.post('/api/phase08/advisory', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        moduleId?: 'users_permissions' | 'audit_logs';
        dataScope?: DataClassificationMode;
      };
      const moduleId =
        body.moduleId === 'audit_logs' ? 'audit_logs' : 'users_permissions';
      const advisory = await generatePhase08Advisory(
        moduleId,
        body.dataScope === 'real_data' ? 'real_data' : 'test_data'
      );
      res.json(advisory);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 502).json({
        error: errObj.code ?? 'PHASE08_ADVISORY_ERROR',
        message:
          errObj.message || 'Unable to generate Phase 08 governance advisory.',
      });
    }
  });

  // Counterparty Due Diligence Verification Module (POST /due-diligence)
  app.post(['/due-diligence', '/api/due-diligence'], async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as DueDiligenceRequest;
      const report = await runCounterpartyDueDiligence(body);
      res.json(report);
    } catch (err) {
      const errObj = err as Error & { statusCode?: number; code?: string };
      res.status(errObj.statusCode ?? 500).json({
        error: errObj.code ?? 'DUE_DILIGENCE_ERROR',
        message: errObj.message || 'Unable to run counterparty due diligence verification.',
      });
    }
  });

  app.get(
    ['/due-diligence/sanctions/status', '/api/due-diligence/sanctions/status'],
    async (_req: Request, res: Response) => {
      try {
        const store = await loadSanctionsStore();
        res.json({
          seeded: Boolean(store),
          lastRefreshedAt: store?.lastRefreshedAt ?? null,
          nextScheduledRefreshAt: store?.nextScheduledRefreshAt ?? null,
          totalEntries: store?.entries.length ?? 0,
          lists: store?.lists ?? [],
        });
      } catch (err) {
        res.status(500).json({
          error: 'SANCTIONS_STATUS_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to read sanctions list status.',
        });
      }
    }
  );

  app.post(
    ['/due-diligence/sanctions/refresh', '/api/due-diligence/sanctions/refresh'],
    async (req: Request, res: Response) => {
      try {
        const force = Boolean((req.body as { force?: boolean } | undefined)?.force ?? true);
        const result = await runDailySanctionsRefreshJob({ force });
        res.json({
          ok: true,
          refreshed: result.refreshed,
          lastRefreshedAt: result.store.lastRefreshedAt,
          totalEntries: result.store.entries.length,
          lists: result.store.lists,
        });
      } catch (err) {
        res.status(500).json({
          error: 'SANCTIONS_REFRESH_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to refresh sanctions lists.',
        });
      }
    }
  );

  app.get(
    ['/due-diligence/runs', '/api/due-diligence/runs'],
    async (_req: Request, res: Response) => {
      try {
        const runs = await listDueDiligenceRuns();
        res.json({ runs });
      } catch (err) {
        res.status(500).json({
          error: 'DUE_DILIGENCE_RUNS_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to load due diligence runs.',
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

  startSanctionsRefreshScheduler({ runIfStaleOnBoot: false });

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
