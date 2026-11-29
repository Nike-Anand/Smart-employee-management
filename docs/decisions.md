# Implementation decisions

Decisions taken while implementing the functional spec, in dependency order. Update this file when a decision changes.

## D-01 One login, role-routed portals
The spec is contradictory (four separate logins vs one login). Implemented one `/login`; the server issues a session with the user's role and the client redirects to `/admin`, `/hr`, `/manager` or `/employee`. Keeps a single credential source and a single guard.

## D-02 Authentication transport
Employee ID **or** email plus bcrypt password, HTTP-only session cookie, server-side `express-session` with a SQLite-backed store (`session_store`), 30-minute rolling expiry, session-id regeneration on login, `secure` cookie in production. Failed attempts and lockout duration come from the `settings` table (defaults 5 attempts / 15 minutes).

## D-03 Password reset hierarchy
- Admin may reset any account.
- Manager may reset only their direct reports.
- HR may reset only employees in their own branch.
- Managers and HR accounts can only be reset by an admin.
- Employees cannot reset anyone; they change their own password with the current password.

Enforced in `POST /backend/api/users/reset_password`; the response describes the policy on 403.

## D-04 Temporary passwords and forced change
Reset issues a one-time temporary password (or a custom 8+ character password) and sets `users.must_change_password`. While set, every API route except login/check-session/logout/change/reset returns **428 PASSWORD_CHANGE_REQUIRED**; the client renders a blocking change-password screen and cannot bypass it by URL.

## D-05 Self-service recovery
`/forgot-password` issues a random 32-byte token, stores only its SHA-256 hash with a 30-minute expiry and single use, and invalidates earlier tokens. In development the reset link is returned in the response for testing; production delivery waits on email (T-12.3) and must not return the token.

## D-06 Organisation scoping
Admin sees all; HR is scoped to `users.branch_id` (India/UAE demo branches); manager to direct reports (`manager_id`); employee to self. Applied server-side in employee, attendance, leave, summary, profile and payslip routes. Branches and onboarding batches are seeded and shown on records; CRUD UI is still pending (T-2.9).

## D-07 Leave approval
Interim single-level approval by the reporting manager (admin override), with balance check and deduction. The spec's HR finalisation step is not implemented yet (T-4.5), so a manager approval is final until then.

## D-08 Notifications
In-app `notifications` table with unread counts and a polling bell. Triggers implemented: leave submit/decision/cancel. Email and other triggers are pending (T-9.1, T-12.3).

## D-09 No Refine
Refine was mounted but unused and shipped a permissive RBAC provider. Removed the wrapper, providers, resources and dependencies; routing, guards and data access are first-party (`src/api`, `AuthContext`, `ProtectedRoute`). This removed ~480 kB from the bundle.

## D-10 Demo fixtures
Seed users and credentials are development fixtures, inserted once (idempotent seed) and documented in README. Demo credentials are shown on the login page only in development builds; production must disable or rotate these accounts (SEC-07).

## D-12 Attendance source and rules
`time_logs` is the authoritative source for attendance. Each clock-in/out pair is a session; multiple sessions per day are summed. The engine: first clock-in after `working_hours_start + grace_minutes` = late; total below 4h = half_day; no sessions on a past working day with no approved leave = absent; approved leave = on_leave; holidays and `weekly_offs` are never marked absent. Legacy seeded attendance rows were backfilled into time logs so recomputation does not erase history.

## D-13 Regularization approval
Employees request a correction for a past date with a reason and corrected times. Requests are approved or rejected by their manager, or by HR within their branch, or by an admin; approval writes the attendance row, records approver/acted time and notifies the employee. A mandatory manager→HR second step is still pending (T-4.5 interlock).

## D-15 Leave policy
Paid leave uses per-year balances by type (Casual 12, Sick 10, Earned 15, Maternity/Paternity 60; Unpaid exempt). Day counts skip holidays and weekly offs; half-day is 0.5 for a single date. Requests are rejected on overlap or insufficient paid balance. Approval is two-level: the reporting manager approves first (request stays `pending` with `manager_approved_at`), then HR finalises (`approved`, `hr_approved_at`); an admin may override the manager step. Balance consumption, attendance marking and notifications happen only on final approval. Requests with no reporting manager route to branch HR (employee) or admin (manager/HR); managers cannot approve their own leave.

## D-16 Open items (closed by WP-01 on 2026-11-28)
- HR final leave approval vs manager-only (T-4.5).
- Time logs as the authoritative attendance source (T-3.4).
- PDF engine for payslips/exports (D-07 in `TASKS.md`).
- Email provider for reset links and notifications (T-12.3).
- Database driver migration from `sql.js` to a disk-backed driver (T-0.2).

