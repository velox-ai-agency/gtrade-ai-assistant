# Smart AI Trader (Smart Trade AI)

Bilingual (**English / Arabic RTL**) Agricultural Export ERP & Commercial Operations Platform built with **React 19**, **Vite**, **TypeScript**, **Tailwind CSS v4**, and an **Express (`server.ts`)** backend API layer.

---

## Key Capabilities

- **Executive & Commercial Operations**: Executive dashboard, buyer inquiries & cold-chain quotation drafting with deterministic pricing calculation, CRM customers, and task/approval workflows.
- **Lead Intelligence & Buyer Due Diligence**:
  - **Discover Buyers**: 11-criteria buyer discovery filter + **AI Net-New Buyer Lead Discovery** (`POST /api/leads/discover`), persisting candidates in `.data/custom-leads.json` with unverified (`Unknown` risk) defaults.
  - **Due Diligence Workspace**: 12-stage workflow, 7 investigation categories (A–G) with manual evidence logging, 9-category non-averaging risk matrix, human reviewer sign-off gate, and versioned reports.
  - **Lead Qualification & Outreach**: Commercial scoring (Priority A/B/C/Restricted), CRM conversion, and follow-up logs.
- **Product Master Catalog & Market Intelligence**: Fresh produce specifications, varieties, seasonal calendars, target market import regulations, tariffs, and logistics ports.
- **Supply Chain, Operations & Governance**: Sourcing & farm suppliers, packing house, cold-chain inventory, shipping & export docs, compliance traceability, finance/costing, RBAC users & audit logs.
- **Global Scoped Side AI Assistant**: Context-aware assistant across all screens supporting confirmed-action proposals (`field_edit`, `create_product`, `create_inquiry`, `create_task`, `create_lead`) with idempotent operation tracking and partial-output guards.
- **AI Workforce, Skills & Automation Workflows**: Specialist agent runs, prompt policy controls, custom playbook skills, and signed outbound webhook triggers for n8n.

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js** >= 20
- **npm** (or `bun`)

### Installation & Running
```bash
npm install
cp .env.example .env
npm run dev
```
The Express + Vite dev server starts on **port `3000`** (`http://localhost:3000`).

### Scripts
| Command | Description |
| --- | --- |
| `npm run dev` | Starts `tsx server.ts` on port `3000` (Express API + Vite HMR/middleware) |
| `npm run build` | Builds the frontend bundle (`vite build`) into `dist/` |
| `npm start` | Runs production server (`NODE_ENV=production tsx server.ts`) serving `dist/` |
| `npm run lint` | Runs strict TypeScript type-checking (`tsc --noEmit`) |

---

## Environment Modes: Demo Mode vs. Live Mode

Runtime behavior is controlled from **System Configuration** in the app UI (persisted in `.data/system-settings.json`) and server-side environment variables. **API keys and secrets are never accepted in the UI or exposed to the browser (`VITE_*`).**

### Switching to Live Mode
1. Configure the required server-side secrets in `.env` (or your hosting secret manager).
2. Open **System Configuration** inside the app (sidebar → Settings → System Configuration).
3. Set **Environment Mode** to **Live**, select your **Live AI Provider** (`Hermes Agent Gateway`, `Custom OpenAI-Compatible LLM`, or `Server Gemini AI`), enter non-secret endpoint URLs/model/timeout if applicable, click **Save**, and verify health via **Test Connection**.

> **Note:** If `HERMES_BASE_URL` (or `API_SERVER_URL`) is set and no `.data/system-settings.json` pins Demo mode, the backend defaults to **Live Mode (`hermes`)**.

---

## Everything Needed for Live Mode

### 1. Choose & Configure a Live AI Provider

Pick **one** of the three server-side AI engines supported in **Live Mode**:

