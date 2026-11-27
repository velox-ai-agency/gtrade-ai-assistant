# Smart AI Trader — Implementation Backlog (v2: Hermes + intelligent screens)
### Use cases, user stories, and acceptance criteria

## إيه اللي اتغير عن النسخة السابقة

- **الـ AI بقى Hermes، مش Gemini.** الـ backend بتاع التطبيق بيكلم **Hermes API Server** (HTTP). مفيش مكالمات Gemini مباشرة، ومفيش مفتاح AI في المتصفح.
- **مساعد جنب الشاشة = أساسي** (UC-0). **والشاشات نفسها فيها ذكاء** (US-2.1 إلى US-2.4، و US-1.4)، مش مجرد زر AI ولا شات لوحده.
- **التطبيق هو المسؤول عن**: الحسابات، الحالة، الحفظ، الاعتماد، وتطبيق أي تعديل. Hermes بيقترح بس.
- جديد: سياق مشترك محدد النطاق، اقتراحات قابلة للمراجعة، وسيناريوهات انقطاع الاتصال وإعادة المحاولة (UC-0، US-2.7).
- الحسابات وأمثلة الأسعار (P1) والـ MVP زي ما كانت.

## إزاي تقرأ الملف ده

- **Use case** = عملية كاملة من أولها لآخرها. **User story** = قطعة صغيرة بتتبني وتتختبر لوحدها.
- كل story ليها **Acceptance criteria** و **Gherkin scenarios** (Given / When / Then). دي معايير قبول مكتوبة، **مش متنفذة ولا متجربة**: محدش أتمتها أو شغلها. بتتختبر يدوي أو تتحول لتيستات بعدين.
- **MVP = UC-0 و UC-1 و UC-2.** الباقي Later، مترتب حسب الاعتمادية، ومش التزام بناء.
- **التنفيذ: story واحدة في كل build.** التفاصيل في "إزاي تنفذ".
- مصطلحات: **Hermes** = خدمة Hermes شغالة وبتستقبل طلبات HTTP من الـ backend. **Proposal** = اقتراح من Hermes بصيغة منظمة، بيتعرض عليك ومش بيتطبق إلا بموافقتك. **Context packet** = البيانات اللي التطبيق بيبعتها لـ Hermes مع كل طلب.

## Hermes API Server: اللي التوثيق الرسمي بيقوله (للمرجع)

المصدر: https://hermes-agent.nousresearch.com/docs/user-guide/features/api-server (اتقرا النهارده). حاجات مهمة للتصميم:

- Endpoints: `POST /v1/chat/completions` (OpenAI-compatible، streaming SSE)، `POST /v1/responses`، `POST /v1/runs` + `GET /v1/runs/{id}` + `GET /v1/runs/{id}/events` + `POST /v1/runs/{id}/stop`، وSessions API تحت `/api/sessions/*`. `GET /health` للفحص، و`GET /v1/capabilities` عشان التطبيق يتأكد إن النسخة المثبتة فيها اللي محتاجه.
- المصادقة: `Authorization: Bearer <API_SERVER_KEY>`. المفتاح يفضل في الـ backend بس.
- `Idempotency-Key` header: متاح على chat completions وresponses وruns. في `/v1/runs` إعادة نفس الطلب بنفس المفتاح بترجّع نفس `run_id` (بيتحفظ 24 ساعة)، ولو نفس المفتاح مع محتوى مختلف بيرجع 409 `idempotency_key_conflict`. في chat completions/responses نفس المفتاح مع تغيير المحتوى بيرجع `admission_conflict`.
- حالات الأخطاء الموثقة: 503 (`runtime_draining` أو `storage_unavailable`) مع `Retry-After`، 409 `permission_denied` و`unknown_execution`، 400 `invalid_params`. حالة run ممكن تبقى `completed` أو `failed` أو `cancelled` أو `interrupted` أو `unknown`. لو الموديل خلّص الـ iteration budget الرد بيرجع `finish_reason: "length"` مع `iteration_budget_exhausted`: ده رد مفيد لكنه ناقص.
- Streaming: SSE بـ `: keepalive` كل 10 ثواني، وأحداث tool progress.
- مهم: التوثيق بيقول إن الوكيل بيشتغل **بكامل أدواته** (terminal, ملفات, web, memory, skills). ده خطر على تطبيق تجاري. محتاجين **بيئة Hermes مخصصة للتطبيق** وفيها تحكم فعلي مثبت في الأدوات والنطاق (US-0.1). **الآلية نفسها لسه مفتوحة** ومش متأكد منها من التوثيق اللي قريته.
- النموذج والمزود بيتحددوا في إعدادات Hermes. التطبيق مش بيربط الاختبارات بموديل معيّن.
- ملحوظة: Hermes ممكن يرجّع نص حر. أي "اقتراح منظم" لازم الـ backend يتحقق من شكله قبل ما يعرضه (US-0.3).

## Global build rules (تحطهم في أول أي برومبت بناء)

```
- Keep the app's existing stack (frontend and server runtime). If the app is new,
  React + TypeScript with a Node.js server is a suggested default, not a
  requirement. The browser never talks to Hermes and never holds the Hermes API
  key. The app backend is the only caller of the Hermes API Server (base URL and
  API_SERVER_KEY come from server config).
- Hermes is a reasoning and writing helper. It never owns calculations, state,
  persistence, approvals, or authority. The app backend computes, validates,
  stores, and applies changes.
- Hermes output is always a labeled suggestion. Structured output is validated by
  the backend against a schema before display. Invalid output is shown as plain
  text at most, never applied.
- Hermes never writes to the app database or calls app write operations. A
  proposal changes data only after an explicit user action in the app.
- Each Hermes request carries a context packet built by the backend: the open
  record plus only the minimum confirmed company data the task needs (see UC-0).
  An unconfirmed draft profile is sent only during profile Start and is marked
  as unconfirmed. Nothing else is sent.
- Hermes sessions are scoped per record (and per task type), so one record's
  conversation history never reaches another record.
- Do not send secrets, API keys, or other companies' data to Hermes.
- Persistence: if this app already has working storage, keep it and build on it.
  Otherwise choose a suitable option, state its setup needs and limits in this
  environment, then implement it. Browser localStorage alone is not acceptable.
  Everything the user enters must survive a page reload, including pending
  proposals and the assistant conversation.
- Languages: English is the default. Support Arabic (full RTL) and Chinese through
  translation files, with a language selector.
- This is a single-user TEST prototype with no real login. Company scoping is
  organizational only, not authorization. Approval states are workflow markers,
  not security boundaries. Label the app accordingly.
- Money rules: all price, cost, and date calculations are server-side app code,
  never Hermes output. Every price carries a currency and a unit basis (per kg,
  per carton, per pallet, ...). Distinguish per-unit costs from fixed per-shipment
  costs. State whether a margin or markup formula is used. Use decimal-safe
  arithmetic with explicit rounding rules. The user supplies which cost components
  each Incoterm covers. Never invent freight, exchange rates, or any missing input:
  if a required input is missing, block the price and ask for it.
- Hermes may explain or sanity-check app-computed numbers, but a number shown as a
  price always comes from app code.
- AI output is always a labeled draft or suggestion for human review. Never
  fabricate buyers, market data, tariffs, or statistics.
- Every Hermes request carries an operation ID and an Idempotency-Key created by
  the backend per user action. Retrying an in-flight or uncertain request checks
  and reattaches to the existing request first. The app also keeps its own
  duplicate protection (one saved result per operation), and keeps the history of
  attempts. No exactly-once guarantee is assumed.
- Only show features that actually work. No placeholder buttons, no dead
  navigation. Clean business layout, usable on mobile.
- No paid services and no public deployment in this prototype.
```

