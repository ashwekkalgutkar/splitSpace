# SplitSpace

[![CI](https://github.com/ashwekkalgutkar/splitSpace/actions/workflows/ci.yml/badge.svg)](https://github.com/ashwekkalgutkar/splitSpace/actions/workflows/ci.yml)

Shared expenses for people who live together.

**Live demo:** [split-space-mqqy-ten.vercel.app](https://split-space-mqqy-ten.vercel.app/)

Demo login for locally seeded data: `demo@splitspace.in` / `splitspace123`.

<!-- TODO(me): Add a short walkthrough at docs/demo.gif. -->

## Why

Flatmates lose track of who paid what. SplitSpace keeps an append-only ledger, so nobody can quietly rewrite history. Balances are always derived from that ledger, never stored.

## Features

- Rate-limited registration and login with an httpOnly JWT cookie.
- Houses with owner/member roles and invite-code joins.
- Expenses split equally, by exact paise, basis points, or weighted shares.
- Append-only expense and settlement history with reversal entries.
- Derived member balances and deterministic suggested transfers.
- Weekly and monthly recurring bills, with lazy and explicit materialization.
- Monthly statements by category, member, and day, with print styles.
- Paginated expense history and a house activity feed.

## Screens

<table>
  <tr>
    <td><img src="./client/src/assets/dashboard.png" width="360" alt="House dashboard"><br>House dashboard</td>
    <td><img src="./client/src/assets/khata.png" width="360" alt="House ledger"><br>House ledger</td>
  </tr>
  <tr>
    <td><img src="./client/src/assets/add-entry.png" width="360" alt="Add expense"><br>Add expense</td>
    <td><img src="./client/src/assets/settle-up.png" width="360" alt="Settle up"><br>Settle up</td>
  </tr>
</table>

## What's under the hood

- **Integer money and splits:** Values are integer paise; proportional splits use BigInt-backed largest-remainder allocation and stable member order. See [money.ts](./shared/src/money.ts) and [splits.ts](./shared/src/splits.ts).
- **Append-only ledger:** Entries are never edited or deleted; a reversal cancels an entry's effect, and balances are folded from the ledger. See [ledger.ts](./shared/src/ledger.ts) and [ledgerEntry.model.ts](./server/src/models/ledgerEntry.model.ts).
- **Idempotency:** Mutations hash canonical requests; same-key retries replay the original resource, while a changed payload returns 409. See [idempotency.ts](./server/src/utils/idempotency.ts).
- **Atomic writes:** Ledger and activity records are written in the same MongoDB transaction. See [expense.service.ts](./server/src/services/expense.service.ts) and [transaction.ts](./server/src/db/transaction.ts).
- **Recurring bills:** Monthly dates clamp to month-end; unique `(billId, period)` records prevent duplicate materialization. See [recurrence.ts](./shared/src/recurrence.ts) and [recurringMaterialization.model.ts](./server/src/models/recurringMaterialization.model.ts).
- **House isolation:** Membership is checked before house-scoped operations; non-members receive 404. See [group.service.ts](./server/src/services/group.service.ts).

## Architecture

```mermaid
flowchart LR
  Browser[React client] --> API[Express API]
  API --> Routes[Routes] --> Controllers[Controllers] --> Services[Services] --> Models[Mongoose models] --> DB[(MongoDB)]
  Shared[/shared: schemas, types, money and ledger functions/] --> Browser
  Shared --> Services
```

```text
shared/src/       Zod schemas, types, money, splits, ledger, recurrence
server/src/       routes, controllers, services, models, repositories
client/src/       React app, API hooks, pages, styles, assets
docs/             design, decisions, debugging log
docker-compose.yml
```

## Tech stack

- Client: React 18, Vite 6, TypeScript, TanStack Query, React Router.
- API: Node.js 20.19+, Express 4, TypeScript, Mongoose 9.
- Shared: TypeScript and Zod; fast-check for property-based tests.
- Database: MongoDB 7; server tests use MongoMemoryReplSet.
- Tests: Jest, Supertest, Vitest, Testing Library, axe-core.

## Quick start

Prerequisites: Node.js 20.19 or newer; npm; MongoDB configured as a replica set. Use Atlas or the included Docker Compose service.

```powershell
npm install
Copy-Item .env.example .env
docker compose up -d
npm run seed --workspace=@splitspace/server
```

The root `.env.example` supplies local defaults. Replace `JWT_SECRET` with a private value of at least 32 characters outside local development. The seed command resets the app collections before creating its demo data; do not run it against data you need to keep.

Run the API and client in separate terminals:

```powershell
npm run dev --workspace=@splitspace/server
```

```powershell
npm run dev --workspace=@splitspace/client
```

Vite serves the client at `http://localhost:5173` and proxies `/api` to the server on port 4000. The seeded login is `demo@splitspace.in` / `splitspace123`.

## Testing

Run all suites with `npm test`; run a workspace suite with `npm run test:shared`, `npm run test:server`, or `npm run test:client`. The latest full run passed 48 tests across 12 suites (25 shared, 17 server, 6 client). Shared tests cover paise arithmetic, split reconciliation and properties, ledger reversals, debt simplification, schemas, and recurrence. Server integration tests use an in-memory replica set for idempotency, concurrent writes, authorization isolation, recurrence, and statements. Client tests cover add-expense and settle-up flows, including accessibility checks.

## API

See the [HTTP API contract](./server/API.md).

## AI development experience

Backend and shared contracts were planned with Code0 and implemented with Antigravity. Code0 was then used for code review, impact analysis, and debugging. I reviewed the diffs and can explain each module.

<!-- TODO(me): Add docs/code0-log.md with verified Code0 activities. -->

| Activity             | What I asked Code0       | What I verified myself | Outcome           |
| -------------------- | ------------------------ | ---------------------- | ----------------- |
| TODO(me): Activity 1 | TODO(me): Prompt or task | TODO(me): Verification | TODO(me): Outcome |
| TODO(me): Activity 2 | TODO(me): Prompt or task | TODO(me): Verification | TODO(me): Outcome |
| TODO(me): Activity 3 | TODO(me): Prompt or task | TODO(me): Verification | TODO(me): Outcome |

## Known limitations

- V1 has no member removal, leaving a house, or invite-code rotation; joining uses an invite code. See [decisions.md](./docs/decisions.md).
- Currency is INR only, and the server caps a single amount at 100,000,000 paise (₹10 lakh / ₹10,00,000). See [constants.ts](./shared/src/constants.ts).
- Recurring bills materialize lazily on house-detail and balance reads, or through an explicit endpoint; catch-up is capped at 24 periods per call. See [recurring.service.ts](./server/src/services/recurring.service.ts).
- Debt simplification is deterministic greedy matching and is not guaranteed to use the globally fewest transfers. See [simplify.ts](./shared/src/simplify.ts).
- There is no real-time synchronization between clients.

## Reviewer map

| Assessment area           | Evidence                                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Technical implementation  | [shared/src](./shared/src), [server/src](./server/src), [client/src](./client/src)                                                     |
| Code quality              | [docs/decisions.md](./docs/decisions.md), [docs/DESIGN.md](./docs/DESIGN.md)                                                           |
| Problem solving           | [docs/debugging-log.md](./docs/debugging-log.md), [shared/tests](./shared/tests), [server/tests](./server/tests)                       |
| AI tool usage             | `docs/code0-log.md` — TODO(me); add the verified activity log                                                                          |
| Functionality and testing | [client/tests](./client/tests), [server/tests](./server/tests), [shared/tests](./shared/tests)                                         |
| Documentation             | [server/API.md](./server/API.md), [docs](./docs)                                                                                       |
| Independent understanding | [docs/decisions.md](./docs/decisions.md), [shared/src/ledger.ts](./shared/src/ledger.ts), [server/src/services](./server/src/services) |