#### Option A: Hermes Agent Gateway (`liveProvider: "hermes"`)
Dedicated agent gateway supporting tracked runs, tool-policy verification, and health/capability inspection.
- **Environment variables:**
  ```env
  API_SERVER_ENABLED=true
  API_SERVER_URL=https://your-hermes-gateway.example.com   # or HERMES_BASE_URL / HERMES_API_URL
  API_SERVER_KEY=your-secret-bearer-token                 # or HERMES_API_KEY
  API_SERVER_MODEL=hermes-agent                           # or HERMES_MODEL (optional)
  HERMES_RUNTIME_MODE=live                                # set to "stub" only for test harness
  HERMES_TIMEOUT_MS=15000                                 # 2000–120000 ms
  ```
- **Required Gateway Endpoints & Capabilities:**
  - `GET /health` or capability discovery exposing `run_submission`, `run_events`, and `idempotency_key` (or `/v1/runs` + `/events`).
  - `POST /v1/runs`, `GET /v1/runs/:id`, optional `POST /v1/runs/:id/cancel`.
  - Tool lockdown headers/policy reporting (`tools.terminal: false`, `tools.file: false`, `tools.web: false`) for real-data verification.

#### Option B: Custom OpenAI-Compatible LLM (`liveProvider: "custom_llm"`)
Works with OpenAI, Azure OpenAI-compatible proxies, OpenRouter, LiteLLM, vLLM, or Ollama `/v1` endpoints.
- **Environment variables:**
  ```env
  LIVE_LLM_BASE_URL=https://api.openai.com/v1
  LIVE_LLM_API_KEY=sk-...                                 # or OPENAI_API_KEY
  LIVE_LLM_MODEL=gpt-4o-mini                              # or your model ID
  ```
- Supports `customLlmBaseUrl` and `customLlmModel` edits from **System Configuration**.

#### Option C: Server Gemini AI (`liveProvider: "gemini"`)
Uses the official server-side `@google/genai` SDK (`gemini-4-hydrogen`).
- **Environment variables:**
  ```env
  GEMINI_API_KEY=your-gemini-api-key
  ```
- Also powers **AI Net-New Buyer Discovery** (`POST /api/leads/discover`), using Google Search grounding automatically when supported by the key tier and falling back transparently to model-only inference (marked unverified) if Search Grounding quota is unavailable.

---

### 2. Private Network / Localhost AI Hosts (SSRF Protection)
By default, **System Configuration** blocks saving `localhost`, `127.0.0.1`, RFC1918 private IPs (`10.*`, `172.16–31.*`, `192.168.*`), or cloud metadata addresses into `hermesBaseUrl` / `customLlmBaseUrl` / n8n webhook URLs to prevent SSRF attacks.

- **Recommended in Production:** Use public **HTTPS** URLs for remote gateways, or keep `localhost` / VPC URLs strictly inside server `.env` variables (`API_SERVER_URL`, `LIVE_LLM_BASE_URL`).
- **Local Self-Hosted Development Override:** Set `ALLOW_PRIVATE_AI_HOSTS=true` in `.env` if you need to enter local/private URLs from the UI.

---

### 3. Real Company Data Safety Gate (`real_data` Scope)
When switching the Side AI Assistant scope selector from **Test Data** to **Real Data**:
- Requests with `dataScope: "real_data"` are **blocked (`403 RUNTIME_CONTROLS_UNVERIFIED`)** until you run **Verify Runtime Controls** (`POST /api/hermes/verify-controls`) in the Side Assistant or System Configuration.
- Controls verification confirms that arbitrary terminal, filesystem, and unrestricted web tools are blocked on the active runtime (`hermes-runtime-controls.json`). Re-verification is automatically required whenever your active provider URL or model fingerprint changes.

---

