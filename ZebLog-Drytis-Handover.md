# ZebLog | Development handover
**Revision:** 1.1 development brief · 25 December 2026  
**Status:** Sanitized legacy baseline; not production-ready.  
**Product:** A personal, INR-denominated cryptocurrency trade ledger and portfolio tracker. Read-only exchange integration; no execution, withdrawals, investment recommendations or AI dependency.

## 1. Assignment and constraints

Import the provided project into Drytis as a new project. Preserve the existing working functionality and use a distinct ZebLog identity, not a replica of ZebPay's interface. Do not rebuild the whole application indiscriminately. Establish a staging environment and a Git repository (owner-controlled, private by default). Review actual files before planning changes.

Keep the lightweight HTML/CSS/JavaScript and Node.js architecture initially. Supabase PostgreSQL plus Supabase Auth is the target persistent store and authentication layer. Render Web Service is the intended production host; Drytis is for development and testing. Verify actual provider connectivity, supported runtimes, costs, account requirements and API contracts before deployment. No live environment, credentials or production data are supplied. Use fixture data and mock external services initially.

### Existing functionality
- Markets for BTC, SOL, ETH, USDT, XRP, BNB, DOGE, ADA and TRX; price refresh and caching; ZebPay primary and INR-converted Binance/CoinGecko fallbacks.
- Trade logger with buy/sell, timestamp, quantity, price, charges, notes and order/trade ID.
- Portfolio, holdings, coin detail, allocation/P&L charts, price alerts, analytics, transaction history and CSV/XLSX export.
- Local-first storage and retry-queue code, Supabase REST integration code, Node public market proxy and disabled experimental signed read-only ZebPay account routes.
- JSON backup. A previous LLM-based "Drive backup" request has been removed.

### Sanitization changes
- Replaced original personal login credentials with public demo credentials; removed personal seed trades.
- Isolated demo browser storage keys from legacy local storage; fresh demo starts empty.
- Disabled cloud synchronization and server-side private exchange requests; removed insecure anonymous database policy instructions.
- Removed external LLM data transfer; retained local JSON download.
- Included an example environment file with blank secrets and a gitignore.
- These are handover safeguards, not a production security implementation. Existing accounting defects, legacy integration code and UI remain for development. Do not use real financial records in this build.

## 2. Target architecture

Browser UI → authenticated Node.js API or authenticated Supabase client → Supabase Auth/PostgreSQL with restrictive RLS.
Node.js backend → public price adapters and optional read-only signed ZebPay API; secrets server-only.
GitHub → Render staging/production Web Services. Separate staging/production Supabase projects or strictly isolated environments.
If local-first is retained, scope storage and queued writes by user, explicitly handle conflicts, and never sync across identities. Treat server/DB as canonical after successful reconciliation. Do not rely upon client-side totals for validated financial records.

## 3. Development tickets

### P0-01 | Baseline and architecture
- Import and run the baseline; document stack, routes, screens, features, dependencies and test data.
- Establish reproducible start/test commands, staging URL, health endpoint and version/build identifier.
- Capture screenshots and initial defect evidence. Identify any missing or failing feature. Do not claim real provider tests from mocks.

### P0-02 | Authentication, data access and secrets
- Replace hardcoded login and browser boolean sessions with Supabase Auth. Default to an owner-approved account and no unrestricted public signup. Verify auth tokens on protected backend routes; logout, session refresh and expiry.
- Introduce user_id/ownership, migration scripts, authenticated owner-only SELECT/INSERT/UPDATE/DELETE policies, constraints and least privilege. No anonymous ledger access, no public equivalent of the former "open" policy. Do not expose service-role credentials.
- Private exchange endpoints must be authenticated, owner-authorized, GET/read-only, allowlisted and rate-limited. Verify actual signature/query formatting; keep secrets server-side. No placement/cancellation/withdrawal endpoints. Reject unsafe methods.
- Sanitize untrusted notes/imported asset fields before display; avoid injection with DOM text APIs, escape exports against formula injection, validate inputs server-side, add appropriate request limits/security headers. Redact secrets in logs.
- Keep local JSON backups, no transfer to external LLMs. Never send financial records to third parties without explicit authorization.
- Provide schema/migrations that do not destroy existing data; do not run any migration on a production database without separate approval. Rotate any previously exposed password/token outside the repository.

**Acceptance:** unauthenticated and cross-account CRUD denied, valid owner CRUD works in a disposable test database, no embedded real credentials or user records, private routes fail closed, logout and expiration prevent access.

### P0-03 | Deterministic ledger and accounting engine
- Extract accounting into independently tested module. Decimal-safe arithmetic (database numeric plus deliberate decimal handling), explicit rounding policy, deterministic chronological order with tie-breaker. Store normalized timestamps with timezone, display in Asia/Kolkata by default.
- BUY cash outflow = price × quantity + applicable INR fee and GST. SELL net inflow = price × quantity − applicable INR fee and GST. Keep gross, charges, side, net cash flow and fee currency explicitly defined; preserve exchange-provided fees, GST and TDS separately where available.
- Strict FIFO lot engine: consume only earlier eligible buy lots, allocate buy charges proportionally, track remaining lot basis, realized result = net sale proceeds minus consumed basis. Remaining cost basis ≠ purchases minus sell proceeds. Weighted remaining unit cost = remaining basis divided by remaining units. Unrealized result = current value minus remaining basis.
- Distinguish current value, cost basis, net cash invested and total realized/unrealized P&L. Missing prices are unknown/stale, not zero. Show source and age.
- Reject zero/negative values, unsupported invalid input, duplicate import IDs and overselling. Validate historical edits/deletes against later sells; report incomplete history rather than assuming zero acquisition cost. Do not silently invent charges, timestamps or IDs.
- Add unit and integration tests for multiple buys, partial sells, fee allocation, identical timestamps, decimal quantities, loss, zero balance, missing price, oversell, backdated edit/delete and re-import.

