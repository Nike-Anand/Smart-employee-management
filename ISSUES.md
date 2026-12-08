# Netra — Issue Register

Consolidated list of every issue found in the codebase analysis (2026-11-27).
Severity: **P0** = blocks deployment / data or auth compromise · **P1** = broken feature or data corruption · **P2** = quality, maintainability, hygiene.

How to use: work top-down by severity. Each item lists the evidence (`file:line`) and the acceptance criteria for closing it.

---

## Summary

| Area | P0 | P1 | P2 |
|---|---:|---:|---:|
| Backend auth & security | 1 | 0 | 0 |
| Backend correctness & data | 0 | 4 | 0 |
| Missing backend endpoints | 0 | 0 | 0 |
| Frontend data layer | 0 | 3 | 0 |
| Frontend routing & dead code | 0 | 0 | 1 |
| Build, tooling, repo hygiene | 0 | 0 | 8 |
| **Total open (17 of 51)** | **1** | **7** | **9** |

Resolved: SEC-01…06, SEC-08…13, API-01…08, BE-01, BE-04, BE-07, FE-01, FE-04, FE-05, FE-06, FE-08, FE-09, FE-10, FE-11, FE-12, BQ-03, BQ-10 (2026-11-27/29).

---

## P0 — Security & deployment blockers

- [x] **SEC-01 Authentication bypass via session injection** — fixed 2026-11-28: `requireRole` no longer creates sessions; verified 401 for anonymous calls to manager stats, employees, settings, profile, holidays and departments.

- [x] **SEC-02 Most endpoints have no authentication or authorization** — fixed 2026-11-28: all 33 implemented routes now carry `requireAuth`/`requireRole` (only login, logout and check-session are intentionally public).

- [x] **SEC-03 Anyone can approve or reject leave requests** — fixed 2026-11-28: approve/reject requires admin/HR or the owning manager, rejects non-pending requests, validates balance and deducts it atomically per request.

- [x] **SEC-04 Password hashes leaked in profile responses** — fixed 2026-11-28: `sanitizeUser` strips `password_hash`/lock fields from every profile, login and session response (verified `hash_present=False`).

- [x] **SEC-05 Route protection disabled in the frontend** — fixed 2026-11-28: `ProtectedRoute` checks the session, redirects to `/login` with a return path and enforces the role that owns each path prefix; wrong-role navigation goes to the caller's dashboard.

- [x] **SEC-06 Login is a keyword backdoor with no password** — fixed 2026-11-28: `/login` posts to `/backend/api/auth/login.php` with employee ID or email + password; demo credentials are shown only in development builds; placeholder users removed.

- [ ] **SEC-07 Credentials and session secret in source** — partly resolved 2026-11-28: production refuses to start without a 32+ character `SESSION_SECRET`; sign-in and reset endpoints are rate-limited; security headers via helmet. Open: CSRF strategy, and disabling seeded demo accounts in production.
  Session secret and CORS origins now come from env (`SESSION_SECRET`, `FRONTEND_URL`, `SESSION_MINUTES`), `staticUsers.js` and the alternate login pages were deleted. Remaining: the secret still falls back to a development default and the demo accounts still exist in the seed.
  *Done when:* startup refuses a missing/known secret in production and demo fixtures are disabled outside development.

- [x] **SEC-08 RBAC provider always grants access** — resolved 2026-11-28: the unused Refine access-control provider was deleted with the Refine wrapper; authorization is enforced server-side per route.

- [x] **SEC-09 CORS configuration is invalid and unsafe** — fixed 2026-11-28: explicit origin allow-list from `FRONTEND_URL` (localhost dev defaults), credentials enabled only for those origins.

- [x] **SEC-10 Profile helper falls back to another user** — fixed 2026-11-28: no `getUserById(1)`/`EMP0001` fallback; missing or out-of-scope targets return 404/403, and employees can only read themselves (verified).

- [x] **SEC-11 Frontend has four conflicting auth implementations** — resolved 2026-11-28: deleted `staticUsers.js`, `LoginAxios`, `HrLogin`, `SuperAdminContext`, `WebsiteAuthContext`, the SuperAdmin and website-auth page trees, and the unused Refine auth provider. `AuthContext` is the only auth source and mirrors the server session.

- [x] **SEC-12 In-memory session store** — fixed 2026-11-28: custom `SqlSessionStore` persists sessions in the `session_store` table; verified a login still returns 200 on `check_session` after a backend restart.

- [x] **SEC-13 Employee self-service endpoints allow lateral access** — fixed 2026-11-28: profile, manager-attendance, leave list and payslip are scoped by session role; verified employee sees only their own records and gets 403 for other employees.

---

## P1 — Broken features and data integrity

### Missing backend endpoints (frontend calls return 404)

Live-verified 404s: `employees/delete.php`, `auth/website_login.php`, `super_admin/dashboard_stats.php`, `hr/dashboard_stats.php`.