---

# MVP

> Gherkin scenarios below are written acceptance tests only. None has been automated or run. Later scope (UC-3 to UC-8) has no scenarios on purpose.
> Where a scenario says "Hermes", tests use a stub or a controlled Hermes instance, never a real model's wording. Assert structure and rules, not exact AI text.

## Test assumptions (used by the pricing scenarios)

- Currency USD, rounding half-up. The authoritative unit price is (total cost with margin/markup applied) / quantity, rounded to 4 decimals. The quotation line total is authoritative unit price x quantity, rounded to 2 decimals, so the quotation always reconciles. If this differs from the unrounded cost-based total, the breakdown shows the difference as an explicit "rounding adjustment". Screens may display the unit price to 2 decimals, but must also show the 4-decimal value that the total is based on.
- Margin = (price - cost) / price. Markup = (price - cost) / cost. The app must always state which one is applied.
- The numbers below are made-up test values, not real market costs. The user enters them in the scenario; the app never supplies them.
- Incoterm coverage is user-supplied: for these tests, FOB covers product, packaging, inland transport, export docs. CIF covers all FOB components plus freight and insurance.

**Pricing fixture P1** (item: Orange / Valencia / Class 1 / 72-count / 15kg carton)
- Per-carton costs: product 6.00 + packaging 0.80 = 6.80
- Fixed per-shipment costs: inland transport 300.00 + export docs 150.00 = 450.00
- Quantity 1,000 cartons, so cost = 6,800.00 + 450.00 = 7,250.00

**Hermes test fixture H1** (stub responses, used by the intelligence scenarios)
- Stub extraction result for the inquiry text in US-2.1: buyer "Anna Test", country "Testland", product "Orange", variety "Valencia", grade "Class 1", size "72-count", packaging "15kg carton", quantity 1000 cartons, Incoterm "CIF", destination "Test Port".
- Stub proposal format: a list of items, each with target field, proposed value, and a short reason. Tests assert the app validates and displays it, not the wording.

## UC-0 - Contextual assistant and Hermes connection
*A side assistant on every workflow screen, and the shared rules for how the app talks to Hermes. Both the assistant and the screen intelligence in UC-1 and UC-2 use this layer.*

### US-0.1 Backend-only Hermes connection with health check
**As** the exporter, **I want** the app to reach Hermes safely from the server **so that** no key is exposed and I know when AI is unavailable.
**Acceptance criteria:**
- Only the backend calls the Hermes API Server, with a bearer key from server config. The browser bundle and network calls from the browser never contain the key or the Hermes URL.
- At startup and before AI features, the backend checks `GET /health`, and `GET /v1/capabilities` for the features the app uses (for example run submission and run events). A missing feature is shown as "AI feature unavailable", not a broken button.
- The app uses a dedicated Hermes test runtime. Before any real company data or any action with external effect, the tool and scope controls that actually apply to that runtime are verified by a test (for example: a request that tries to use a terminal, file, or web tool is refused or has no such tool). The concrete mechanism is an open item, not assumed.
- If those controls cannot be verified, real data and external-effect use are blocked. Development with a stub Hermes and made-up test data is still allowed.
- The app works without Hermes for everything except the AI suggestions: manual entry, calculations, approval, and records still work.

```gherkin
@MVP @US-0.1
Feature: Backend-only Hermes connection with health check

  Scenario: The key never reaches the browser
    Given the app is running with a Hermes API key configured on the server
    When I load any page and inspect the code and network calls in the browser
    Then no Hermes API key appears
    And no request goes from the browser directly to Hermes

  Scenario: Hermes is reachable
    Given Hermes answers the health check with status "ok"
    When I open a screen with AI features
    Then the AI suggestions and the side assistant are enabled

  Scenario: Hermes is not reachable at startup
    Given Hermes does not answer the health check
    When I open a screen with AI features
    Then I see "AI is unavailable right now" on the assistant and on screen suggestions
    And every manual field, calculation, save, and approval still works

  Scenario: A required Hermes feature is missing
    Given the capabilities response does not list run submission
    When I open the assistant
    Then the app shows that this AI feature is unavailable on the connected Hermes version
    And no request is sent for that feature

  Scenario: Unverified tool controls block real data
    Given the dedicated Hermes runtime has no verified tool and scope controls
    When I try to use the app with real company data
    Then the app blocks real-data AI use and says the runtime is not verified
    And a stub Hermes with test data still works

  Scenario: Verified controls allow real-data use
    Given a test shows that terminal, file, and web tools are not usable through the app's Hermes runtime
    Then real-data AI use is allowed

  Scenario: Missing server configuration
    Given the Hermes base URL or key is not configured
    When the app starts
    Then the AI features are disabled with a clear message for the administrator
    And the rest of the app works
```

### US-0.2 Scoped context packet
**As** the exporter, **I want** Hermes to see only the record I am working on **so that** my other data stays private and its answers stay relevant.
**Acceptance criteria:**
- The backend builds the context packet, not the browser and not Hermes. It contains: the current screen name, the open record (for example the open inquiry, its chosen item, its computed price breakdown, its draft text), the minimum confirmed company data the task needs (for quote tasks: only the profile fields relevant to the quote), and the user's message if any.
- During profile Start (US-1.1, US-1.4) the packet may contain the draft answers so far, explicitly marked unconfirmed. Quote and inquiry tasks never read an unconfirmed draft profile.
- It never contains other inquiries, other quotations, other buyers, secrets, or keys.
- Hermes sessions are scoped per record and task type, using the app's record ID, so history from one record never appears in another. The assistant conversation is stored by the app per record.
- The same packet builder serves the side assistant and the in-screen intelligence, so both see the same facts.
- The assistant shows what it is looking at (for example "Inquiry #3, FOB, 1000 cartons") so the user can see the scope.
- Switching to another record changes the scope for the next request.