### 4. Persistence & Database (`DATABASE_URL`)
- **Current Storage Adapter**: All backend state (`company-profiles.json`, `buyer-inquiries.json`, `sellable-items.json`, `crm-customers.json`, `custom-leads.json`, `catalog-custom-products.json`, `phase05/06/07/08` stores, `assistant-conversations.json`, `hermes-operations.json`, `system-settings.json`) persists cleanly as atomic JSON files inside `.data/`.
- **External Database Readiness**:
  ```env
  DATABASE_URL=postgresql://user:password@host:5432/smart_ai_trader
  ```
  **System Configuration** detects `DATABASE_URL` readiness and displays the configured target (`postgres_external` vs `local_json`), while `.data/` remains the active runtime storage backend until a PostgreSQL/Drizzle/Prisma adapter is connected for production scaling.

---

### 5. n8n & Outbound Automation Webhooks (Phase 07)
For live webhook deliveries from **Automation Workflows** to n8n or external automation services:
```env
N8N_WEBHOOK_SIGNING_SECRET=your-hmac-sha256-secret
```
- Outbound deliveries sign payloads with **HMAC-SHA256** (`N8N_WEBHOOK_SIGNING_SECRET`).
- Webhook destination URLs must be valid public `http://` or `https://` endpoints (non-private hosts unless explicitly allowed by server environment policy).

---

### 6. Hosting & Production Server Variables
```env
PORT=3000
NODE_ENV=production
APP_URL=https://your-production-domain.example.com
```
Build the frontend first and start the Express server:
```bash
npm run build
npm start
```

---

## Counterparty Due Diligence Module (`POST /due-diligence`)

Runs 6 parallel verification checks (`150s` total budget, `30s` per check, one failure never blocks the others) with timeout + single retry on every external call, 30-day raw response caching in `.data/due-diligence/cache/`, and full source audit logging:

1. **Sanctions** (`OFAC SDN`, `OFAC non-SDN`, `US Consolidated Screening List`, `UN`, `EU`, `UK OFSI`, `US UFLPA`): exact, normalized, and token similarity `>= 0.8` matching (short names match exact-only), with list version/date tracking.
2. **Domain**: WHOIS TCP with RDAP fallback (`creationDate`, `registrar`, `expiryDate`, `ageInMonths`).
3. **Email**: DNS MX lookup, free/disposable provider detection, corporate vs. personal classification, email vs. site domain comparison.
4. **Web**: public domain resolution (with private/loopback IP protection), valid HTTPS, claimed products text check, contact page detection, tech stack fingerprints.
5. **Registries**: GLEIF LEI, EU VIES VAT, and OpenCorporates (optional `OPENCORPORATES_API_KEY`).
6. **Risk News**: GDELT Doc 2.0 search for fraud, lawsuits, bankruptcy, and sanctions mentions over the last 24 months.

### Sanctions Seed, Daily Refresh & Mocked Tests
```bash
npm run seed:sanctions       # Initial download of all 7 sanctions lists into .data/due-diligence/sanctions/
npm run refresh:sanctions    # Daily cron/CLI runner (server also schedules automatic 24h refresh)
npm run test:due-diligence   # Mocked test suite covering all 6 checks, caching, retries, scoring & endpoint validation
```

---

## Remaining Manual / Prototype Feeds

1. **Customs Bill-of-Lading & Paid Credit Bureaus** (ImportYeti/Panjiva, Dun & Bradstreet/Creditsafe): Remain manual analyst evidence entries inside the Due Diligence Workspace unless third-party commercial feeds are connected.
2. **Market & Trade Intelligence Feeds** (Port customs telemetry, live freight/FX market data feeds): Use curated baseline datasets combined with AI synthesis where explicitly labeled.

---

## Security Architecture Notes

- All AI provider API keys (`GEMINI_API_KEY`, `API_SERVER_KEY`, `LIVE_LLM_API_KEY`) and webhook secrets stay strictly server-side in `server/`.
- Cross-app AI actions (`create_product`, `create_lead`, `create_inquiry`, `create_task`, `field_edit`) are validated by `server/proposalValidator.ts` and require explicit human **Apply** confirmation before mutating any record.
- Price edits, margin changes, profile confirmations, quotation approvals, and record deletions are strictly blocked from AI proposals.