- [x] **API-01 Public site auth endpoints missing** — resolved 2026-11-28: the unrouted website-auth pages and `WebsiteAuthContext` were deleted; the product uses the single `/login` flow plus the new forgot/reset password flow.

- [x] **API-02 Super-admin endpoints missing** — resolved 2026-11-28: the SuperAdmin page tree and context were deleted; admin functions live in the Admin portal.

- [x] **API-03 Employee CRUD endpoints missing** — resolved 2026-11-28: `reg_employee`, `update`, `delete`, `fetchByDepartment` and `fetchGroupEmployees` implemented with validation, role/branch guards and one-time temporary passwords; verified with a throwaway employee (create → edit → task → deactivate).

- [x] **API-04 Department and group CRUD missing** — resolved 2026-11-28: departments got `head_id`/`description`/counts and create/edit/delete with a member guard; groups moved into `groups`/`group_members` tables with DB listing and create/edit/delete; hard-coded payload removed.

- [x] **API-05 Payroll generation missing** — resolved 2026-11-28: `payroll`/`salary_structures` tables, monthly generation with unpaid-day deductions, reports summary, mark-paid, per-user payslip; verified generate → scope → pay → slip → regenerate-skips-paid.

- [x] **API-06 Task assignment and progress endpoints missing** — resolved 2026-11-28: `tasks` table + assign/list/employee/update-progress/view/summary endpoints with scoping and notifications; verified assign → employee sees → progress 100 → admin sees completed.

- [x] **API-07 HR endpoints missing** — resolved 2026-11-28: HR views now use the shared branch-scoped endpoints (employees, attendance, leave, tasks, holidays, announcements, settings) instead of dedicated `hr/*` routes; verified HR India/UAE see only their branch.

- [x] **API-08 Refine data provider targets non-existent routes** — resolved 2026-11-28: Refine and its data provider were removed (see FE-01); data access goes through `src/api`.

### Backend correctness

- [x] **BE-01 Seed data duplicates on every server start** — fixed 2026-11-28: seed returns early when users exist, historical duplicates deleted (54 → 21 leave rows), and a unique index on `(employee_id, leave_type, from_date, to_date)` prevents recurrence. Verified row counts unchanged across a restart.
- [x] **BE-02 Leave approval is not transactional and silently ignores insufficient balance** — resolved 2026-11-28: HR final approval and payroll runs execute inside `transaction()` (BEGIN/COMMIT/ROLLBACK); insufficient balance returns 409 before any write.
  Approval is now rejected with 409 when the balance is insufficient and the deduction happens in the same handler, but `sql.js` still has no real transaction/rollback.
  *Done when:* approval and deduction run in a single DB transaction.

- [x] **BE-03 UTC/local date mismatch** — resolved 2026-11-28: `localDateString()` used for today, joining date and seed dates.
  Seed dates and the new leave date arithmetic now use local dates; dashboard stats and other `toISOString().split('T')[0]` call sites remain.
  *Done when:* a single local-date helper is used consistently.

- [x] **BE-04 Fabricated fallback numbers in attendance summary** — fixed 2026-11-28: attendance summary reports real zeros/counts; task summary also no longer invents counts.

- [x] **BE-05 `sql.js` writes the whole DB file on every mutation** — resolved 2026-11-28: moved to `better-sqlite3` (WAL, native transactions, no whole-file rewrite). Verified restart persistence and row-for-row equality with the pre-migration backup.
  `persistDb()` exports and rewrites `database.sqlite` (`backend/server.js:150-153`); no transactions, no concurrency safety, corruption risk on crash mid-write.
  *Done when:* a disk-backed driver (`better-sqlite3`) with WAL and transactions is used.

- [x] **BE-06 Unused schema and session tables** — resolved 2026-11-28: migration v2 dropped `sessions`, `app_users`, `password_reset_tokens` (all empty, no references). `session_store` is the live session table.
  `app_users`, `password_reset_tokens`, `sessions` are created but never read/written (`backend/server.js:112-144`).
  *Done when:* dead tables are removed or implemented.

- [x] **BE-07 Seed re-hashes passwords on every boot** — fixed 2026-11-28: seed exits when users exist, so bcrypt hashing runs only on first initialisation.

### Frontend data layer

- [x] **FE-01 Refine is mounted but unused** — resolved 2026-11-28: removed the Refine wrapper, providers and resources, and dropped the `@refinedev/*` dependencies; the app uses its own router, context and `src/api` client.

- [ ] **FE-02 Four competing data-access patterns**
  `src/api/index.js` (`safeFetch` + mappers), raw `fetch`/`axios` in components, `src/mock/*` modules, and page-local aggregate calls.
  *Progress 2026-11-27:* profiles, dashboards, the employee task list, and all Admin module pages (employees, departments, groups, attendance, leave, holidays, settings) go through `api` (`getProfile`, `getStats`, `getMyTasks`, `getAllEmployees`, `getAllAttendance`, `getDepartments`, `getGroups`, `getLeaveRequests`, `getLeaveTypes`, `getHolidays`, `getSettings`, plus the corresponding save/delete calls); `hrService.js` removed. Remaining raw `axios`/mock usage is inside HR pages, Manager pages, GeneratePayroll/SalarySlip and TaskAssignment/TaskList.
  *Done when:* all pages use one HTTP client with one error/loading convention.