```gherkin
@MVP @US-0.2
Feature: Scoped context packet

  Background:
    Given a confirmed company profile
    And inquiry A for 1000 cartons FOB and inquiry B for 500 cartons CIF both exist

  Scenario: The packet contains only the open record
    Given I have inquiry A open
    When I ask the assistant "what is missing here?"
    Then the request sent to Hermes contains inquiry A and only the confirmed profile fields the task needs
    And it does not contain inquiry B
    And it does not contain any key or secret

  Scenario: The assistant shows its scope
    Given I have inquiry A open
    Then the side assistant shows that it is looking at inquiry A

  Scenario: Switching record switches scope
    Given I asked a question while inquiry A was open
    When I open inquiry B and ask another question
    Then the second request contains inquiry B and not inquiry A

  Scenario: Screen intelligence and assistant share the same facts
    Given I have inquiry A open with a computed price
    When the screen suggestions and the assistant are both requested
    Then both requests carry the same record data and the same computed price

  Scenario: Draft answers are allowed only during profile Start
    Given the company profile is still a draft
    When I use the profile Start screen hint or assistant
    Then the packet contains my draft answers marked "unconfirmed"

  Scenario: Quote tasks never read a draft profile
    Given the company profile is still a draft
    When a request for an inquiry task is built
    Then no draft profile data is included
    And the app tells me to confirm the company profile first

  Scenario: Sessions are scoped per record
    Given I asked the assistant about inquiry A
    When I ask a question on inquiry B
    Then the Hermes session used for inquiry B differs from the one for inquiry A
    And nothing from the inquiry A conversation is sent
```

### US-0.3 Side assistant that answers and proposes, never applies
**As** the exporter, **I want** an assistant beside the screen that I can ask about what I am looking at **so that** I get help without leaving my work.
**Acceptance criteria:**
- The assistant panel is on every workflow screen (company profile, inquiry, item/price, quotation, records). Desktop: beside the screen. Mobile: opens as a panel over the screen without losing the screen state.
- It answers questions about the open record, explains app-computed numbers, and points out what is missing or inconsistent. Its answers are labeled as AI suggestions.
- When it wants to change something, it returns a **proposal**: field, current value, proposed value, and reason. The proposal is validated by the backend: the field must exist on the open record and be editable in its current state, and the value must pass the same validation as manual entry.
- A proposal is shown as a before/after card with **Apply** and **Dismiss**. Nothing changes until I press Apply. Apply goes through the same app logic as a manual edit.
- A proposal can never: compute or set a price, approve or confirm anything, edit an approved quotation or confirmed profile directly, or delete a record.
- The conversation is saved per record and survives reload.

```gherkin
@MVP @US-0.3
Feature: Side assistant answers and proposes, never applies

  Background:
    Given a confirmed company profile
    And inquiry A is open with quantity 1000 cartons and an empty Incoterm

  Scenario: Ask about the open record
    When I ask the assistant "what is missing in this inquiry?"
    Then the assistant answers using inquiry A
    And the answer is labeled "AI suggestion"
    And it lists the Incoterm as missing

  Scenario: A proposal is shown, not applied
    Given Hermes proposes setting the Incoterm to "FOB" with a reason
    Then I see a before/after card: empty -> "FOB"
    And the inquiry still has an empty Incoterm
    And I see "Apply" and "Dismiss"

  Scenario: Apply goes through normal validation and saving
    Given a visible proposal setting the Incoterm to "FOB"
    When I press "Apply"
    Then the inquiry Incoterm is "FOB" and saved
    And it is still "FOB" after a reload
    And the record history shows the change as applied from an assistant proposal

  Scenario: Dismiss changes nothing
    Given a visible proposal setting the Incoterm to "FOB"
    When I press "Dismiss"
    Then the inquiry still has an empty Incoterm
    And the proposal is not shown as pending

  Scenario: Proposal for a field that does not exist is rejected
    Given Hermes proposes a change to a field "discount_percent" that the inquiry does not have
    Then the app does not show an Apply button for it
    And I see that an invalid suggestion was ignored

  Scenario: Proposal with an invalid value is rejected
    Given Hermes proposes quantity -5
    Then the app rejects the proposal with the same rule as manual entry
    And no Apply button is shown

  Scenario Outline: A proposal can never do these things
    Given Hermes returns a proposal to <action>
    Then the app does not offer to apply it
    And nothing changes in the saved data

    Examples:
      | action                                      |
      | set the unit price to 7.50                  |
      | approve the quotation                       |
      | confirm the company profile                 |
      | edit an approved quotation directly         |
      | delete an inquiry                           |

  Scenario: Stale proposal is not applied silently
    Given a visible proposal for the quantity, based on quantity 1000
    And I manually change the quantity to 1200
    When I press "Apply" on the proposal
    Then the app tells me the record changed since the proposal
    And nothing is applied until I refresh the proposal

  Scenario: Conversation survives reload
    Given I asked the assistant two questions on inquiry A
    When I reload the page and open inquiry A
    Then both questions and answers are still shown

  Scenario: Assistant is available on every workflow screen
    When I open the profile, inquiry, price, quotation, and records screens
    Then each shows the side assistant

  Scenario: Assistant on mobile keeps screen state
    Given I am on a phone-size screen with an unsaved field edit on the inquiry screen
    When I open the assistant panel and close it
    Then my unsaved field edit is still there
```

### US-0.4 Transport failures, timeouts, and safe retries
**As** the exporter, **I want** connection problems to lose nothing and never run an action twice **so that** I can trust the AI features.
**Acceptance criteria:**
- Every Hermes request has a backend-created operation ID and `Idempotency-Key` per user action. Changed input is a new action with a new ID and key.
- Two different recoveries exist and must not be mixed up:
  - **Recover / check existing request** (request in flight, or outcome uncertain): the backend checks the existing request's status (for runs, `GET /v1/runs/{id}`) and reattaches or reuses the same key. Per the Hermes docs, an identical retry with the same key can return the original run ID or replay the original answer, but only while the server still holds that record. This is not a restart.
  - **New attempt** (the earlier request ended `failed`, `cancelled`, or `interrupted`): an explicit user action that creates a new attempt ID and a new key. It never reuses the old key to "restart" a terminal run.
- The app keeps the operation history (each attempt, its key, its final state) and its own duplicate protection: one saved result per operation, and applying the same proposal twice is refused. The app does not rely on Hermes alone to prevent duplicates.
- The backend uses a timeout and shows progress while waiting (streaming progress when available). The user can stop a running request (for runs: the stop endpoint).
- Failures show a plain message and either **Check status** (uncertain or in-flight) or **Try again** (terminal failure, new attempt). User input (pasted text, typed question, edited fields) is never cleared by a failure.
- Documented error cases are handled distinctly: unreachable, timeout, 401 (bad key: shown as a setup problem, not to retry), 503 with `Retry-After` (wait, then retry), 409 conflict (key reused with different content: new action gets a new key), run status failed, cancelled, interrupted, or unknown.
- A reply that ends because the iteration budget ran out (`finish_reason: "length"`) is shown as a partial answer, clearly labeled, and nothing is applied from it automatically.
- If a request outcome is unknown, the app does not silently resend it as new work.

