# SplitSpace: shared expenses for people who live together

Take-home for a Software Developer Intern role. Reviewers read code line by line and compare against thousands of submissions. Bar: production-grade, original, defensible. The owner must be able to explain every file.

## Non-negotiables

- MongoDB (Mongoose), Express, React (Vite), Node. TypeScript strict everywhere. npm workspaces: /server, /client, /shared (zod schemas, types, and the pure money/split library used by both sides).
- No starter templates. No TODOs, commented-out code, console.log, unused deps, or `any`. Comments explain why, not what.
- Work in small steps. After each: run lint, typecheck, tests; fix failures; STOP and explain plainly what changed and why. Never start the next phase unprompted.
- Commit per logical unit (Conventional Commits) only after owner approval.
- Non-obvious choice → append to docs/decisions.md. Bug fixed → docs/debugging-log.md (symptom, root cause, fix, regression test).
- Ownership: Backend and /shared were planned with Code0 (see docs/code0-plan.md) and implemented with Antigravity. Code0 was then used for code understanding, review and impact analysis. /client is built against the frozen contract. Never change /shared or the API shape without logging it in docs/decisions.md.

## Money rules (the core of the app)

- Money is integer paise (INR). Never floats. Never store or compute with decimals.
- Splits use the largest-remainder method with a deterministic tie-break (stable member order), so shares always sum exactly to the total.
- Split modes: equal, exact amounts, percentages (basis points, sum = 10000), shares (weights). Each validated so the parts reconcile to the total, else 422.
- Property tests (fast-check): for any valid input, sum(shares) === total; no share negative; result deterministic.

## Ledger model (append-only)

- Entries are immutable. Types: expense, settlement, reversal. Editing or deleting an expense = write a reversal and a new entry. Nothing is ever updated or removed. History is the audit trail.
- Balances are always derived by folding the ledger, never stored. Provide one pure function in /shared used by server and tests.
- Creating an entry requires an Idempotency-Key header; a retry with the same key returns the original result and never double-writes (unique index on groupId + key).
- Multi-document writes (entry plus activity record) use MongoDB transactions. Local docker-compose runs a single-node replica set; tests use MongoMemoryReplSet.

## Domain

- Users (JWT in httpOnly cookie, bcrypt, rate-limited auth). Groups ("houses") with members and roles (owner, member). Join by invite code.
- Expense: payer, amount, description, category, date, split definition, optional receipt note.
- Settlement: from → to, amount, date.
- Debt simplification: greedy min-cash-flow with deterministic tie-breaks. Document honestly that it is not guaranteed minimal in general (NP-hard) and test that it always zeroes all balances.
- Recurring bills: template (amount, split, cadence monthly/weekly, day rules including month-end clamp, e.g. 31st → last day). Materialization is idempotent per (billId, period) and runs lazily when a group is read and through a protected endpoint, so it also works on free hosting with no cron.
- Activity feed derived from the ledger plus group events.
- Monthly statement: aggregation by category, member and day for a month.
- Authorization: every query is scoped by membership. Tests must prove a non-member gets 404 and cannot read or write another house's data.

## API (/api, consistent error shape { error: { code, message, details? } })

auth/register|login|logout|me; groups (create, list, get, join, members); groups/:id/expenses (POST requires Idempotency-Key, GET paginated+filter); expenses/:id/void and replace; groups/:id/settlements; groups/:id/balances (per member + simplified transfers); groups/:id/recurring (CRUD); groups/:id/statement?month=YYYY-MM; groups/:id/activity.
Server: layered routes → controllers (thin) → services → models. Central error handler, helmet, restricted CORS, strict zod (unknown keys rejected, operator-injection safe), indexes matching query patterns, env validated at boot.
Seed script: a believable 4-person flat with ~3 months of expenses, two recurring bills, a few settlements and a void, plus a demo user.

## Tests

Jest + Supertest + mongodb-memory-server. Assert behavior: reconciliation always exact, reversal restores prior balances, idempotent retry writes once, non-member isolation, simplified transfers zero out balances, month-end recurrence, concurrency (parallel identical idempotent requests create one entry). Client: Vitest + Testing Library on add-expense and settle flows.

Design: follow docs/DESIGN.md exactly.