- [ ] **FE-03 Inconsistent API base URL concatenation**
  Some calls use `${BASE_URL}backend/...` (→ `//backend` when `VITE_API_URL=/`), others `${BASE_URL}/backend/...`; only `safeFetch` normalises (`frontend/src/api/index.js:83-90`).
  *Done when:* one helper builds every URL and no component reads `import.meta.env` directly.

- [x] **FE-04 Mock data served as if it were live**
  Chat now has real channels (see SPEC-10) and the mock chat components were deleted; every page reads the live API.
  *Done when:* chat channels are backed by `chat_channels`/`chat_messages` and no production import reads `src/mock`.

- [x] **FE-05 `services/hrService.js` is dead code** — deleted 2026-11-27; HR views read mocks directly until the HR endpoints land.
- [x] **FE-06 Missing `axios` import crashes a page** — resolved 2026-11-27: `components/Admin/WeekendsContent.jsx` was unrouted and unused; it was deleted with the dead-file cleanup, removing the last four `no-undef` errors.
  The page's only remaining consumer-facing gap is tracked under TASKS T-9.3 (working-hours/weekly-off settings).

- [ ] **FE-07 Failure modes are silent**
  `safeFetch` converts every non-2xx to `{data:null,error:"HTTP 404"}` and callers typically render empty tables (`frontend/src/api/index.js:96-103`); `axios` calls `.catch` to `console.error` only.
  *Done when:* API failures surface in the UI (toast/banner) with a retry path.

---

## P2 — Structure, build and repo hygiene

### Frontend structure

- [x] **FE-08 Self-referential redirect routes** — fixed 2026-11-28: removed the two no-op redirects and added the `/login` alias.

- [x] **FE-09 Orphaned page trees (unrouted, unimported)** — resolved 2026-11-28: deleted `pages/SuperAdmin/*`, `pages/auth/*`, and the two unused auth contexts.

- [x] **FE-10 Duplicate dashboards and sidebars** — resolved 2026-11-27: removed `pages/Dashboard/*`, `components/Admin/AdminDashboard.jsx`, `HrDashboardBlank.jsx`, `HrDashboardPlaceholder.jsx`, `Admin/Sidebar.jsx`, `HrSidebar.jsx`, `ManagerSidebar.jsx`. One dashboard and the shared `VoltLayout` shell remain per role.

- [x] **FE-11 Zero-byte stub files** — resolved 2026-11-27: the 12 empty files under `components/`, `pages/Attendance`, `pages/Payroll`, `pages/Reports`, `router/` and `services/` were deleted.

- [x] **FE-12 Leftover copy file** — `pages/Employee/copyfile.jsx` deleted 2026-11-27.

- [ ] **FE-13 Duplicate formatting and mapping logic**
  Page-level components re-implement formatting/mapping that already exists in `src/api/index.js` mappers; the four profile pages had four separate field mappers and placeholders (Admin 444 lines, Employee 481, Manager 288, HR 201).
  *Progress 2026-11-27:* profiles share `mapProfile` + one `ProfilePage`; dashboards share `formatLongDate`/`formatClock` and `api.getStats`; employee tasks, and every Admin module page now compose `components/ui` (`DataTable`, `SectionCard`, `Field`, `ModalShell`, `ConfirmDialog`, `TabBar`, `TablePagination`) and the `api` mappers. Remaining module pages still need the same treatment (TASKS T-11.5).
  *Done when:* shared formatters live in `src/utils` and modules compose the shared UI kit.

### Build and tooling

- [ ] **BQ-01 Single 1.13 MB JS chunk**
  `vite build` emits one JS bundle at 1,134 kB (was 1,629 kB before the Refine, orphaned-page and mock cleanup) with a chunk-size warning; no route-level `lazy()` splitting.
  *Done when:* role layouts/pages are lazy-loaded and the initial chunk is under ~500 kB.

- [ ] **BQ-02 Heavy/unused dependencies**
  `puppeteer` (^25) is a **runtime** dependency of the frontend but no source file imports it; `xlsx` is only used by two admin tables; `tailwindcss`/`postcss`/`autoprefixer` are installed while styling is Bootstrap + hand-written CSS.
  *Done when:* build-time-only tooling moves to `devDependencies` and unused styling toolchains are removed.

- [x] **BQ-03 Lint is red** — resolved 2026-11-28: `npm run lint` reports 0 errors and 0 warnings across the frontend (unused vars removed, hooks fixed, `BASE_URL` concatenation normalised, legacy `ActivityContext` simplified). A backend lint config is still pending.