```gherkin
@MVP @US-0.4
Feature: Transport failures, timeouts, and safe retries

  Background:
    Given a confirmed company profile
    And inquiry A is open

  Scenario: Lost connection checks the existing request first
    Given a Hermes request for "Draft quotation" was sent and the connection dropped before an answer
    When I press "Check status"
    Then the backend looks up the existing request's status before sending anything new
    And if the request is still running or finished, the app reattaches or shows its result
    And the operation history shows one attempt

  Scenario: Reusing the same key follows Hermes replay rules
    Given the outcome of a request is uncertain
    When the backend repeats it with the same operation and Idempotency-Key
    Then it receives the original run or the original answer, or an error
    And an error is shown as is, not turned into a new attempt silently

  Scenario: Terminal failure needs an explicit new attempt
    Given the Hermes run for "Draft quotation" ended with status "failed"
    When I press "Try again"
    Then the app creates a new attempt with a new attempt ID and a new Idempotency-Key
    And the operation history lists the failed attempt and the new attempt
    And the failed attempt's key is not reused

  Scenario: App-level duplicate protection
    Given two attempts for the same operation both produced a draft
    Then the app keeps one draft as the saved result for that operation
    And the other is kept only in the operation history

  Scenario: Applying a proposal twice is refused
    Given a proposal was already applied
    When I press "Apply" on it again
    Then nothing changes and I am told it was already applied

  Scenario: Changed input gets a new key
    Given a failed request for extracting the pasted text
    When I edit the pasted text and press "Extract" again
    Then the backend sends a new Idempotency-Key

  Scenario: Timeout keeps my input
    Given the Hermes request takes longer than the configured timeout
    Then I see a timeout message and a "Check status" button
    And my pasted text and typed question are still in their boxes
    And nothing is saved or applied from the failed request

  Scenario: Progress is visible while waiting
    Given a Hermes request is running
    Then I see that the assistant is working
    And I can press "Stop"

  Scenario: Stop a running request
    Given a Hermes run is in progress
    When I press "Stop"
    Then the backend asks Hermes to stop that run
    And the screen shows "stopped" and nothing is applied

  Scenario: Hermes is draining or storage is unavailable
    Given Hermes answers 503 with a Retry-After value
    Then the app tells me AI is temporarily busy
    And does not retry before the Retry-After time
    And "Try again" becomes available after that time

  Scenario: Bad API key is a setup problem
    Given Hermes answers 401
    Then the app shows "AI connection is not set up correctly"
    And it does not offer endless retries
    And it does not show the key

  Scenario: Same key with different content conflict
    Given Hermes answers 409 for a reused key with changed content
    Then the app creates a new operation ID and key for the new content
    And it does not show the earlier answer as the answer to the new content

  Scenario Outline: Terminal run states
    Given a Hermes run ends with status <status>
    Then the app shows <shown>
    And nothing is applied automatically

    Examples:
      | status      | shown                                                  |
      | failed      | an error message and a "Try again" (new attempt) button |
      | cancelled   | "stopped" and a "Try again" (new attempt) button        |
      | interrupted | "interrupted" and a "Try again" (new attempt) button    |

  Scenario: Unknown outcome is not blindly resent
    Given a Hermes run reports status "unknown"
    Then the app tells me the outcome is not known
    And does not start a new run automatically
    And checking status or reusing the original key is offered before any new attempt
    And a new attempt needs my explicit choice

  Scenario: Partial answer when Hermes runs out of steps
    Given Hermes answers with finish reason "length" and an iteration budget error code
    Then the app shows the text labeled "partial answer"
    And no proposal from it is applicable until I ask again or confirm

  Scenario: Malformed structured output
    Given Hermes returns a proposal that is not valid JSON for the expected schema
    Then the app shows a message that the suggestion could not be read
    And shows the raw text at most as a plain AI note
    And nothing is applied

  Scenario: Manual work continues during an outage
    Given Hermes is unreachable
    When I fill the inquiry fields by hand, compute the price, and approve a quotation text I typed
    Then everything works and is saved
```

---

## UC-1 - Company profile: start, resume, confirm
*Lightweight onboarding: the exporter starts a company profile as a draft, resumes it anytime, and confirms it explicitly.*

### US-1.1 Start and resume a company draft
**As** the exporter, **I want** to start a company profile as an empty draft and answer one focused question at a time **so that** I can begin without having everything ready.
**Acceptance criteria:**
- Collects: company name, country, business activity, main products with short descriptions, target countries or regions. The user enters them; no country or product is pre-assumed.
- "I don't know yet" is a valid answer, including for target markets. Missing values stay explicitly empty, never invented.
- The draft is saved after every answer. A page reload resumes exactly where I stopped. Data is never reset silently.

```gherkin
@MVP @US-1.1
Feature: Start and resume a company draft

  Scenario: Start an empty draft with no preset values
    Given no company profile exists
    When I choose to start a company profile
    Then a draft profile is created with status "draft"
    And the app asks exactly one question, for the company name
    And no country, product, or market is pre-filled

  Scenario: Answers are saved one at a time
    Given a draft exists and the app asks for the company name
    When I answer "Test Fresh Co"
    Then the answer is saved immediately
    And the app asks the next question

  Scenario: Resume after reload
    Given a draft with the company name and country answered
    And the app is now asking for business activity
    When I reload the page
    Then the app asks for business activity again
    And my previous answers are still shown

  Scenario: "I don't know yet" stays empty
    Given the app asks for target countries or regions
    When I answer "I don't know yet"
    Then the field is stored as explicitly empty with an "unknown" marker
    And the app moves on without inventing any market

  Scenario: Empty answer is not silently accepted
    Given the app asks for the company name
    When I submit a blank answer
    Then the app asks again and saves nothing for that field
```

### US-1.2 Confirm the profile
**As** the exporter, **I want** a concise summary to correct and explicitly confirm **so that** there is a clear point where the profile becomes official.
**Acceptance criteria:**
- Confirmation is a real state transition (draft -> confirmed) with a timestamp, not just a chat reply.
- The confirmed profile is what later use cases read.

```gherkin
@MVP @US-1.2
Feature: Confirm the profile

  Scenario: Summary before confirmation
    Given all questions are answered or marked unknown
    When I finish the last question
    Then I see a summary of every field, with unknown fields shown as empty
    And I can correct any field from the summary

  Scenario: Explicit confirmation
    Given I am viewing the summary of a draft
    When I press "Confirm"
    Then the status changes from "draft" to "confirmed"
    And a confirmation timestamp is stored
    And the status is still "confirmed" after a reload

  Scenario: Drafts are not read by quotations
    Given the profile status is "draft"
    When I try to start a buyer inquiry
    Then the app tells me to confirm the company profile first
    And no inquiry is created

  Scenario: Typing "yes" in a text box does not confirm
    Given I am viewing the summary of a draft
    When I type "confirmed" in a free-text field but do not press "Confirm"
    Then the status remains "draft"
```

