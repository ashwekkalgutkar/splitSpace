# SplitSpace HTTP API Contract

Base path: `/api`

## Conventions

- **Auth:** JWT stored in an `httpOnly`, `SameSite=Lax` cookie named `splitspace_token`. All routes except `/api/health`, `/api/auth/register`, `/api/auth/login`, and `/api/auth/logout` require authentication (`401 UNAUTHORIZED`).
- **Money:** Integer paise (`INR`), range `1..100_000_000` (₹10 lakh / ₹10,00,000). Never floats.
- **Business dates:** Strict `YYYY-MM-DD` strings interpreted in `Asia/Kolkata`. Created timestamps are ISO-8601 UTC strings.
- **Response envelopes:**
  - Single resource: `{ "data": ... }`
  - Paginated list: `{ "data": [...], "nextCursor": string | null }`
  - Error: `{ "error": { "code": string, "message": string, "details"?: unknown } }`
- **Idempotency:**
  - `POST /api/groups/:id/expenses` and `POST /api/groups/:id/settlements` **require** an `Idempotency-Key` header (`400 IDEMPOTENCY_KEY_REQUIRED` if missing).
  - `POST /api/expenses/:id/void`, `POST /api/expenses/:id/replace`, and `POST /api/settlements/:id/void` also accept `Idempotency-Key`.
  - Retrying the same `{ groupId, key }` with an identical canonical body replays the original canonical resource with `200 OK` and header `Idempotent-Replayed: true`.
  - Reusing an `Idempotency-Key` with a different payload returns `409 IDEMPOTENCY_KEY_REUSED`.
- **Authorization & non-member isolation:** Every house-scoped read and write returns `404 NOT_FOUND` if the authenticated user is not a member of the house.
- **Error codes (`SCREAMING_SNAKE`):** `VALIDATION_ERROR`, `UNPROCESSABLE_ENTITY`, `SPLIT_RECONCILIATION_FAILED`, `INVALID_MEMBER`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `EMAIL_ALREADY_EXISTS`, `ALREADY_MEMBER`, `ALREADY_REVERSED`, `IDEMPOTENCY_KEY_REQUIRED`, `IDEMPOTENCY_KEY_REUSED`, `INVALID_INVITE_CODE`, `RATE_LIMITED`, `INTERNAL_ERROR`.

---

## Health

### `GET /api/health`
Returns `200 OK`: `{ "data": { "status": "ok" } }`.

---

## Auth (Rate-Limited)

### `POST /api/auth/register`
Body: `{ "name": string, "email": string, "password": string (min 8) }`
Returns `201 Created` + `Set-Cookie`: `{ "data": { "user": UserPublic } }`
Errors: `400 VALIDATION_ERROR`, `409 EMAIL_ALREADY_EXISTS`, `429 RATE_LIMITED`.

### `POST /api/auth/login`
Body: `{ "email": string, "password": string }`
Returns `200 OK` + `Set-Cookie`: `{ "data": { "user": UserPublic } }`
Errors: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `429 RATE_LIMITED`.

### `POST /api/auth/logout`
Clears auth cookie. Returns `200 OK`: `{ "data": { "loggedOut": true } }`.

### `GET /api/auth/me`
Returns `200 OK`: `{ "data": { "user": UserPublic } }`.

---

## Groups (Houses)

### `POST /api/groups`
Body: `{ "name": string }`
Creates a house with the creator as `owner` and generates an invite code.
Returns `201 Created`: `{ "data": GroupDetail }`.

### `GET /api/groups`
Returns `200 OK`: `{ "data": GroupSummary[] }` for houses the authenticated user belongs to.

### `POST /api/groups/join`
Body: `{ "inviteCode": string }`
Adds the authenticated user as `member`.
Returns `200 OK`: `{ "data": GroupDetail }`.
Errors: `404 INVALID_INVITE_CODE`, `409 ALREADY_MEMBER`.

### `GET /api/groups/:id`
Triggers lazy recurring bill materialization for missed periods up to today (`Asia/Kolkata`, capped at 24 periods), then returns `200 OK`: `{ "data": GroupDetail }`.

### `GET /api/groups/:id/members`
Returns `200 OK`: `{ "data": GroupMember[] }`.

---

## Expenses & Reversals

### `POST /api/groups/:id/expenses`
Headers: `Idempotency-Key: <string>` (required)
Body:
```json
{
  "payerId": "userId",
  "amountPaise": 10000,
  "description": "Groceries",
  "category": "groceries",
  "date": "2026-03-10",
  "split": { "mode": "equal", "participantIds": ["u1", "u2", "u3"] },
  "receiptNote": "Optional note"
}
```
Split modes:
- `equal`: `{ "mode": "equal", "participantIds": string[] }`
- `exact`: `{ "mode": "exact", "shares": [{ "userId": string, "amountPaise": number }] }`
- `percent`: `{ "mode": "percent", "shares": [{ "userId": string, "basisPoints": number }] }` (must sum to `10000`)
- `shares`: `{ "mode": "shares", "shares": [{ "userId": string, "weight": number }] }`