- [ ] **BQ-04 No tests and no CI**
  *Progress 2026-11-29:* the backend suite (16 tests) passes on fresh databases after fixing the baseline migration that referenced `users.branch_id` before the column existed; backend lint runs clean. Still open: attendance/leave rule unit tests, the 200/401/403 role matrix and a CI run of build + lint + tests.
  *Done when:* a minimal supertest matrix covers 200/401/403 per role for manager, employee, HR and admin routes, and CI runs build + lint + tests.

- [x] **BQ-05 No runtime validation** — resolved 2026-11-28 for the 24 main write routes: zod schemas return structured 400 errors with field paths (see WP-04). Remaining routes listed in TASKS WP-04.
  Express handlers destructure `req.body` without schema validation (`backend/server.js` throughout); malformed payloads reach SQL with `undefined`.
  *Done when:* zod/joi schemas guard every write endpoint.

- [ ] **BQ-06 Environment configuration is undocumented in code**
  `backend/.env.example` lists `PORT`, `SESSION_SECRET`, `FRONTEND_URL`, `NODE_ENV`, but only `PORT` is read; `frontend/.env` sets `VITE_API_URL=/` and `api/index.js` checks `VITE_USE_DUMMY_DATA`, which is not in any example file.
  *Done when:* a single documented env contract matches what the code reads.

- [ ] **BQ-07 Repository hygiene**
  Root is not a git repo; only `frontend/` is (`origin: github.com/nethrarajesh0708-alt/project.git`) with 76 uncommitted changes: 23 deletions (including the old `server/` folder, so `backend/` is **untracked**), 50 modified, 3 untracked directories. `frontend/dist/` is present despite being gitignored. `.gitignore` also ignores `*.tmp` and debug scripts that were deleted anyway.
  *Done when:* one repo at `C:\D\Netra` tracks `frontend/`, `backend/`, `docs/`, root manifests; build output is not in the tree; history is continuous.

- [ ] **BQ-08 Documentation drift**
  `README.md` refers to `C:\D\Job` (`README.md:10, 42`), documents `/AdminDashboard`, `/HrDashboard`, `/EmployeeDashboard`, `/GeneratePayroll`, `/salary-slip` as live routes (`README.md:106-120`) although they are redirects or replaced, claims "Full credential validation is in `backend/server.js`" (`README.md:65`) which is false for the login screen in use, and lists `sql.js "latest"` instead of the pinned range.
  *Done when:* README matches `App.jsx` routes, the real login flow, and the pinned versions.

- [ ] **BQ-09 No error monitoring or structured logging**
  Backend logs only startup/fatal errors (`backend/server.js:941-948`); the frontend has two `ErrorBoundary` implementations (`components/ErrorBoundary.jsx`, `components/common/ErrorBoundary.jsx`) and no reporting sink.
  *Done when:* one boundary is used per route shell and errors are logged to a sink.

- [x] **BQ-10 Duplicate `ErrorBoundary` implementations** — resolved 2026-11-27: deleted `components/ErrorBoundary.jsx`; `components/common/ErrorBoundary.jsx` is the only implementation.

---

## Suggested order of work

1. **SEC-01 … SEC-13** — remove the session injection first; nothing else is meaningful while auth is open.
2. **BE-01, BE-02, BE-05** — stop data corruption and duplicate seeds.
3. **API-01 … API-08** — decide per feature: implement or delete. Do not leave 404ing UI.
4. **FE-01 … FE-07** — collapse to one data layer and surface errors.
5. **FE-08 … FE-13, BQ-01 … BQ-10** — cleanup, splitting, docs, tests, CI.
6. **BQ-07** last: commit a single coherent tree once the deletions/renames above are settled.

---

# Appendix A — Gap analysis: `Desk.in Employee Management System – Functional Specification.pdf`

Source: 15-page functional spec dated Nov 27 2026 (@nethra). Text extracted with PyMuPDF; analysis cross-checked against `backend/server.js` and `frontend/src`.

## A.1 Coverage by module