### US-1.3 Staged edits with version history
**As** the exporter, **I want** to edit a confirmed profile safely **so that** a half-finished edit never corrupts it.
**Acceptance criteria:**
- Edits are staged separately from the confirmed version and shown as a before/after preview. Approving applies them; canceling preserves the confirmed version.
- A simple version history lists past confirmed versions, each reopenable read-only.

```gherkin
@MVP @US-1.3
Feature: Staged edits with version history

  Scenario: Edit is staged, not applied
    Given a confirmed profile, version 1, with country "Testland"
    When I start an edit and change the country to "Otherland"
    Then the confirmed profile still shows "Testland"
    And I see a before/after preview: "Testland" -> "Otherland"

  Scenario: Approve a staged edit
    Given a staged edit changing the country to "Otherland"
    When I approve the edit
    Then the confirmed profile becomes version 2 with country "Otherland"
    And version 1 stays in the history with country "Testland"

  Scenario: Cancel preserves the confirmed version
    Given a staged edit changing the country to "Otherland"
    When I cancel the edit
    Then the confirmed profile is still version 1 with country "Testland"
    And no new version exists

  Scenario: Half-finished edit survives reload without touching the confirmed profile
    Given a staged edit that I have not approved or canceled
    When I reload the page
    Then the staged edit is still available to resume
    And the confirmed profile is unchanged

  Scenario: Past versions are read-only
    Given versions 1 and 2 exist
    When I open version 1 from the history
    Then I see its values with no edit controls
```

---

### US-1.4 Profile screen intelligence
**As** the exporter, **I want** the profile screen itself to help me complete the profile **so that** I don't have to ask for help.
**Acceptance criteria:**
- While I fill the draft, the screen can suggest a short follow-up question or point out a gap (for example a product with no description). Suggestions are inline, dismissible, and labeled "AI suggestion".
- Suggestions never fill a field by themselves. Applying one uses the proposal flow from US-0.3.
- The profile summary can show an AI "check before confirming" note listing unknowns and unclear answers. Confirming is still the user's explicit action (US-1.2).

```gherkin
@MVP @US-1.4
Feature: Profile screen intelligence

  Scenario: Inline gap hint
    Given a draft profile with a product that has no description
    When Hermes returns a hint about the missing description
    Then the profile screen shows an inline hint labeled "AI suggestion"
    And the product description field is still empty

  Scenario: Hint is dismissible
    Given an inline hint is shown
    When I dismiss it
    Then it disappears and does not come back for the same gap in this session

  Scenario: Check-before-confirming note
    Given a draft profile with target markets marked unknown
    When I open the summary
    Then I see a note listing "target markets: unknown"
    And the "Confirm" button is still a separate action that I press

  Scenario: Screen works without Hermes
    Given Hermes is unreachable
    When I fill and confirm a profile by hand
    Then every step works with no AI hints
```

---

## UC-2 - Buyer inquiry to approved quotation
*The core vertical slice: paste a buyer inquiry, extract requirements, choose the offered item, compute a price in code, draft a quotation, approve it. The screens help at each step, and the side assistant is available throughout.*

**Depends on:** UC-0 (Hermes layer and assistant) and UC-1 (a confirmed profile).

### US-2.1 Paste an inquiry and extract requirements
**As** the exporter, **I want** to paste a buyer email and have the screen extract the request and tell me what is unclear **so that** I don't retype it and I know what to ask the buyer.
**Acceptance criteria:**
- The backend sends the pasted text to Hermes (never the browser). Hermes returns: buyer name, buyer country, product, variety, grade, size, packaging, quantity, destination country/port, Incoterm, special requirements. The backend validates the structure.
- Extracted fields are shown for correction BEFORE saving. Missing fields stay explicitly empty and flagged, never invented.
- Screen intelligence: the screen flags ambiguities (for example "quantity could mean cartons or kg"), contradictions inside the email, and a short list of questions to ask the buyer. These are suggestions, not saved data.
- Each extracted value links to the sentence in the email it came from, when Hermes provides it, so I can check it.
- The pasted text and unconfirmed extraction are autosaved as a draft that survives reload. An inquiry record is created only when I press "Save inquiry".

```gherkin
@MVP @US-2.1
Feature: Paste an inquiry and extract requirements

  Background:
    Given a confirmed company profile exists

  Scenario: Extract a complete inquiry
    Given I paste this inquiry:
      """
      Hello, this is Anna Test from Sample Imports in Testland.
      We need 1,000 cartons of Valencia oranges, Class 1, 72-count,
      15kg cartons, CIF Test Port. Please quote.
      """
    And Hermes returns the stub result H1
    When I press "Extract"
    Then the backend calls Hermes, not the browser
    And I see buyer name "Anna Test" and buyer country "Testland"
    And I see product "Orange", variety "Valencia", grade "Class 1", size "72-count"
    And I see packaging "15kg carton" and quantity "1000 cartons"
    And I see Incoterm "CIF" and destination "Test Port"
    And no inquiry record exists until I press "Save inquiry"
    And the pasted text and unconfirmed extraction are autosaved as a draft

  Scenario: Missing fields stay empty
    Given I paste an inquiry that does not mention grade, size, or Incoterm
    When I press "Extract"
    Then grade, size, and Incoterm are shown as empty and flagged "missing"
    And no value is guessed for them

  Scenario: Questions to ask the buyer
    Given the extraction left grade and Incoterm empty
    Then the screen suggests questions for the buyer about grade and Incoterm
    And the suggestions are labeled "AI suggestion"
    And they are not saved as inquiry data

  Scenario: Ambiguity is flagged, not resolved
    Given I paste an inquiry that says "we need 1000 oranges per week" without a unit
    When I press "Extract"
    Then the quantity is flagged as ambiguous
    And the quantity field is not filled with a guess

  Scenario: Contradiction inside the email is flagged
    Given I paste an inquiry that says "FOB" in one place and "CIF" in another
    When I press "Extract"
    Then the screen flags the contradiction and shows both quotes
    And the Incoterm field is left for me to choose

  Scenario: I correct a field before saving
    Given extracted quantity is "1000 cartons" but the email said 1,200
    When I change the quantity to 1200 and press "Save inquiry"
    Then the saved inquiry has quantity 1200 cartons

  Scenario: Inquiry survives reload
    Given I saved an inquiry
    When I reload the page
    Then the inquiry is still listed with its corrected fields

  Scenario: Extraction failure does not lose the pasted text
    Given the Hermes call fails
    When I press "Extract"
    Then I see an error message and a "Check status" or "Try again" button
    And the pasted text is still in the box
    And no inquiry is saved

  Scenario: Timed-out extraction is checked before a new one starts
    Given the first extraction request timed out
    When I press "Check status" with the same pasted text
    Then the existing request is checked first
    And the app saves at most one inquiry from this operation

  Scenario: Empty text
    Given I paste an empty text
    When I press "Extract"
    Then the app asks me to paste an inquiry and sends nothing to Hermes
```

