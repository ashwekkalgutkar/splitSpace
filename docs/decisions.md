# Architectural & Implementation Decisions

## Approved Decisions (from Code0 Backend Plan)

### Conventions

- Money is integer paise with INR fixed. Shared schemas enforce a maximum single amount of `10_00_00_000` paise (₹10 lakh / ₹10,00,000).
- Business dates are strict `YYYY-MM-DD` strings interpreted in `Asia/Kolkata`. `/shared` has no `Date`-based day math; created timestamps are UTC.
- Success bodies are `{ data: ... }`. Lists are `{ data: [...], nextCursor: string | null }`. Errors are `{ error: { code, message, details? } }`.
- Error codes are `SCREAMING_SNAKE` and defined once in `/shared`.
- Expense pagination uses an opaque cursor over `(date desc, _id desc)`, default limit `20`, maximum `50`.
- Expense filters are limited to `payerId`, `category`, `from`, `to`, and `includeVoided`; strict Zod rejects all others.

### Idempotency

- Scope the unique key as `{ groupId, key }`.
- Store `requestHash = sha256(method + route + canonical body)` and resulting entry IDs, never HTTP response snapshots.
- Inside the same transaction, insert the idempotency record first. On duplicate-key, abort, load the record, and replay the canonical resource with `Idempotent-Replayed: true` when hashes match.
- Hash mismatch returns `409 IDEMPOTENCY_KEY_REUSED`.
- Commit-without-response uses the same replay path.

### Ledger and reversals

- Reversal entries store `reversesEntryId`; their effect exactly negates the original entry effect.
- The shared fold receives the full entry list and resolves originals by ID.
- Expenses and settlements may each be reversed at most once. A repeated reversal returns `409 ALREADY_REVERSED`. Reversals cannot be reversed.
- `POST /expenses/:id/void` writes a reversal only. `POST /expenses/:id/replace` writes a reversal and replacement expense in one transaction. `POST /settlements/:id/void` reverses a settlement.
- Ledger repositories export no update/delete methods. Mongoose ledger pre-hooks throw on update, delete, and replace operations.
- Payer and every split participant must be current group members; otherwise return `422`.

### Scope cuts

- V1 excludes member removal, leaving a group, and invite rotation. Join is invite-code only; the group creator is owner.
- Any member may add expenses and settlements and manage recurring bills.
- A member may void or replace entries they created. The owner may void or replace any entry.

### Recurrence

- Period is the due-date calendar string `YYYY-MM-DD`.
- Monthly uses `dayOfMonth`, clamped to the month's last day. Weekly uses the weekday of `startDate`.
- Materialization never backfills before `startDate`.
- Lazy and explicit materialization catch up every missed period through today in `Asia/Kolkata`, oldest first, capped at `24` periods per call.
- Each period has its own transaction and unique `{ billId, period }`; retries and concurrent reads are safe.
- There is no failed period state: a period is either committed or did not commit.
- The entry date is the due date and its split snapshot is taken at materialization time.
- Trigger lazy materialization on group detail and balances reads, plus `POST /groups/:id/recurring/materialize`.
- The lazy `GET` side effect is intentional for free-hosting operation without cron.

### Statements

- `GET /groups/:id/statement?month=YYYY-MM` returns net-of-reversals data.
- Return `byCategory`, `byMember` with `paid`, `owed` share, and `net`, `byDay`, and entry count.
- Apply strict month boundaries on the `YYYY-MM-DD` date strings.

### Design & UI Decisions (from `docs/DESIGN.md`)

- Light mode only: dark mode is deliberately skipped because riso ink on cream paper (`#F2EAD8`) is the core visual identity.

## Implementation Decisions

- The earlier amount-cap text said ₹1 crore in error; `10_00_00_000` paise is ₹10 lakh (₹10,00,000).
- **MongoDB driver tests under Jest:** The MongoDB 7 driver dynamically imports runtime metadata while opening a connection. Jest's VM requires Node's `--experimental-vm-modules` flag for that import, so the server test script enables the flag explicitly.
- **Node16 TypeScript module resolution for CommonJS workspaces:** `server` and the shared typecheck/CJS build use `module` and `moduleResolution` set to `Node16` to avoid deprecated `node10` resolution while preserving CommonJS output based on their package scopes. `isolatedModules` is enabled for compatibility with the `ts-jest` transformer. The separate shared ESM build continues to use `ESNext` with `Bundler` resolution.
- **BigInt arithmetic in `allocateSplit` (`shared/src/splits.ts`):** Proportional share allocation computes `(BigInt(totalPaise) * BigInt(weight)) / totalWeightBig` and compares exact `BigInt` remainders so extreme weights combined with amounts near `10_00_00_000` paise never lose precision or overflow `Number.MAX_SAFE_INTEGER`.
- **Dual CJS/ESM build for `@splitspace/shared`:** `shared` emits both `dist/cjs` (for Node/Jest) and `dist/esm` (for Vite) with explicit `exports` and module-type markers so both toolchains consume `@splitspace/shared` without custom bundler shims.
- **Single-reversal uniqueness at the database layer:** `LedgerEntryModel` defines a partial unique index on `{ groupId: 1, reversesEntryId: 1 }` filtered to `type: 'reversal'`, ensuring concurrent void/replace calls cannot reverse an entry twice, alongside Mongoose pre-hooks that reject any update, replace, or delete operation.
- **Deterministic greedy debt simplification (`shared/src/simplify.ts`):** Matches the largest creditor with the largest debtor (ties broken by `userId` ascending). Because globally minimum cash-flow transfer count is NP-hard in general, greedy matching is documented as deterministic and balance-zeroing rather than globally minimal.
- **Structured stdout/stderr logging on server:** `server/src/config/logger.ts` writes JSON lines to `process.stdout`/`process.stderr` rather than `console.log`, keeping ESLint `no-console: error` enforced everywhere.