| Spec module (§) | Status | Evidence |
|---|---|---|
| Login / role routing / RBAC (§6.1) | 🟢 implemented | Employee-ID/email + password login, bcrypt, session restore, forced temporary-password change, lockout, hashed single-use reset tokens, persistent SQLite session store, role guards on every implemented route. Remaining: emailed reset links (T-12.3) and production secret enforcement (SEC-07) |
| Admin dashboard (§2.1) | 🟡 partial | `components/Admin/DashboardContent.jsx`; counts depend on endpoints that are stubs |
| Employees (§2.2, §3.2) | 🟢 CRUD | DB list + XLSX, registration with temp password, edit, deactivate, role guards; HR page still mock (T-12.7) |
| Groups (§2.2) | 🟢 DB-backed | `groups`/`group_members` tables, CRUD, member cards, XLSX; lead field pending |
| Departments (§2.2, §3.7) | 🟢 CRUD | `head_id`/`description`/counts, create/edit/delete with member guard; head/description modal fields pending |
| Attendance (§2.2, §3.3, §4.3) | 🟢 live | Server-time clock in/out on all dashboards, time-log table, attendance engine (late/half-day/absent/leave/holidays/weekly offs), HR time tracking, regularization approvals |
| Leave (§2.2, §3.5, §4.2, §5.2) | 🟢 two-level | Types + balances, working-day/half-day/overlap/balance rules, apply/cancel UI, manager first approval then HR final (admin override), attendance marking and notifications; leave-type configuration UI pending |
| Payroll (§2.2, §3.6, §5.2) | 🟢 generated | Salary structures, monthly run with unpaid-day deductions, totals, mark-paid, per-user payslip (print-to-PDF); server PDF/export pending |
| Tasks + Task List (§2.2, §4.4, §5.2) | 🟢 core | Persisted tasks, assignment (user/group), employee progress with derived status, admin list and notifications; attachments/comments pending |
| Holidays (§2.2, §3.8) | 🟢 CRUD | `holidays` table, seeded calendar, create/edit/delete with duplicate guard, upcoming-holiday feed on all dashboards |
| Announcements (§3.9) | 🟢 CRUD | `announcements` table, audience, author, publish/edit/delete, notification fan-out and dashboard feed |
| Recruitment (§3.10) | ❌ | `HrRecruitment.jsx` is local state only; no `jobs`/`candidates` |
| Team Chat (§4.5) | 🟡 direct messages only | `messages` table + manager-only endpoints; no channels, groups, unread counts, attachments; other roles have no chat |
| Time logs / clock in-out (§1, §2.3, §3.11, §4.7, §5.3) | ❌ | No `time_logs` table; `activity/sessions` is a stub returning `is_running:false`; `WorkTracker.jsx` posts to it and gets nothing |
| Time Tracking page (§3.4) | ❌ | `HrTimeTracking.jsx` renders without a backend feed |
| Team Members (§4.4) | 🟡 | List + view; task assign missing |
| My Profile (§4.6, §5.2) | 🟡 | Self password change for every role and reset hierarchy (admin/manager/HR); editing personal details is manager-only (`password_hash` exposure fixed) |
| Settings (§2.2) | 🟡 persisted | `settings` table + `GET/PUT /backend/api/settings.php`; Admin/HR settings UI saves real values. Attendance/payroll consumption still pending |
| Notifications (§6.5) | 🟡 leave only | `notifications` table, unread API, polling bell and leave triggers; other triggers and email pending |
| Audit logs (§6.3, §6.6) | ❌ | No `audit_logs`; manual changes are not attributed |
| Exports (§6.6) | 🟡 | XLSX only for employees/groups (`XLSX` in `EmployeesContent.jsx:161-176`, `GroupsContent.jsx:40-47`); no PDF export path (`puppeteer` installed but unused) |
| Employee self-service modules (§5) | 🟡 | Employee nav has Dashboard, Profile, Salary Slip, Tasks, Attendance only — no Leave, Holidays, Announcements, Chat, Payslips list |

**Spec schema vs DB (6.4):** 4 of 20 named tables exist and only partially — `users`, `departments`, `attendance`, `leave_requests`. **16 missing:** `groups`, `group_members`, `time_logs`, `regularizations`, `leave_types`, `leave_balances`, `payroll`, `tasks`, `holidays`, `announcements`, `jobs`, `candidates`, `chat_channels`, `chat_messages`, `notifications`, `audit_logs`. The code adds one table the spec does not define (`messages`, direct messages only) and three unused ones (`app_users`, `password_reset_tokens`, `sessions`).

## A.2 Product-level gaps not covered by SEC/BE/API/FE items

- [x] **SPEC-01 Separate per-role time log does not exist** — resolved 2026-11-28: `time_logs` sessions with server-time clock in/out, one open session, live timer widget on all four dashboards, attendance derived from logs. Role is derived by joining `users` rather than stored twice.
- [ ] **SPEC-02 No regularization workflow**
  *Progress 2026-11-28:* `regularizations` table + employee request UI, manager/HR/admin approve/reject, future-date and duplicate guards, correction applied to attendance with reason/approver timestamps, and notifications. Single approver for now; a mandatory manager→HR second step is still open.
  *Done when:* the spec's two-step approval chain and full audit trail exist.
- [ ] **SPEC-03 Attendance engine rules unimplemented**
  *Progress 2026-11-28:* engine derives Present/Late (start + grace)/Half Day (<4h)/Absent/On leave from time logs, approved leave, holidays, weekly offs and settings; admin/HR month recompute endpoint. Unit tests for the rules are still missing.
  *Done when:* the engine is covered by automated tests and consumed by payroll/exports.
- [ ] **SPEC-04 Two-level leave approval and leave policy missing**
  *Progress 2026-11-29:* leave types/balances, working-day counting, half-day, overlap/balance rules, cancel, manager first approval → HR final (admin override), attendance marking and notifications are implemented and verified, and the admin configuration UI for types/entitlements plus branch/batch management is live (Admin → Leave & organisation). Remaining: carry-forward of unused balance.
  *Done when:* two-level approval and balance configuration UI exist.