### US-2.2 Choose the offered item
**As** the exporter, **I want** to choose what to offer **so that** the quotation matches a real sellable item.
**Acceptance criteria:**
- I can pick a catalog item if one exists, or define the item inline: product, variety, grade, size, packaging (e.g. Orange / Valencia / Class 1 / 72-count / 15kg carton). A combination is one sellable item, not an unrelated new product.
- Optional: I can load a small, clearly labeled TEST DATA fixture set (6-8 sample produce items) to try the flow without data entry. Fixtures load only when I ask, and every fixture is visibly labeled.

```gherkin
@MVP @US-2.2
Feature: Choose the offered item

  Scenario: Define an item inline
    Given a saved inquiry and an empty catalog
    When I define an item with product "Orange", variety "Valencia" and grade "Class 1"
    And I set size "72-count" and packaging "15kg carton"
    Then the item is saved as one sellable item
    And it can be selected for this inquiry

  Scenario: Same product, different packaging
    Given the item Orange / Valencia / Class 1 / 72-count / 15kg carton exists
    When I define Orange / Valencia / Class 1 / 72-count / 10kg carton
    Then both items are listed under the product "Orange"
    And product "Orange" is not duplicated

  Scenario: Pick from the catalog
    Given the catalog has items
    When I select one for the inquiry
    Then the inquiry shows the chosen item

  Scenario: Fixtures never load by themselves
    Given I open the app for the first time
    Then the catalog is empty
    And no TEST DATA items exist

  Scenario: Load labeled test fixtures on request
    When I press "Load test data"
    Then 6 to 8 sample items appear
    And each is visibly labeled "TEST DATA"

  Scenario: Incomplete item definition
    When I try to save an item without a product name
    Then it is rejected with a message and not saved
```

### US-2.2b Item and pricing screen intelligence
**As** the exporter, **I want** the item and price screen to warn me about gaps and explain the numbers **so that** I catch mistakes before quoting.
**Acceptance criteria:**
- The screen can suggest a match between the inquiry and a catalog item, and flag mismatches (for example the inquiry says 10kg carton but the chosen item is 15kg carton).
- The screen can list which required inputs are still missing for the chosen Incoterm, based on the user-supplied Incoterm coverage.
- After the app computes a price, Hermes can explain the breakdown in plain language using ONLY the numbers provided by the app. It can flag questions for me to check (for example "freight looks entered as per carton, not per shipment"). It never produces or changes a number.
- The numbers in an explanation are checked by the backend against the computed values. A mismatch means the explanation is not shown.

```gherkin
@MVP @US-2.2b
Feature: Item and pricing screen intelligence

  Background:
    Given a confirmed company profile
    And pricing fixture P1 with FOB, quantity 1000 cartons, markup 20%

  Scenario: Packaging mismatch is flagged
    Given the inquiry says "10kg cartons"
    And the chosen item is "Orange / Valencia / Class 1 / 72-count / 15kg carton"
    Then the screen shows a mismatch hint comparing "10kg carton" and "15kg carton"
    And the chosen item is not changed automatically

  Scenario: Missing inputs listed for the Incoterm
    Given Incoterm "CIF" and no freight or insurance entered
    Then the screen lists freight and insurance as missing inputs
    And the price stays blocked

  Scenario: Explanation uses only app numbers
    Given the app computed total price 8700.00 USD and unit price 8.7000 USD per carton
    When I ask the screen to explain the price
    Then the explanation mentions 8700.00 USD and 8.7000 USD per carton
    And every number in it matches a number computed by the app
    And it is labeled "AI explanation"

  Scenario: Explanation with a wrong number is dropped
    Given Hermes returns an explanation containing a total of 9100.00 USD
    Then the app does not show that explanation
    And it shows that the explanation could not be verified

  Scenario: Hermes cannot unblock a blocked price
    Given Incoterm "CIF" and no freight entered
    When Hermes proposes freight of 1200.00 USD
    Then the app does not accept it as a cost input
    And the price stays blocked until I enter freight myself
```

### US-2.3 Compute the price in code
**As** the exporter, **I want** the price calculated transparently **so that** I can trust and explain the number.
**Acceptance criteria:**
- Server-side app code (not Hermes or any LLM) computes the price for the chosen item, quantity, and Incoterm.
- Every price shows its currency and unit basis (per kg, per carton, ...), separates per-unit costs from fixed per-shipment costs, and states whether margin or markup was applied.
- I supply which cost components the chosen Incoterm covers. If a required input is missing (e.g. freight for CIF), the price is blocked and I am asked for it. Freight and exchange rates are never invented.
- The full calculation breakdown is visible, decimal-safe, with explicit rounding. Changing quantity or Incoterm recomputes correctly.

```gherkin
@MVP @US-2.3
Feature: Compute the price in code
  # Uses pricing fixture P1 and the test assumptions above.

  Background:
    Given item "Orange / Valencia / Class 1 / 72-count / 15kg carton"
    And per-carton costs: product 6.00 USD, packaging 0.80 USD
    And fixed per-shipment costs: inland transport 300.00 USD, export docs 150.00 USD
    And I defined that FOB covers product, packaging, inland transport, export docs

  Scenario: FOB price with markup
    Given Incoterm "FOB", quantity 1000 cartons, markup 20%
    When I compute the price
    Then total cost is 7250.00 USD
    And the total price is 8700.00 USD
    And the unit price is 8.7000 USD per carton
    And the breakdown shows per-carton costs 6800.00 and fixed costs 450.00 separately
    And the screen states "markup 20% on cost"

  Scenario: Same cost with margin gives a different price
    Given Incoterm "FOB", quantity 1000 cartons, margin 20%
    When I compute the price
    Then the total price is 9062.50 USD
    And the authoritative unit price is 9.0625 USD per carton, displayed as 9.06
    And 9.0625 x 1000 = 9062.50, so the quotation line reconciles with no rounding adjustment
    And the screen states "margin 20% on price"

  Scenario: CIF requires user-supplied freight and insurance
    Given Incoterm "CIF", quantity 1000 cartons, markup 20%
    And I defined that CIF covers FOB components plus freight and insurance
    And freight and insurance are not entered
    When I compute the price
    Then the price is blocked
    And the app asks me for freight and insurance
    And no freight or insurance value is invented

  Scenario: CIF price with supplied inputs
    Given Incoterm "CIF", quantity 1000 cartons, markup 20%
    And freight 1200.00 USD and insurance 100.00 USD as fixed per-shipment costs
    When I compute the price
    Then total cost is 8550.00 USD
    And the total price is 10260.00 USD
    And the unit price is 10.2600 USD per carton

  Scenario: Changing quantity recomputes fixed costs correctly
    Given the FOB markup 20% price for 1000 cartons is shown
    When I change the quantity to 2000 cartons
    Then total cost is 14050.00 USD, from 13600.00 per-carton and 450.00 fixed
    And the total price is 16860.00 USD
    And the unit price is 8.4300 USD per carton

  Scenario: Rounding adjustment keeps the quotation line reconciled
    Given Incoterm "FOB", quantity 1001 cartons, markup 20%
    When I compute the price
    Then total cost is 7256.80 USD
    And the unrounded price is 8708.16 USD
    And the authoritative unit price is 8.6995 USD per carton
    And the quotation line total is 8.6995 x 1001 = 8708.20 USD
    And the breakdown shows a rounding adjustment of 0.04 USD

  Scenario: Changing Incoterm recomputes
    Given the FOB price is shown
    And no freight value and no insurance value have been entered
    When I switch the Incoterm to CIF
    Then the price becomes blocked
    And the app asks for both freight and insurance

  Scenario: Missing currency or unit basis blocks the price
    Given a cost has no currency or no unit basis
    When I compute the price
    Then the price is blocked and names the cost that is incomplete

  Scenario: No exchange rate is invented
    Given the buyer wants a quote in EUR and costs are in USD
    And no exchange rate is entered
    When I compute the price
    Then the price is blocked and asks for an exchange rate

  Scenario Outline: Invalid numbers are rejected
    When I enter <field> as <value>
    Then the input is rejected with a message
    And no price is computed

    Examples:
      | field            | value |
      | product cost     | -1.00 |
      | quantity         | 0     |
      | quantity         | -5    |
      | margin           | 100%  |
      | margin           | 120%  |
      | markup           | -10%  |

  Scenario: No AI call is used for arithmetic
    When I compute any price
    Then the numbers come from server-side code
    And no request is sent to Hermes for the calculation
```