**Deterministic test fixture (INR):** Buy 2 units at 100 with fee 10 and GST 2; buy 1 at 200 with fee 4 and GST 1; then sell 1.5 at 150 with fee 4 and GST 1. Expected net sale proceeds 220, consumed FIFO cost 159, realized profit 61, remaining quantity 1.5, remaining basis 258. At a current price of 200, market value 300 and unrealized result 42. Same sale before any purchases must be rejected or flagged as incomplete history. These are synthetic accounting tests, not investment or tax advice.

### P1-01 | Transaction management and sync
- Add edit with validation, reversible/confirmed deletion, durable IDs, idempotent operations and paginated reads.
- Implement transactions/revisions, clear conflict rules, scoped queues and explicit sync state; do not resurrect acknowledged deletes or discard pending writes. Handle offline/network errors, retry and reconnection.
- CSV/XLSX/JSON export and restore; preserve source order IDs and full timestamps. Validate import before applying and report counts/errors.
- Test two devices, retry duplicates, stale edits, delete propagation, refresh/logout and large datasets. Do not claim an "always no data loss" guarantee.

### P1-02 | Read-only exchange and market adapters
- Verify documented ZebPay endpoints against authorized read-only test credentials only when user supplies them securely. Public price proxy with timeout, cache, rate-limit handling; identify source per asset. Distinguish approximate converted data from native INR prices.
- Verify actual order/fill schema, timestamps, fee currencies, partial fills, pagination and history coverage. Prefer individual fill records and stable exchange fill IDs; repeated import must be idempotent. Do not treat order-level averages as confirmed fills.
- Preview import with valid/rejected/duplicate categories and no writes until confirmed; report reconciliation discrepancies rather than guessing.
- If complete historical transactions are unavailable, implement statement-file import using synthetic sample formats first; support actual statements only after the user supplies them securely. Never transmit private API replies into public logs, support tickets or LLM prompts.
- If ZebPay requires an outbound IP allowlist, verify hosting compatibility and escalate without changing providers or buying a plan unilaterally.

### P1-03 | UX and reliability
- Preserve mobile-first Markets, Trade, Portfolio, Analytics, Alerts and Settings. Make a distinct, clean ZebLog UI; do not clone ZebPay's proprietary layout/assets.
- Show actionable loading, empty, offline, stale-price, sync and error states; responsive desktop and mobile layouts; keyboard access and useful labels.
- Clear distinctions between logging a trade and executing one.
- Split monolithic code pragmatically (API/data adapters, ledger engine, UI modules). Pin dependencies, test CDN failure or bundle needed assets.

### P2 | After core acceptance
- PWA/offline shell, background opt-in alerts, daily portfolio snapshots with coverage/price provenance, dynamically supported assets, scheduled authenticated backups and export.
- Optional financial-year reporting and tax-assistance fields only after validating current Indian rules with authoritative sources and appropriate professional review. No unsupported tax guarantees or automated tax filing.
- No AI feature unless a separately approved product need exists.

## 4. Deployment plan
1. Drytis staging: synthetic data, mocked third-party failures, no production credentials.
2. Implement and test P0 tickets; apply reviewed migration only to staging. Record test evidence and migration/rollback steps.
3. Complete P1 and integration acceptance; get approval before requesting or using real credentials and personal data.
4. Private GitHub repository with clean commit history. Render Web Service (not static site), supported Node runtime, reproducible start/build, health checks, server-only environment variables. Use secure HTTPS. Bind to the platform PORT. Configure separate Supabase auth/project credentials and callback URLs; no open RLS.
5. Confirm actual Render and Supabase tier limitations, deployment logs, external network reachability and persistence across restart. Do not deploy or incur costs without authorization.
6. User-approved data import and backup after functional/security GO. Rollback procedure must exist.

## 5. Evidence and release gates
Report for each ticket: build/commit ID, environment, test steps, expected/actual results, pass/fail/blocked, sanitized evidence, outstanding bugs and next action. Tests involving actual services must be explicitly labeled verified live or unverified. Existing documentation reports 37 headless checks but those results are historical and have not been independently reproduced in this handover.

**Gate A (P0):** Auth/RLS isolation, safe configuration, ledger fixture tests, no real-data exposure, clean runtime errors; NO-GO on any critical failure.
**Gate B (P1):** CRUD, sync, import/export, reconciliation and responsive UX acceptance; verified external service checks or explicit limitations.
**Gate C (production):** User approves credentials/data import, deployment, costs and rollback; no critical/high unresolved defects affecting ledger accuracy or security.

Do not claim task completion solely because a UI renders. Use evidence and keep the first development request limited to baseline and P0 implementation.