- [x] **SPEC-05 Employee leave application UI missing entirely** — resolved 2026-11-28: `/employee/leave` (and `/manager/leave`) has type, dates, half-day, reason, balances, history and cancel.
  No route or component exists for "Apply for leave" (grep finds only marketing copy in `About.jsx`).
  *Done when:* `/employee/leave` supports apply, balance, history, cancel.
- [x] **SPEC-06 Payroll module missing**
  Salary structures, monthly generation, Paid/Pending, payslip PDF, month-wise history screen, exports and unpaid-leave deductions are live.
  *Done when:* `payroll` table is populated per month and payslips are per-user documents.
- [x] **SPEC-07 Holidays not persisted** — resolved 2026-11-28: `holidays` table with CRUD, seeded calendar, and feeds on all dashboards.
  National/Company/Optional types, exclusion from leave counts and absent marking (`§2.2`, `§3.8`).
  *Done when:* `holidays` table + CRUD + engine integration.
- [x] **SPEC-08 Announcements not persisted** — resolved 2026-11-28: `announcements` table with audience, CRUD, notifications and dashboard feed.
  Audience targeting (all/department/role), shown on every dashboard (`§3.9`).
  *Done when:* CRUD + audience filtering + dashboard feed.
- [ ] **SPEC-09 Recruitment module is a static mock**
  Jobs (positions, status) and candidates (stages, resume, notes, hire→employee conversion) (`§3.10`).
  *Done when:* `jobs`/`candidates` exist and hiring creates a `users` row.
- [x] **SPEC-10 Chat lacks channels and multi-role access**
  Channels with membership, unread counts, search, group creation and role-wide access are live (Admin/HR/Manager/Employee all route to chat); the legacy `manager/chat/*` endpoints and the mock chat components were removed.
  *Done when:* `chat_channels`, `chat_messages`, membership and per-role access exist.
- [x] **SPEC-11 Groups model missing** — resolved 2026-11-28: `groups` and `group_members` tables, CRUD, department linkage, used for task assignment. Group lead remains in WP-08.
  Groups must have lead, members, and serve as chat channels and task/announcement targets (`§2.2`). No tables; `group_members` absent.
  *Done when:* groups are DB-backed with membership and lead.
- [ ] **SPEC-12 Notifications absent**
  *Progress 2026-11-28:* `notifications` table, unread count, mark-all-read, top-bar bell (60s polling) and leave triggers (submit → manager, decision → employee, cancel → manager) are live. Remaining: task/announcement/payslip/regularization triggers, per-item deep links and email delivery.
  *Done when:* every spec §6.5 event creates a visible notification and email is optional.
- [x] **SPEC-13 Audit trail absent**
  `audit_logs` now records attendance edits, regularization approve/reject (2026-11-29), role/status changes (2026-11-29), payroll marking, leave decisions and dept/group mutations, with the Admin audit page to browse them.
  *Done when:* `audit_logs` is written by attendance edits, regularization approvals, role changes, payroll marking and dept/group mutations.
- [x] **SPEC-14 Departments under-modelled** — resolved 2026-11-28: `head_id`, `description`, live counts and a delete guard while members exist.
  Needs `head_id`, `description`, employee count, and delete blocked while members exist (`§3.7`).
  *Done when:* schema and delete guard exist.
- [x] **SPEC-15 Employee portal information architecture mismatch**
  The employee sidebar now exposes Dashboard, My Profile, Time & Attendance, Leave, Payslips, My Tasks, Holidays, Announcements and Team Chat, each with a working route (`/employee/*`).
  *Done when:* each spec module has a route and a nav entry for the employee role.
- [ ] **SPEC-16 Settings are cosmetic**
  Company profile, working hours, grace period, weekly offs, role/permission management, password policy, backup (`§2.2`).
  *Done when:* a settings table drives the attendance engine and payroll, and settings persist.

## A.3 Defects in the specification itself (resolve before building)