### US-2.4 Quotation draft with screen intelligence
**As** the exporter, **I want** a professional quotation email drafted from the computed numbers and checked against them **so that** I only review it.
**Acceptance criteria:**
- The backend sends Hermes the computed price and the saved inquiry data. The draft uses only those. It must not invent prices, costs, terms, or availability.
- The draft is labeled as AI-generated and editable before any approval.
- Screen intelligence: a consistency check compares the draft text with the computed values (price, quantity, Incoterm, currency, unit basis) and with the inquiry. It lists issues such as a number in the text that differs from the computed price, or a promise the data does not support (delivery date, payment terms).
- The check is advisory. The consistency check never edits the text itself. A fix is shown as a proposal (US-0.3).

```gherkin
@MVP @US-2.4
Feature: Quotation draft with screen intelligence

  Scenario: Draft uses computed numbers only
    Given a computed price of 8.7000 USD per carton and 8700.00 USD total, FOB, 1000 cartons
    When I press "Draft quotation"
    Then the draft states 8.7000 USD per carton, 8700.00 USD total, FOB, 1000 cartons
    And it contains no other price, discount, payment term, or delivery date
    And it is labeled "AI-generated draft"

  Scenario: Cannot draft without a complete price
    Given the price is blocked
    When I look at the "Draft quotation" action
    Then it is disabled and explains that the price is incomplete

  Scenario: Draft is editable
    Given a generated draft
    When I edit the text and save
    Then the edited text is stored and still labeled as originally AI-generated

  Scenario: Unknown facts are not invented
    Given the inquiry has no delivery date
    When the draft is generated
    Then the draft does not promise a delivery date or availability

  Scenario: Consistency check catches a wrong number
    Given the computed total is 8700.00 USD
    And I edited the draft text to say 8,900.00 USD
    When the consistency check runs
    Then the screen lists the difference between 8,900.00 USD and the computed 8700.00 USD
    And the draft text is not changed by the check

  Scenario: Consistency check catches an unsupported promise
    Given the inquiry has no delivery date
    And the draft text says "delivery within 10 days"
    When the consistency check runs
    Then the screen flags the delivery promise as unsupported by the data

  Scenario: Suggested fix is a proposal
    Given the consistency check flagged a wrong number
    Then the fix is shown as a before/after proposal with Apply and Dismiss
    And the draft text is unchanged until I press Apply

  Scenario: Draft failure keeps the work
    Given the Hermes call fails during drafting
    Then I see an error and "Check status" or "Try again"
    And the existing draft text, if any, is unchanged
```

### US-2.5 Approve the quotation
**As** the exporter, **I want** approval to be a real decision **so that** nothing counts as approved by accident.
**Acceptance criteria:**
- States: Draft -> Approved, with a timestamp. (In this no-login prototype, approval is a workflow state, not an identity check.)
- Approval stores a snapshot of every input at that moment: item, costs, margin/markup, currency, quantity, Incoterm. Later cost edits never change an approved quotation.
- An approved quotation is locked. Editing creates a new version; the approved version stays readable with its snapshot.

```gherkin
@MVP @US-2.5
Feature: Approve the quotation

  Scenario: Approve with snapshot
    Given a draft quotation, version 1, FOB, 1000 cartons, markup 20%, total 8700.00 USD
    When I press "Approve" and confirm
    Then the status changes from "draft" to "approved" with a timestamp
    And a snapshot stores item, per-carton costs, fixed costs, and markup
    And the snapshot also stores currency, quantity, Incoterm, price, and the quotation text

  Scenario: Later cost edits do not change an approved quotation
    Given quotation version 1 is approved with total 8700.00 USD
    When I change the product cost from 6.00 to 7.00 in the catalog
    Then version 1 still shows total 8700.00 USD from its snapshot

  Scenario: Approved quotation is locked
    Given quotation version 1 is approved
    Then its fields and text have no edit controls

  Scenario: Editing creates a new version
    Given quotation version 1 is approved
    When I choose "Create new version" and change the quantity to 2000
    Then version 2 is created with status "draft"
    And version 1 remains approved and readable with its snapshot

  Scenario: No accidental approval
    Given a draft quotation
    When I press "Approve" and then cancel the confirmation
    Then the status remains "draft"

  Scenario: Cannot approve incomplete work
    Given the price is blocked or the draft text is empty
    Then "Approve" is disabled and explains what is missing

  Scenario: Honest labeling
    Then the app states that approval is a workflow state in a test prototype without login
    And it does not claim that only the owner can approve
```

### US-2.6 Reopen saved records
**As** the exporter, **I want** a list of all inquiries and quotations **so that** I can return to any of them.
**Acceptance criteria:**
- One list shows every inquiry and quotation with its current state.
- Reopening shows the full detail: extracted fields, chosen item, calculation breakdown, draft text, snapshot, and version history.

```gherkin
@MVP @US-2.6
Feature: Reopen saved records

  Scenario: List shows everything with state
    Given 2 inquiries, one with an approved quotation and one with a draft
    When I open the records list
    Then I see both inquiries with their states "approved" and "draft"

  Scenario: Reopen full detail after reload
    Given an approved quotation with 2 versions
    When I reload the page and open it from the list
    Then I see the extracted fields and the chosen item
    And I see the calculation breakdown and the draft text
    And I see the snapshot and the version history

  Scenario: Empty state
    Given no inquiries exist
    When I open the records list
    Then I see an empty-state message and no placeholder rows
```