Returns `201 Created`: `{ "data": ExpenseLedgerEntry }` (or `200 OK` + `Idempotent-Replayed: true`).
Errors: `400 IDEMPOTENCY_KEY_REQUIRED`, `404 NOT_FOUND`, `409 IDEMPOTENCY_KEY_REUSED`, `422 INVALID_MEMBER | SPLIT_RECONCILIATION_FAILED`.

### `GET /api/groups/:id/expenses`
Query params (strict; unknown params rejected with `400 VALIDATION_ERROR`):
- `cursor?: string` (opaque base64url cursor over `(date desc, _id desc)`)
- `limit?: number` (default `20`, max `50`)
- `payerId?: string`
- `category?: ExpenseCategory`
- `from?: YYYY-MM-DD`
- `to?: YYYY-MM-DD`
- `includeVoided?: 'true' | 'false'` (default `'false'`)

Returns `200 OK`: `{ "data": ExpenseView[], "nextCursor": string | null }`, where `ExpenseView` extends `ExpenseLedgerEntry` with `isVoided: boolean` and optional `reversedByEntryId?: string`.

### `POST /api/expenses/:id/void`
Body: `{ "reason"?: string }`
Only the entry creator or group `owner` may void (`403 FORBIDDEN`). Writes an append-only `reversal` entry.
Returns `201 Created`: `{ "data": ReversalLedgerEntry }`.
Errors: `403 FORBIDDEN`, `404 NOT_FOUND`, `409 ALREADY_REVERSED`.

### `POST /api/expenses/:id/replace`
Body: `CreateExpenseInput & { "reason"?: string }`
Only the entry creator or group `owner` may replace (`403 FORBIDDEN`). Atomically writes a reversal for `:id` and a new replacement expense in one transaction.
Returns `201 Created`: `{ "data": { "reversal": ReversalLedgerEntry, "expense": ExpenseLedgerEntry } }`.

---

## Settlements

### `POST /api/groups/:id/settlements`
Headers: `Idempotency-Key: <string>` (required)
Body: `{ "fromUserId": string, "toUserId": string, "amountPaise": number, "date": "YYYY-MM-DD", "note"?: string }`
Returns `201 Created`: `{ "data": SettlementLedgerEntry }`.

### `GET /api/groups/:id/settlements`
Returns `200 OK`: `{ "data": SettlementView[] }` (`SettlementLedgerEntry` + `isVoided`, optional `reversedByEntryId`).

### `POST /api/settlements/:id/void`
Body: `{ "reason"?: string }`
Only creator or group `owner` may void (`403 FORBIDDEN`).
Returns `201 Created`: `{ "data": ReversalLedgerEntry }`.

---

## Balances & Debt Simplification

### `GET /api/groups/:id/balances`
Triggers lazy recurring bill materialization, folds the full append-only ledger using `foldLedger`, and computes greedy min-cash-flow transfers via `simplifyDebts` (deterministic tie-break; not guaranteed globally minimal since general min-cash-flow is NP-hard, always zeroes all balances).
Returns `200 OK`: `{ "data": { "balances": MemberBalance[], "simplifiedTransfers": SimplifiedTransfer[] } }`.

---

## Recurring Bills

### `POST /api/groups/:id/recurring`
Body: `CreateRecurringBillInput` (`monthly` requires `dayOfMonth` 1..31; `weekly` forbids `dayOfMonth`).
Returns `201 Created`: `{ "data": RecurringBill }`.

### `GET /api/groups/:id/recurring`
Returns `200 OK`: `{ "data": RecurringBill[] }`.

### `PATCH /api/groups/:id/recurring/:billId`
Body: `UpdateRecurringBillInput`.
Returns `200 OK`: `{ "data": RecurringBill }`.

### `DELETE /api/groups/:id/recurring/:billId`
Deletes the recurring template (existing materialized ledger entries remain immutable).
Returns `200 OK`: `{ "data": { "deletedId": string } }`.

### `POST /api/groups/:id/recurring/materialize`
Protected explicit trigger for idempotent catch-up materialization (max 24 missed periods per bill, oldest first).
Returns `200 OK`: `{ "data": { "materializedCount": number, "createdEntries": ExpenseLedgerEntry[] } }`.

---

## Statements & Activity

### `GET /api/groups/:id/statement?month=YYYY-MM`
Returns net-of-reversals monthly aggregates strictly bounded to `YYYY-MM-01..YYYY-MM-<lastDay>`.
Returns `200 OK`: `{ "data": { "month": string, "byCategory": [...], "byMember": [...], "byDay": [...], "entryCount": number } }`.

### `GET /api/groups/:id/activity`
Query params: `cursor?: string`, `limit?: number` (default `20`, max `50`).
Returns `200 OK`: `{ "data": ActivityItem[], "nextCursor": string | null }`.