1. **Arithmetic error** — §3.6: "60,000 + 10,000 − 5,000 = 89,000 INR" is 65,000. Confirm the intended Net Pay formula and rounding.
2. **Two competing attendance models** — `time_logs` and `attendance` carry the same fields (§6.4) with no stated reconciliation, yet §6.2 demands one unified engine. Decide which is authoritative and how a time log becomes an attendance row.
3. **Access matrix contradicts the sidebar lists** — §1.3 grants Team Chat to Admin/HR, Groups and Holidays/Announcements view to Manager, and Groups view to Employee; §2, §3, §4, §5 sidebars omit them. §1.3 also gives Manager no Payroll access while §4.6 has the manager viewing own payslips.
4. **Optional vs mandatory second approval** — §6.3 makes HR the mandatory final approver; §4.2 says approved requests go to HR only "if the company uses two-level approval".
5. **No approval path for Admin leave or HR's own regularization** — §6.3 has no Admin row; §2.3 says only the Admin sees/edits the admin log, while §1 promises company-wide attendance "including the admin".
6. **"Four separate portals, each role logs in to its own panel" (§1) vs "one login that routes by role" (§6.1).** Pick one.
7. **Admin override vs HR final approval** — §2.2 lets Admin approve/reject any request; §3.5 makes HR the finaliser. The precedence on conflict is undefined.
8. **Undecided architecture** — §6.1 says "JWT or session", PDF engine unspecified while PDF export is required twice, no pagination sizes, timezone/locale, backup target/retention, or error/HTTP contract.
9. **No acceptance criteria or state machines** — leave/regularization/task/recruitment states are named but transitions and permissions are not. The current code already invented a `deferred` leave status that the spec never defines.
10. **Screenshot notes mixed into requirements** — §3.4 and §6.8 are QA observations (dates default to 2025-07-14 while picker shows 28-09-2026, empty manager team, sidebar overflow, dark search box, inconsistent sidebar theme). Two are already addressed structurally: all four portals now share `VoltLayout` (one theme, scrollable nav, collapsible sidebar), and `manager_id` seeding gives the demo manager a team.
11. **Naming drift** — spec calls the product **Desk.in**; README/repo call it "Employee Management System" / Netra, and the spec's sample names (Ravi Kumar … EMP0005) are exactly the backend seed rows, which indicates the UI was built from screenshots rather than from this document.

## A.4 Build order implied by the spec vs. current state

Spec §6.7: (1) auth + shell, (2) departments/employees/groups, (3) time log + attendance engine, (4) leave + approvals, (5) holidays/announcements, (6) payroll, (7) tasks/chat, (8) recruitment, (9) reports/notifications/settings, (10) testing + security review.

Actual state: step 1 is **not** done (auth bypassed), step 2 is half done (read-only), steps 3–9 are stubs/mocks, step 10 has no tests. Recommended sequence change: finish step 1 (SEC-01…13) and the spec's schema (A.2) before touching UI polish, otherwise every later module inherits the same unauthenticated, unpersisted foundation.

---

# Appendix B — Production-readiness audit (2026-11-28)

Verified against the running code and `backend/database.sqlite`.

## B.1 What is genuinely working

| Area | Evidence |
|---|---|
| Shared UI system | `components/ui` kit used by all four profiles, all four dashboards and every Admin module page; single profile component for every role |
| Admin read paths | employees, departments, groups, attendance, leave list, holidays, settings all load from the DB via `src/api` |
| Settings | `settings` table + `GET/PUT /backend/api/settings.php`, 12 seeded keys, whitelist enforced, persistence smoke-tested |
| Leave decisions | Admin/Manager approve/reject work against the DB |
| Manager chat (DM) | `manager/chat/contacts` + `manager/chat/messages` real, scoped to direct reports |
| Build | `npm run build` passes; `npm run lint` is clean (0 errors, 0 warnings) |

Counts right now: 33 backend routes (13 manager-guarded, 20 public), 60 frontend endpoint references (23 have no real backend), 9 users, 4 departments, 28 attendance rows, **54 leave rows** for 9 users (seed duplication), 12 settings, 0 tasks, 0 messages, **0 explicit indexes**.

## B.2 P0 blockers (nothing real-world can run on top of these)

> **Status update 2026-11-28:** the authentication facade, unguarded routes, password-hash exposure, duplicate seeding, fabricated attendance fallbacks and dead auth helpers in this list have been fixed; see SEC-01…06/09/10/13 and BE-01/04/07. Password reset, a persistent session store and the remaining write endpoints are still open. The bullets below are the original audit evidence.

1. **Authentication is still a facade** *(fixed 2026-11-28 — kept as audit evidence)*.
   - `requireRole` creates `req.session.userId = 1` for anonymous callers (`backend/server.js:329`), and there is no session check at all on 20 of 33 routes.
   - The UI never calls `/auth/login.php`: `LoginFetch` maps `admin`/`manager`/`hr`/`emp` to dashboards and `AuthContext.login` just writes `localStorage` (`frontend/src/context/AuthContext.jsx:15`).
   - `AuthContext` never restores the user on mount, so a page refresh loses the "session" even in the demo.
   - `ProtectedRoute` is commented out (`frontend/src/App.jsx:74`); anyone can open `/admin/*` directly.
   - `GET /manager/profile` and `/profile/profile.php` still `SELECT u.*`, returning `password_hash`.
   - Session secret is hard-coded, store is `MemoryStore`, cookie is `secure:false`, CORS is `origin:'*'` with credentials.

2. **23 frontend calls still hit missing endpoints** — so these actions cannot work: register/update/delete employee, create/edit/delete department, create/edit/delete group, generate payroll, assign task, update task progress, all website auth, all super-admin, plus the task-attachment upload path (no static route and no `backend/assets` directory exists).

3. **No clock in/out exists.** `/activity/sessions.php` always answers `is_running:false`; there is no `time_logs` table and nothing computes hours, late or half-day. The Employee dashboard's tracker is decorative.

4. **Payroll is not a feature.** `payroll/generate.php` 404s, `payroll/reports.php` returns `[]`, `salary_slip.php` always returns Ravi Kumar's numbers.