### US-2.6 Reopen saved records
**As** the exporter, **I want** a list of all inquiries and quotations **so that** I can return to any of them.
**Acceptance criteria:**
- One list shows every inquiry and quotation with its current state.
- Reopening shows the full detail: extracted fields, chosen item, calculation breakdown, draft text, snapshot, and version history, and the saved assistant conversation for that record.

```gherkin
@MVP @US-2.6
Feature: Reopen saved records

  Scenario: List shows everything with state
    Given 2 inquiries, one with an approved quotation and one with a draft
    When I open the records list
    Then I see both inquiries with their states "approved" and "draft"

  Scenario: Reopen full detail after reload
    Given an approved quotation with 2 versions
    When I reload the page and open it from the list
    Then I see the extracted fields and the chosen item
    And I see the calculation breakdown and the draft text
    And I see the snapshot and the version history

  Scenario: Assistant conversation reopens with the record
    Given inquiry A has an assistant conversation
    When I reopen inquiry A from the list
    Then the conversation is shown again

  Scenario: Empty state
    Given no inquiries exist
    When I open the records list
    Then I see an empty-state message and no placeholder rows
```

### US-2.7 Assistant and approved records
**As** the exporter, **I want** the assistant to help with approved quotations without changing them **so that** the approved record stays trustworthy.
**Acceptance criteria:**
- On an approved quotation the assistant can answer and explain from the snapshot. Its proposals can only start "Create new version" (US-2.5), never edit the approved version.
- Applying a proposal to a new draft version follows the normal draft rules.

```gherkin
@MVP @US-2.7
Feature: Assistant and approved records

  Scenario: Questions on an approved quotation use the snapshot
    Given quotation version 1 is approved with total 8700.00 USD
    When I ask the assistant "what margin did we use?"
    Then the answer is based on the snapshot of version 1
    And it is labeled "AI suggestion"

  Scenario: Proposals cannot edit the approved version
    Given quotation version 1 is approved
    When the assistant suggests changing the quantity to 2000
    Then the app offers only "Create new version with this change"
    And version 1 stays unchanged and locked

  Scenario: New version created from a proposal
    Given quotation version 1 is approved
    When I accept the suggestion to create a new version with quantity 2000
    Then version 2 is created with status "draft" and quantity 2000
    And version 1 remains approved with its snapshot
```

**MVP checkpoint (after the last story):** run UC-1 once, then UC-2 end to end twice with different inquiries, reloading the page at random points. Also run it once with Hermes stopped. Nothing is lost, no price is computed without complete inputs, no AI suggestion is applied without a press on Apply, and every approved quotation keeps its snapshot. Scenarios are checked by hand against the app unless you later choose to automate them.

---

# Later (not MVP — dependency order, no build commitment yet)

Each becomes full stories with acceptance criteria only when its dependency is working.

| # | Use case | Depends on | Example stories |
|---|---|---|---|
| UC-3 | Catalog depth & customer specs | UC-1 | reusable product/variety/grade/size/packaging catalog; a buyer's spec (grade, labeling, quality) saved and auto-applied to his quotations |
| UC-4 | CRM & buyer records | UC-2 | a buyer record created from an inquiry; full interaction history per buyer |
| UC-5 | Buyer due diligence | UC-4 | AI risk hypotheses (via Hermes), each labeled UNVERIFIED with evidence or "no evidence found"; a critical risk is never hidden by an average score |
| UC-6 | Sales orders & profitability | UC-2, UC-3 | approved quotation converts to a sales order; actual costs recorded; profit computed from actuals, not the original quote |
| UC-7 | Market intelligence | UC-3 | 3-5 candidate markets per product as labeled research hypotheses with checks needed; no invented tariffs or statistics |
| UC-8 | Export docs & logistics | UC-6 | proforma and shipping document drafts from order data; status tracking per shipment |

---

# إزاي تنفذ

1. **حافظ على الـ stack الموجود.** مش مطلوب إعادة كتابة لـ Node أو React. أي أداة بناء ممكنة (AI Studio Build أو Claude Code أو غيرهم) طالما الـ backend بتاعك يقدر يوصل لخدمة Hermes بأمان. **توصيتي: Claude Code على الريبو الحقيقي** لأنه بيتعامل مع ملفات كتير وتيستات، لكنها توصية مش شرط. الشرط الأساسي لأي أداة: Hermes شغال في مكان reachable من الـ backend بس، ومؤمّن بمفتاح، مش مفتوح للإنترنت. ممكن تبدأ بـ stub لـ Hermes (رد ثابت) عشان تبني الشاشات قبل ما Hermes الحقيقي يبقى جاهز.
2. **جهّز Hermes الأول (مرة واحدة، مش story):** شغّل API server (`API_SERVER_ENABLED` و`API_SERVER_KEY`) واختبر `/health` و`/v1/capabilities` على نسختك المثبتة. اتأكد بتجربة فعلية إن بيئة Hermes المخصصة للتطبيق أدواتها ونطاقها متحكم فيهم. لو مش متأكدين، التطوير بـ stub وبيانات تجريبية بس، ومفيش بيانات حقيقية ولا أفعال خارجية.
3. **ابني story واحدة في المرة بالترتيب:** US-0.1، US-0.2، US-0.3، US-0.4 (أساس الاتصال والمساعد)، بعدين UC-1، بعدين UC-2. الصق Global build rules + Test assumptions + نص الـ story بالـ Gherkin بس. لو شرط فشل، اطلب إصلاحه قبل أي story جديدة.
4. **لو بتكمل على تطبيق موجود:** استخدم التخزين الموجود. لو جديد، خلي الوكيل يقترح التخزين ويوضح حدوده الأول.
5. **بعد آخر story في UC-2:** نفّذ الـ MVP checkpoint.
6. **خلصت؟** ابعتلي، وأنا أكتب UC-3 بنفس التفصيل.

---

## نقاط مفتوحة محتاجة تأكيد قبل البناء

- هل نسخة Hermes عندك فيها API server و`/v1/runs` و`Idempotency-Key`؟ (يتأكد من `/v1/capabilities`.)
- إزاي هنتحكم فعلياً في أدوات Hermes ونطاقه للتطبيق؟ التوثيق بيقول الوكيل بيستخدم كامل أدواته. الآلية لسه مفتوحة ولازم تتجرب (US-0.1). لحد ما تتأكد: stub وبيانات تجريبية بس.
- مكان تشغيل Hermes: لازم يكون reachable من الـ backend بس، مش من الإنترنت.
- Hermes بيرجّع نص: شكل الـ proposals المنظم (JSON) بيتفرض بالـ prompt وبيتحقق منه الـ backend، مش مضمون من Hermes نفسه.

---

مصادر:
- Hermes API Server: https://hermes-agent.nousresearch.com/docs/user-guide/features/api-server
- https://code.claude.com/docs/en/overview