## D-17 Spec-level decisions (closes TASKS D-01 … D-08, 2026-11-28)

- **D-01 Net pay formula.** Gross = basic + HRA + allowances. Net = gross − PF − tax − unpaid-leave deduction, floored at 0, rounded to whole rupees. Unpaid deduction = basic ÷ 22 × absent working days. The spec's example (60,000 + 10,000 − 5,000 = 89,000) is an arithmetic error; the implemented formula is the reference. Spec text to be corrected by the product owner.
- **D-02 Attendance source.** `time_logs` is authoritative; `attendance` is derived (see D-12). Closed.
- **D-03 Access matrix.** The server guards are the source of truth: admin all; HR branch-scoped employees, attendance, leave, payroll, tasks, holidays, announcements; manager direct reports and own leave/attendance; employee self only. Navigation must mirror this matrix. Matrix export into one shared config is WP-15.
- **D-04 Second approval.** HR final approval is mandatory for employee leave (manager first, HR final). Admin may override either step with an audit note. Implemented.
- **D-05 Admin and HR leave.** Manager leave → branch HR, then admin. HR leave → admin. Admin leave: approved by another admin; a sole admin may self-approve, recorded as such. Routing implemented; the sole-admin self-approval note is WP-10 (audit).
- **D-06 Token strategy.** Server-side session in an HTTP-only cookie (SQLite store), 30-minute rolling expiry. JWT is not used.
- **D-07 PDF engine.** Payslips and exports are rendered on the server with `pdfkit` when WP-10 lands. Until then, payslips use browser print-to-PDF and exports are XLSX.
- **D-08 Non-functionals.** Timezone Asia/Kolkata (setting); currency INR; default page size 20 (max 100); daily SQLite backup kept 14 days; error envelope `{ success, message }` with 400/401/403/404/409/423/428 meanings as implemented.

## D-18 Storage engine and migrations (WP-03, 2026-11-28)
- Driver: `better-sqlite3` (synchronous API, WAL, native transactions) replaces `sql.js`, which rewrote the whole database file on every write and had no rollback. Existing `database.sqlite` files open unchanged.
- Schema versioning: `schema_migrations` table; version 1 `baseline` is idempotent (`CREATE ... IF NOT EXISTS` plus column checks) so existing databases adopt it safely; version 2 `drop_unused_tables` removed `sessions`, `app_users` and `password_reset_tokens` after confirming they had zero rows and no references.
- Every migration runs in a transaction and is recorded once. Applied migrations are never edited; changes go in new versions.
- Backups: `backend/backups/` holds pre-migration copies (gitignored). Restore = stop backend, replace `database.sqlite` (and delete `-wal`/`-shm`), start backend.

## D-19 Seeds versus data migrations (BE-10, 2026-11-28)
- Seeds fill gaps only: they may insert missing reference rows and fill NULLs, and must never rewrite or delete existing rows on boot.
- Repairs to existing data are data migrations (`DATA_MIGRATIONS` in `server.js`). They run once, after seeding, so fresh installs receive them too, and are recorded in `schema_migrations`.
- Destructive statements are not allowed in boot code. Data changes are reviewed as migrations.

## D-20 API error contract (WP-04, 2026-11-28)
Every API error is `{ success:false, message, requestId }`, plus `errors:[{path,message}]` for validation. Status meanings: 400 invalid input, 401 no session, 403 role or ownership failure, 404 not found, 409 conflict (duplicate or insufficient balance), 413 body too large, 423 locked account, 428 password change required, 429 rate limited, 500 unexpected (details only in the server log). The `X-Request-Id` header matches the `requestId` in the body and the server log line.

## D-21 Feature decisions (WP-07 to WP-14, 2026-11-28)
- **Chat policy.** Admins can message anyone. HR can message its branch. Managers can message their direct reports, their own manager, and same-branch managers and HR. Employees can message their manager and branch HR. Group chats are created by admin, HR or manager, with members limited to the same policy. The company channel includes all active users.
- **Recruitment hire.** Hiring creates an employee in the HR user's branch, with the job's department and a temporary password shown once to HR. The candidate must have an email, which must not already belong to an account.
- **Reports scope.** Reports follow the same branch and team scoping as the lists they summarise, so HR sees its branch only.
- **Payslip PDF.** Generated on the server with PDFKit, using the same access rules as the payslip JSON.
- **Attachments.** Task attachments are limited to 5 MB and to PDF, PNG, JPEG, TXT, DOCX and XLSX. Files are stored under random names and downloaded only through an access-checked route.
- **Audit.** Append-only table. Entries record actor, action, entity, details and time.