5. **Tasks are empty.** `tasks/admin/list.php` returns `[]`, assign/progress 404, so the task pages always render the empty state.

6. **HR pages are still mock.** `mockEmployees`, `mockPayroll`, `mockHolidays`, `mockAnnouncements`, `mockTasks`, `mockDepartments`, `mockLeaveRequests` drive 11 HR files; `HrPayroll` even labels a button "Download (Mock)". `HrAttendance` reads manager-scoped endpoints, which will 403 for HR once auth is real.

7. **Data integrity.** `sql.js` rewrites the whole DB file per mutation, there are no explicit indexes or transactions, `leave_requests` has no uniqueness so every boot adds 3 rows (54 now), dates mix UTC and local (`toISOString()`), and the attendance summary invents `present || 3` when empty.

8. **No audit trail and no notifications** — approvals, edits and payroll changes are unattributed; nothing is delivered in-app or by email.

## B.3 What real-world operation requires

| Capability | Needed for production | Now |
|---|---|---|
| Auth | Employee ID/email + password login, hashed sessions, refresh restore, idle expiry, lockout, reset tokens, forced first-login change | keyword login, no restore, no lockout/reset wired |
| Authorization | `requireAuth` + role + ownership on every route, admin override audited | 20 public routes; guard bypass |
| Validation | schema validation on every write, stable error envelope | none |
| Persistence | disk DB (better-sqlite3/Postgres), WAL, indexes, migrations, idempotent seed, backups + restore drill | sql.js whole-file rewrite, 0 indexes, duplicate seed |
| Time & attendance | `time_logs`, server time, timezone, grace/half-day/absent rules, regularization, weekly offs/holidays applied | no time logs; rules absent |
| Leave | types + yearly balances, half-day, overlap/holiday/balance checks, two-level approval, cancel, deduction on approval | types/balances + half-day + overlap/holiday/balance checks + cancel + deduction, manager→HR two-level approval and attendance marking |
| Payroll | salary structures, monthly run, unpaid-leave deduction, payslip PDF, paid/pending, exports | structures + run + deduction + paid/pending + per-user payslip (browser print); server PDF/export pending |
| Notifications | in-app feed + unread counts, SMTP delivery for decisions/payslips | in-app feed + unread + leave triggers; no SMTP |
| Files | upload endpoint (multer/S3), size/type limits, authenticated download, static serving | no route, no folder |
| Real-time | transport for chat/notifications (Socket.IO/SSE or a defined polling contract); presence/read receipts | chat refresh only on user action; no polling |
| Exports | XLSX **and** PDF for attendance, payroll, reports | XLSX only |
| Ops & security | helmet, rate limiting, CSRF strategy, HTTPS + `secure` cookies, env-based secrets, request logging, health check, error monitoring, process manager/container | none of these; console logs only; single dev script |
| Quality | unit/integration tests (role matrix, attendance/leave/payroll rules), CI (lint+build+test), code splitting | no tests, no CI, 38 lint errors, 1.55 MB single chunk |
| Data governance | retention, consent/export/delete, PII masking (salary, PAN, bank) | none |

## B.4 Minimum path to a usable pilot

1. SEC-01…13 + `users`-based auth, route guards, remove keyword login, fix `password_hash` exposure.
2. Idempotent seed + indexes + migrations + transactions; clean the 54 duplicate leave rows.
3. `time_logs` + clock in/out + attendance engine consuming `settings` (hours, grace, weekly offs) and holidays.
4. Implement the missing write endpoints (employees, departments, groups, tasks) and delete the mocks.
5. Leave balances + two-level approval with deduction; payroll generation + payslip PDF.
6. File uploads/static serving, notifications, audit log, backups, CI/tests.
7. Only then add real-time chat/notifications, PDF exports and the remaining spec modules (recruitment, reports, super-admin).

---

# Appendix C — Found during WP-03/WP-04 (2026-11-28)

- [x] **BE-10 Boot-time data rewrites** — resolved 2026-11-28. Seed-tail repairs ran on every start: the legacy time-log backfill deleted and re-created sessions (ids jumped on each restart), the attendance repair rewrote rows, and one branch assignment forced two users back to UAE. Fix: one-time repairs are now recorded data migrations (v3 `repair_legacy_attendance_checkout`, v4 `backfill_legacy_time_logs`, the backfill no longer deletes), and seed-time updates only fill NULLs. Verified: two restarts keep time-log ids 170–184 and the migration table stable.
- [ ] **BE-11 Mojibake in seed text** — batch names in the seeded data contain broken dash characters (e.g. "India Engineering … 2025 batch"), and some seed strings in `server.js` were saved with the wrong encoding. Display only; needs a data migration to rewrite stored names to plain ASCII ("-") and a source fix. Low severity.
- [ ] **BE-12 Seeded demo data includes time-based rows** — seed attendance is anchored to the day it was created; tests and reruns add sessions that are not in the seed. Reset tooling is in place for developers; a documented `reset-demo` script is still pending (WP-18).

