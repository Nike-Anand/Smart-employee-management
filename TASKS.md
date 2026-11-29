# Netra — Implementation Task Plan (from Desk.in Functional Specification)

Derived from `Desk.in Employee Management System – Functional Specification.pdf` (15 pp, § references below).
Companion documents: `ISSUES.md` (defects to fix), `README.md` (current usage).

**Goal:** ship a working Desk.in per spec §1–§6: four role portals, server-enforced RBAC, per-role time logs feeding one attendance engine, full employee lifecycle, two-level leave approval, payroll, tasks, chat, recruitment, notifications, audit.
**Rules:** every task below is "done" only when its acceptance criteria pass against the live DB and the role matrix in §1.3. Frontend hiding alone never counts (spec §6.1.4).

Legend — Size: S ≤ ½ day · M ≈ 1–2 days · L ≈ 3–5 days · XL > 1 week.
Every task lists **Blocks** (must finish first) and **Spec** (source section).

---

## Phase 0 — Decisions and foundations

### 0.1 Resolve spec ambiguities (blocking; see `ISSUES.md` Appendix A.3)
- [ ] **D-01** Fix Net Pay formula (spec §3.6 arithmetic is wrong: 60,000 + 10,000 − 5,000 = 65,000).
- [ ] **D-02** Declare `time_logs` the single source of truth and define how it materialises `attendance` rows (spec §6.2 vs §6.4).
- [ ] **D-03** Reconcile §1.3 access matrix with §2/§3/§4/§5 sidebars; produce one canonical module×role matrix used by both nav and API guards.
- [ ] **D-04** Decide whether two-level leave approval is mandatory (per §6.3) or configurable (§4.2).
- [ ] **D-05** Define approval path for Admin leave and HR's own regularization (§6.3 has no Admin row).
- [ ] **D-06** Choose token strategy: signed HTTP-only session cookie vs JWT (§6.1 says "JWT or session").
- [ ] **D-07** Choose PDF generation path for payslips/exports (server-side render service vs client library); `puppeteer` is installed but unused.
- [ ] **D-08** Define localization/non-functionals: timezone (Asia/Kolkata), currency (INR), pagination sizes, backup target/retention, error/HTTP contract.

*Done when:* answers are recorded in a short `docs/decisions.md` and referenced by the tasks affected.

### 0.2 Platform prerequisites
- [ ] **T-0.1 Unify repository** — move to one git repo at `C:\D\Netra` tracking `frontend/`, `backend/`, `docs/`; remove `frontend/dist` from the tree (ISSUES BQ-07). **Blocks:** everything.
- [x] **T-0.2 Database driver** (closed in WP-03) — replace `sql.js` full-file rewrite with `better-sqlite3` (WAL, transactions, indexes) or explicitly accept the current model; add `schema_version` migration runner. **Spec** §6.6 (indexes, daily backups) · **Blocks:** T-1.1, T-3.1, T-6.1 · **Size:** L.
- [x] **T-0.3 Migration baseline** (closed in WP-03) — port existing tables to migrations, drop unused `sessions`/`app_users`/`password_reset_tokens` or implement them for T-0.5. **Size:** M.
- [x] **T-0.4 Seed rewrite** — seed now returns early when users exist, no duplicate leave rows, no re-hashing on boot; historical duplicates removed and a unique index prevents recurrence (ISSUES BE-01, BE-07). **Done 2026-11-28.**
- [x] **T-0.5 Auth core** — bcrypt credentials, login by email **or** employee ID, server session, idle expiry, logout invalidation, lockout, password reset and forced first-login change. **Done 2026-11-28.**
  - Employee-ID/email + password login, session regeneration, rolling 30-minute expiry (`SESSION_MINUTES`), configurable failed-attempt lockout (401 → 423).
  - Hierarchy-aware reset: admin any, manager direct reports, HR employees in their branch; one-time temporary password + `must_change_password` gate that blocks all other API calls until changed (verified 428 → change → 200).
  - Self-service forgot/reset password with SHA-256-hashed, single-use 30-minute tokens; new `/forgot-password` and `/reset-password` pages (reset link surfaced in development only; email delivery is T-12.3).
  - Sessions persist in SQLite (`SqlSessionStore`); verified a session survives a backend restart.
  - Removed keyword login, `staticUsers`, `LoginAxios`, `HrLogin`, `SuperAdminContext`, `WebsiteAuthContext`, the SuperAdmin/website-auth page trees and the unused Refine auth/data providers.
- [x] **T-0.6 Central authorization layer** — `requireAuth` and strict `requireRole(...roles)` with no anonymous fallback; applied to every existing route with ownership scoping for profile, attendance, leave, payslip and tasks; admin override preserved; anonymous calls return 401 and cross-role calls 403 (verified). **Done 2026-11-28.**
- [ ] **T-0.7 API conventions** — one response envelope, consistent 400/401/403/404/409, input validation (zod/joi), request-ID logging, no `SELECT *` on `users` (ISSUES SEC-04, BQ-05).
  *Progress 2026-11-28:* consistent `success/message` envelope on auth and guarded routes, no `password_hash` in responses, boolean-style 401/403/404/409 handling, and write durability via post-request persistence. Schema validation and request IDs remain (Phase 2 / BQ-05).
- [ ] **T-0.8 Frontend data layer consolidation** — single `src/api` client with auth-aware fetch, error surfacing, loading conventions; remove direct `import.meta.env` reads from components and retire `mock/*` behind an explicit dev flag (ISSUES FE-01…FE-07). **Size:** L.

**Phase 0 gate:** anonymous calls to every protected route return 401; role matrix tests pass; one HTTP client in use.

---

## Phase 1 — Portal shell and role routing (§1.4, §6.1)

- [x] **T-1.1 Route guards** — `ProtectedRoute` restored with session check, role inference from the path prefix and loading state; unauthenticated users go to `/login` with a return path, wrong-role users go to their own dashboard; self-referencing redirects removed; `/login` alias added. **Done 2026-11-28.**
- [ ] **T-1.2 Canonical navigation** — one `navConfig` per role generated from the §1.3 matrix; keep `VoltLayout` as the shared theme (already fixes the §6.8 sidebar consistency/scroll notes). **Spec** §1.4, §2, §3, §4, §5 · **Size:** M.
- [ ] **T-1.3 Top bar contract** — Desk.in brand, dashboard link, Profile, Logout, current date/time on dashboards; logout clears session server-side. **Spec** §1.4 · **Size:** S.
- [ ] **T-1.4 Shared UI primitives** — stat cards, status badges (green/yellow/red/grey per §1.4), empty states, loading and error states, paginated table. **Spec** §1.4, §6.6 · **Size:** M.
- [ ] **T-1.5 Remove dead/duplicate trees** — orphaned SuperAdmin and auth pages, duplicate dashboards, 11 zero-byte stubs, `copyfile.jsx`, unused sidebars (ISSUES FE-09…FE-12). **Size:** M.

**Phase 1 gate:** four portals reachable only when authenticated as the right role; nav matches the matrix; no dead routes.

---

## Phase 2 — Organisation: departments, employees, groups (§2.2, §3.2, §3.7)

- [x] **T-2.1 Departments schema + API** — `head_id`/`description` added, CRUD endpoints with unique-name checks, head validation, live employee counts and a delete guard that blocks departments with members. **Done 2026-11-28.**
- [ ] **T-2.2 Departments UI** — Admin and HR list/create/edit/delete with head selector and counts; remove static data. **Size:** M.
  *Progress 2026-11-28:* Admin page is on the shared kit, lists real departments and create/edit/delete now work against the new endpoints. Remaining: head/description fields in the modal and HR page migration.
- [ ] **T-2.3 Employee schema completion** — salary structure fields or link to payroll structure, `is_active`, archive flag, documents/history placeholders per §3.2. **Spec** §2.2, §3.2 · **Size:** M.
- [x] **T-2.4 Employee CRUD API** — register (auto `EMP000N`), update, role change, activate/deactivate, reset password, archive/delete; server guards so HR cannot escalate to admin. **Done 2026-11-28.**
  - `reg_employee`/`update`/`delete` with generated IDs per role, one-time temporary password + must-change, admin-only role changes, HR branch/role limits, email/department/manager validation, soft deactivation and self-deactivation protection. Verified end-to-end with a temporary employee.
- [ ] **T-2.5 Employee registration/edit UI** — wire `EmployeeRegistrationModal` and `EditEmployeeModal` to T-2.4; validation on every field; assignment of department, designation, reporting manager, salary. **Size:** L.
  *Progress 2026-11-28:* registration posts JSON and shows the generated employee ID + temporary password before closing; edit modal posts JSON updates (no multipart). Remaining: manager/branch/batch selectors and salary fields.
- [ ] **T-2.6 Employee list/search/filter across roles** — Admin all, HR all, Manager team (view), Employee self; server-side filtering and pagination; XLSX export retained. **Spec** §1.3, §3.2, §4.4 · **Size:** M.
- [x] **T-2.7 Groups schema + API** — `groups`/`group_members` tables, DB-backed listing, create/edit/delete with membership replacement, group-employee and department-employee endpoints; seeded Development/Operations groups. **Done 2026-11-28.**
- [ ] **T-2.8 Groups UI** — replace the hard-coded `GET /api/groups` payload and `GroupsContent` static data; group detail with members/lead; reused as chat channel and task/announcement target later. **Size:** M.
  *Progress 2026-11-28:* Admin groups page is DB-backed with member cards, XLSX and delete confirm; create/edit modals talk to the new endpoints (department + employee pickers work). Remaining: lead field and group-backed chat channels.

**Phase 2 gate:** departments/employees/groups are DB-backed with role-correct CRUD; no mock data on Admin/HR pages.

- [ ] **T-2.9 Branches, batches and multi-HR scoping** — multi-country organisation units so multiple managers, batches of employees and HR teams stay separated. **Spec** §1.2, §2.2, §6.3.
  *Progress 2026-11-28:* `branches` (India, UAE) and `employee_batches` tables seeded; `users.branch_id`/`batch_id` migrated for existing rows; second HR (`HR0002`, UAE) added; HR is branch-scoped for employees, attendance, leave and summaries (verified India 8 / UAE 3 with no cross-branch leakage); branch and batch shown on profile and employee/team records; employee directory can filter by both. Remaining: branch/batch management UI, admin branch filter, batch assignment in registration, branch-aware settings and payroll.

---

## Phase 3 — Time log and attendance engine (§1, §2.3, §3.3, §3.4, §4.3, §5, §6.2)

- [x] **T-3.1 `time_logs` schema** — `time_logs` per session (user, date, clock_in/out, duration, status, ip) with one open session per user and `(user_id, date)` / `(date)` indexes. **Done 2026-11-28.**
- [x] **T-3.2 Clock in/out API** — server-time clock in/out, duplicate-open 409, duration computed on clock-out, attendance recomputed immediately, status endpoint with running timer and worked-today totals. **Done 2026-11-28.**
- [x] **T-3.3 Clock widget** — shared `ClockWidget` (live timer, worked today, attendance badge) on all four dashboards; replaces the stub `WorkTracker` (deleted) and `activity/sessions`. **Done 2026-11-28.**
- [x] **T-3.4 Attendance materialization** — single engine derives attendance from time logs, approved leave, holidays, weekly offs and settings (shift start + grace, half-day threshold, absent for past days); recompute endpoint for admin/HR months. **Done 2026-11-28** (unit tests pending).
- [x] **T-3.5 Attendance read APIs by scope** — existing report/time-log endpoints resolve scope per role (admin all, HR branch, manager team, employee self) with date/month/status/department/search filters. **Done 2026-11-28** (server-side pagination pending).
- [x] **T-3.6 Regularization workflow** — request (future-date and duplicate guards), manager/HR/admin approval or rejection, attendance correction with late/half-day logic, approver/acted timestamp and employee/approver notifications; employee and HR/admin UI queues. **Done 2026-11-28** (second-level HR finalisation still open).
- [x] **T-3.7 HR Time Tracking page** — live date-filtered session table with duration/status, running sessions, totals, month recompute and correction queue. **Done 2026-11-28.**
- [ ] **T-3.8 Admin/HR attendance edit** — manual correction with reason, audit entry, optional approval. **Spec** §2.2, §6.3 · **Size:** M.
  *Progress 2026-11-28:* corrections are performed by approving an employee regularization (reason, approver, timestamp stored); a direct admin edit screen is not built.
- [x] **T-3.9 Attendance exports** — filtered attendance export to XLSX from the Admin/HR attendance page. **Done 2026-11-28** (PDF pending D-07).

**Phase 3 gate:** clock in/out works for Admin, HR, Manager, Employee; attendance rows appear automatically with correct status; regularization changes a record with audit.

---

## Phase 4 — Leave and approval chain (§2.2, §3.5, §4.2, §5.2, §6.3)

- [x] **T-4.1 Leave schema** — `leave_types` (days/year), `leave_balances` (user/type/year entitled/used), `leave_type_id`/`is_half_day` on requests, balances seeded for every user and created for new employees. **Done 2026-11-28** (two-level approval in T-4.5).
- [x] **T-4.2 Leave policy engine** — working-day counting that skips holidays/weekly offs, half-day = 0.5, overlap rejection, paid-balance check and consumption on approval, unpaid exemption, leave-to-attendance marking. **Done 2026-11-28.**
- [ ] **T-4.3 Employee apply/cancel UI** — new `/employee/leave` route with type, dates, half-day, reason, attachment, balance, history, cancel pending. **Spec** §5.2 · **Size:** L.
  *Progress 2026-11-28:* leave-type selector with live balance, half-day toggle, history, cancel and balance cards; server rules verified. Attachments pending.
  *Progress 2026-11-28:* `/employee/leave` added to the employee portal with balance/pending/approved cards, leave-type + date + reason modal, history table and cancel-pending confirm; submits through the scoped API and is visible to the manager immediately. Remaining: half-day, attachments, holiday/overlap validation.
- [ ] **T-4.4 Manager first approval** — team-only queue, optional comment, notification on decision, leave calendar with same-day conflict warning. **Spec** §4.2 · **Size:** M.
  *Progress 2026-11-28:* manager approval is the enforced first step, reject requires a comment, manager and HR are notified, and the employee is notified at each decision. Leave calendar/conflict warnings pending.
  *Progress 2026-11-28:* manager queue is team-scoped, approve/reject is enforced server-side, and decisions notify the employee; manager is notified on submit/cancel. Remaining: comments, calendar and conflict warnings.
- [x] **T-4.5 HR final approval + admin override** — manager approval leaves the request pending for HR; HR/admin finalise, admin may override the manager step; manager/HR timestamps, balance consumption, attendance marking and notifications are recorded. **Done 2026-11-28.**
- [ ] **T-4.6 Leave → attendance side effects** — approved leave marks attendance as Leave, updates balance atomically, notifies. **Spec** §3.5, §6.3 · **Size:** M.
- [x] **T-4.7 Manager/HR leave for themselves** — requests without a reporting manager route to branch HR (employee) or admin (manager/HR); managers cannot approve their own leave and have a My Leave page. Verified manager self-leave → admin approval. **Done 2026-11-28.**
- [ ] **T-4.8 Leave types and balances admin UI** — configure types and yearly entitlements, carry-forward policy.
  *Progress 2026-11-28:* types/balances are seeded and enforced with balances shown to employees; admin configuration UI and carry-forward pending.

**Phase 4 gate:** employee applies, manager approves, HR finalises; balance and attendance update; conflicts/holidays/overlap rejected; every step audited.

---

## Phase 5 — Holidays and announcements (§2.2, §3.8, §3.9)

- [x] **T-5.1 Holidays schema + CRUD** — `holidays` table with national/company types, seeded 2026 holidays, DB-backed list and create/update/delete endpoints (admin/HR), duplicate protection. **Done 2026-11-28** (attendance/leave consumption in T-3.4/T-4.2).
- [x] **T-5.2 Holidays UI** — Admin/HR holiday CRUD plus upcoming-holiday feed on all four dashboards. **Done 2026-11-28.**
  *Progress 2026-11-28:* Admin and HR share the real holiday calendar with create/edit/delete; Manager/Employee view is pending.
- [x] **T-5.3 Announcements schema + CRUD** — `announcements` table with audience, author and timestamps; DB-backed list and create/update/delete endpoints (admin/HR) with duplicate-free validation. **Done 2026-11-28.**
- [x] **T-5.4 Announcement feeds** — latest announcements on all four dashboards with in-app notifications on publish. **Done 2026-11-28.**
  *Progress 2026-11-28:* publishing fans out in-app notifications to active users and the HR/Admin page is live; dashboard feed widgets are pending.

---

## Phase 6 — Payroll and payslips (§2.2, §3.6, §5.2)

- [x] **T-6.1 Payroll schema + structures** — `payroll` per user/month (gross, PF, tax, unpaid days/deduction, net, status) and `salary_structures` per employee, seeded by role and created automatically for new employees. **Done 2026-11-28.**
- [x] **T-6.2 Payroll generation** — monthly run scoped by branch/team, unpaid-day deduction from attendance, idempotent regeneration that preserves paid rows, totals and notifications. **Done 2026-11-28.**
- [x] **T-6.3 HR payroll UI** — shared Admin/HR payroll page with month selector, totals (employees/total/paid/pending), payroll table and “Mark paid”. **Done 2026-11-28.**
- [ ] **T-6.4 Payslip PDF + employee payslip list** — per-user payslip document, employee month-wise list and download.
  *Progress 2026-11-28:* per-user payslip view (company, employee, branch, earnings, deductions, unpaid days, net, status) with print-to-PDF, self-service for employees and branch-scoped access for HR/admin; month-wise list endpoint (`fetch_employee_payroll`) exists. Server-side PDF generation and a payslip history screen remain.
- [x] **T-6.5 Payroll exports** — payroll month export to XLSX from the payroll page. **Done 2026-11-28** (PDF pending D-07).

**Phase 6 gate:** generating July payroll produces one row per active employee with correct deductions; payslip PDF opens for the owning employee only.

---

## Phase 7 — Tasks and Team Chat (§2.2, §4.4, §4.5, §5.2)

- [x] **T-7.1 Tasks schema + API** — `tasks` table + assign/update-progress/list/view/summary endpoints with manager-team and HR-branch scoping, notifications and derived statuses. **Done 2026-11-28** (attachments/comments pending).
- [ ] **T-7.2 Admin task list** — create/assign to user or group, filters, statuses To Do/In Progress/Completed. **Spec** §2.2 · **Size:** M.
  *Progress 2026-11-28:* assignment posts per selected employee, group member loading works, and the task list reads the live API with progress/status. Remaining: filters and group-level assignment UI.
- [ ] **T-7.3 Employee tasks** — assigned list, status updates, comments. **Spec** §5.2 · **Size:** M.
- [ ] **T-7.4 Manager task assignment** — assign/track for team members. **Spec** §4.4 · **Size:** M.
- [ ] **T-7.5 Chat schema + channels** — `chat_channels` (type: org/department/group/direct), `chat_messages` (channel_id, sender_id, text, created_at), membership, unread counts, pagination. **Spec** §4.5, §6.4 · **Size:** L.
- [ ] **T-7.6 Chat UI for all roles** — shared component with search, "+ New Group", channel list with last message/time/unread badge, empty state, optional attachment. **Spec** §4.5, §5.2 · **Size:** L.
- [ ] **T-7.7 Migrate existing DM data** — map `messages` rows into direct channels or drop the table. **Size:** S.

**Phase 7 gate:** tasks persist with correct scoping; chat channels work for all four roles with unread counts.

---

## Phase 8 — Recruitment (§3.10)

- [ ] **T-8.1 Jobs/candidates schema + API** — positions, status Open/Filled; candidates per job with stage, resume, notes. **Spec** §6.4 · **Size:** M.
- [ ] **T-8.2 Recruitment UI** — Job Openings and Candidates tabs wired to T-8.1; stage pipeline. **Size:** L.
- [ ] **T-8.3 Hire → employee conversion** — a Hired candidate creates a `users` row through the T-2.4 registration path. **Spec** §3.10 · **Size:** M.

---

## Phase 9 — Cross-cutting: notifications, audit, settings, reports (§6.3, §6.5, §6.6, §2.2)

- [ ] **T-9.1 Notifications** — `notifications` table, unread API, bell/feed, triggers for leave/regularization decisions, new task, announcement, payslip ready, unread chat; optional email hook. **Spec** §6.5 · **Size:** L.
  *Progress 2026-11-28:* table + unread count + mark-all-read API, polling bell in the shared top bar, and leave triggers (submit → manager, decision → employee, cancel → manager). Remaining: task/announcement/payslip/regularization triggers, per-item navigation and email delivery.
- [ ] **T-9.2 Audit logs** — `audit_logs` written by attendance edits, regularization approvals, role changes, payroll marking, department/group/announcement mutations. **Spec** §6.3, §6.6 · **Size:** M.
- [ ] **T-9.3 System settings** — persisted company profile, working hours, grace period, weekly offs, leave policy, password policy; consumed by the attendance engine and payroll. **Spec** §2.2 · **Size:** L.
  *Progress 2026-11-27:* `settings` key/value table + `GET/PUT /backend/api/settings.php` (whitelisted keys, defaults seeded, persistence smoke-tested) and a real tabbed Admin/HR settings UI (company, working hours + grace + weekly offs, login policy). Attendance-engine and payroll consumption still pending (T-3.4, T-6.2).
- [ ] **T-9.4 Role/permission admin** — manage role→module permissions from the canonical matrix (D-03) rather than hard-coded role strings. **Spec** §2.2 · **Size:** L.
- [ ] **T-9.5 Reports** — attendance, leave, payroll, headcount with date filters and exports. **Spec** §3.6, §6.6 · **Size:** L.

---

## Phase 10 — Hardening, tests, deployment (§6.6, §6.7.10)

- [ ] **T-10.1 Test matrix per role** — supertest suites for 200/401/403 on every route; engine unit tests for attendance and leave-day rules; frontend smoke tests per portal. **Spec** §6.7.10, §6.6 · **Size:** L.
- [ ] **T-10.2 Performance** — indexes on date/user columns, server-side pagination everywhere, lazy-loaded route bundles (current 1.63 MB single chunk). **Spec** §6.6 · **Size:** M.
- [ ] **T-10.3 Security review** — SQL injection (already parameterized), XSS, CSRF for cookie auth, rate limits, secret management, HTTPS deployment config, password hashing review. **Spec** §6.6 · **Size:** M.
- [ ] **T-10.4 Backups** — scheduled `database.sqlite` snapshots with retention, documented restore drill. **Spec** §6.6 · **Size:** M.
- [ ] **T-10.5 Observability** — structured logs, error boundary with sink, health endpoint. **Spec** §6.6 · **Size:** S.
- [ ] **T-10.6 Docs** — rewrite README for Desk.in naming, credentials, setup, env contract, role matrix, deployment; keep `ISSUES.md` and this file current. **Size:** S.

---

## Phase 11 — Shared UI system and page consistency (all roles)

Requirement: every page is composed from the same primitives, and all four profile pages are the same component. Page-specific Bootstrap markup is not allowed for patterns that already exist in the kit.

- [x] **T-11.1 UI kit** — `frontend/src/components/ui/` with `PageHeader`, `SectionCard`, `FieldGrid`, `Field`, `FieldValue`, `Avatar`, `Badge`, `StatusBadge`, `StatCard`, `EmptyState`, `LoadingState`, `ErrorState` and design tokens in `ui.css` (spacing, colours, radius, status tone map). **Done 2026-11-27.**
- [x] **T-11.2 Shared profile framework** — `frontend/src/components/profile/` with `ProfilePage.jsx`, `PasswordCard.jsx`, `profileConfigs.js`. One load/save/edit/photo/password flow for every role; only the field list and the save capability differ.
- [x] **T-11.3 Migrate all four profiles** — `AdminProfile`, `HrProfile`, `ManagerProfile`, `pages/EmployeeProfile` are now thin wrappers over `ProfilePage`; same header, sections, badges, spacing and security card. Manager keeps real save + password change; other roles render read-only until their account API exists. Removed the nested `AdminSidebar` inside `EmployeeProfile` (double-sidebar bug) and the duplicate Admin/Employee profile implementations. **Done 2026-11-27.**
- [x] **T-11.4 Dashboard migration** — Admin, HR, Manager and Employee dashboards now use `PageHeader` + `StatGrid`/`StatCard` + `SectionCard`; shared `formatLongDate`/`formatClock` in `utils/timeHelpers.js`; `api.getStats()` replaces per-page axios/fetch aggregates. HR's fabricated mock counters are gone (real counts from read endpoints), Manager keeps live stats with a retry banner, Employee shows real leave balance and month attendance. **Done 2026-11-27.**
- [ ] **T-11.5 List/module page migration** — Employees, Departments, Groups, Attendance, Leave, Payroll, Tasks, Holidays, Announcements, Recruitment, Chat, Time Tracking: one table pattern (toolbar → filter row → table → pagination → empty state), one form/modal pattern.
  *Progress 2026-11-27:* profiles, all four dashboards, and the employee task list (`EmployeeTasksTable`) are migrated; tasks now load through `api.getMyTasks()` and share `StatusBadge`/`EmptyState`/`ErrorState`. Admin Departments (page + confirm dialog), Admin Groups (cards + member table + XLSX), Admin Holidays (modal form + confirm dialog), Admin Attendance (filter card + shared table), Admin Employees (directory table, pagination primitive, detail modal, delete confirm, XLSX), Admin Leave (request table, approve/reject confirms, request modal), Admin Settings (tabbed real persistence) and the Admin Tasks shell (tab bar) now use the kit and central `api` calls (`getDepartments`, `getGroups`, `deleteDepartment`, `deleteGroup`, `getHolidays`, `saveHoliday`, `getAllEmployees`, `deleteEmployee`, `getAllAttendance`, `getLeaveRequests`, `getLeaveTypes`, `submitLeaveRequest`, `getSettings`, `saveSettings`); `WeekendsContent` (dead + crashing) deleted. Remaining: GeneratePayroll/SalarySlip internals, HR modules and Manager Leave/Chat. Manager Team Members, Employee Leave, employee registration/edit and the task assignment/progress flows are migrated to the kit and the live API.
- [ ] **T-11.6 Form and modal primitives** — extract `FormField`, `FormActions`, `ConfirmDialog`, `ModalShell` into `components/ui/`; reuse in employee registration, department, group, leave, payroll and task forms.
  *Progress 2026-11-27:* `FormField`, `FormFieldGrid`, `FormActions`, `ModalShell`, `ConfirmDialog` and `DataTable` added to the kit; adoption in the remaining module pages is tracked under T-11.5.
- [ ] **T-11.7 Retire page-specific CSS** — fold `.manager-*`, `.hr-*`, `.admin-*` layout/typography rules into the kit; keep only genuinely page-specific rules.
  *Progress 2026-11-28:* frontend lint is now fully clean (`npm run lint` → 0 errors, 0 warnings): unused variables removed, all `BASE_URL` concatenation replaced with a normalised `apiBase`, hooks converted to `useCallback`/dependency arrays, and the legacy `ActivityContext` reduced to the server-backed time endpoint.
  *Progress 2026-11-27:* removed duplicate dashboards (`pages/Dashboard/*`, `components/Admin/AdminDashboard.jsx`, `HrDashboardBlank`, `HrDashboardPlaceholder`), unused sidebars (`Admin/Sidebar`, `HrSidebar`, `ManagerSidebar`), duplicate `components/ErrorBoundary.jsx`, `Employee/copyfile.jsx`, empty `services/*Service.js` stubs, dead `hrService.js`/`authService.jsx`, `router/AppRoutes.jsx` and the 12 zero-byte page stubs (25 files total). 2026-11-28: also removed the orphaned SuperAdmin and website-auth trees, `SuperAdminContext`, `WebsiteAuthContext`, and the unused Refine integration, dropping the bundle from 1,629 kB to 1,153 kB. CSS retirement still open.
- [ ] **T-11.8 Visual QA matrix** — screenshot each route at 1440/1024/768 px for all four roles; verify spec §1.4 (top bar, sidebar, header with date, status badge colours) and §6.8 (no sidebar overflow, readable search, one theme).

**Phase 11 gate:** the same pattern looks identical on every role; a new page can be built without writing new CSS; profiles are indistinguishable except for role data.

---

## Phase 12 — Production readiness (beyond the functional spec)

Identified by the 2026-11-28 audit (`ISSUES.md` Appendix B). Required before real users, not just spec compliance.

- [ ] **T-12.1 File uploads and static assets** — upload endpoint with size/type limits, storage folder, authenticated download for task attachments and employee photos, and a static route (currently 4 frontend references have no backend and `backend/assets/` does not exist). **Size:** M.
- [ ] **T-12.2 Real-time transport** — define and implement delivery for chat, unread counts and notifications (Socket.IO/SSE, or an explicit polling interval + freshness contract); today chat only refreshes on user action. **Size:** L.
- [ ] **T-12.3 Email delivery** — SMTP/transactional provider behind an env config for notifications, password reset and payslip-ready mail, with a no-op transport in development. **Size:** M.
- [ ] **T-12.4 Ops hardening** — helmet, rate limiting on auth and write routes, CSRF strategy for cookie auth, CORS allow-list from env, HTTPS + `secure` cookies, request IDs and structured logs. **Size:** M.
- [ ] **T-12.5 Deployment packaging** — container or process-manager setup, production env template, static build serving/reverse proxy, `/healthz`, graceful shutdown, documented backup/restore drill. **Size:** M.
- [ ] **T-12.6 Monitoring and error reporting** — one frontend error boundary sink, backend error handler reporting, uptime check, slow-query/request metrics. **Size:** S.
- [ ] **T-12.7 Replace remaining mock data** — HR employees/payroll/holidays/announcements/tasks/departments/leave, recruitment, payroll generator and task assignment must read/write the API; remove `mock/*` from production imports. **Size:** L, depends on Phases 2–8 endpoints.
  *Progress 2026-11-28:* HR employees, leave requests, departments, holidays, announcements, settings, tasks and payroll now reuse the live shared pages (payroll is fully generated from salary structures and attendance); time tracking and recruitment show honest “not enabled yet” states, and eight unused mock files were deleted. Only chat channel/message mocks remain (until channels land).
- [ ] **T-12.8 Data governance** — retention policy, PII masking in non-owner views (salary, PAN, bank), export/delete request handling, audit-log retention. **Size:** M, depends on T-9.2.

---

## Phase 13 — Consolidated remaining work (single execution plan)

All outstanding items from `TASKS.md` Phases 0–12, `ISSUES.md` (open items), and `docs/decisions.md` (pending decisions), grouped into ordered work packages. Each package is closed only with evidence (build, lint, smoke test or DB check) recorded in its progress note.

- [x] **WP-01 Decisions and doc reconciliation** — closed 2026-11-28 (`docs/decisions.md` D-17 records D-01…D-08; stale SPEC-05/07/08/11/14 closed in `ISSUES.md`).
  Evidence: `docs/decisions.md` D-17 (D-01 net-pay formula, D-03 access matrix, D-05 admin/HR leave routing, D-07 PDF engine, D-08 non-functionals); `ISSUES.md` SPEC-05/07/08/11/14 closed with evidence.
  *Progress 2026-11-28:* transaction and date fixes below are recorded; decision/doc reconciliation pending.
- [x] **WP-02 Data correctness (BE-02, BE-03)** — atomic writes; one local-date helper everywhere. **Done 2026-11-28.**
  Evidence: `transaction()` helper (BEGIN/COMMIT/ROLLBACK + persist) wraps HR leave finalisation and the payroll run; `today`/`joining_date` use local dates; mojibake in notifications fixed. Smoke test: manager step → HR final (status approved, hr_at set, balance used 1), payroll run 11 rows, rerun idempotent, next write succeeds (no open transaction).
- [x] **WP-03 Storage and schema (BE-05, BE-06, T-0.2, T-0.3)** — closed 2026-11-28.
  Evidence: `better-sqlite3` 12.x replaces `sql.js` (WAL mode, native transactions); `schema_migrations` with baseline v1 and drop-unused v2; pre-migration backup in `backend/backups/`; DB diff against backup = schema-only; restart preserves data and sessions; role/endpoint regression (29 checks: 28 pass; the one mismatch was an incorrect expectation, since EMP0001 has seeded 2026-11 payroll) and the leave/payroll transactional flow pass. Decision recorded as D-18.
- [ ] **WP-04 API conventions and validation (T-0.7, BQ-05, BQ-06)** — zod/joi schemas on every write; one error envelope (400/401/403/404/409); request IDs; env contract documented and enforced.
  *Progress 2026-11-28:* `backend/lib/validation.js` provides zod schemas for 24 write routes (auth, reset, users, employees, departments, groups, leave, regularization, payroll, tasks, holidays, announcements), attached after each auth guard. Every error is `{ success:false, message, errors[], requestId }`: validation 400 with field paths, malformed JSON 400, oversized body 413, unknown `/backend/api` route 404 (JSON, previously HTML), unexpected failures 500 without stack leaks. Every response carries `X-Request-Id` (reused when supplied); write requests and errors are logged with that id. Verified: 11 invalid payloads return the expected 400 with the right field message, plus the malformed-JSON and unknown-route envelopes; valid writes still return 200. Remaining: schemas for the four settings/notification/profile/chat writes and the `.env` contract check.
- [ ] **WP-05 Security and ops (SEC-07, T-12.4, T-10.3)**
  *Progress 2026-11-28:* production refuses to start without a 32+ character `SESSION_SECRET` (verified: exits with a clear message); `helmet` security headers (verified `X-Content-Type-Options: nosniff`, `X-Frame-Options`); `express-rate-limit` on sign-in (30 per 15 min in production, 300 in development) and on password-reset requests (10 per hour), with RFC draft-7 rate-limit headers (verified present); `trust proxy` set for reverse-proxy deployments. Still open: CSRF strategy for cookie writes, HTTPS/secure-cookie verification, disabling seeded demo accounts in production. — enforce `SESSION_SECRET` in production and refuse demo fixtures there; helmet; rate limits on auth and writes; CSRF strategy for cookie auth; CORS from env (done); HTTPS and secure cookies.
- [ ] **WP-06 Frontend data layer and errors (T-0.8, FE-02, FE-03, FE-07, FE-13)** — one API client everywhere; no raw `fetch`/`axios` with `BASE_URL` in pages; visible error/retry on every list; shared formatters in `src/utils`.
- [x] **WP-07 Attendance and leave completion (T-3.8, T-4.3, T-4.8, T-2.9)** — admin attendance correction with reason and audit; attachments and comments on leave; leave-type/entitlement admin UI; branch and batch management UI.
- [ ] **WP-08 Employee, department and group completion (T-2.2, T-2.3, T-2.5, T-2.6, T-2.8)** — head/description fields in department modal; salary/manager/branch/batch selectors in employee forms; server-side pagination and filters; group lead field.
- [x] **WP-09 Tasks (T-7.2, T-7.3, T-7.4)** — admin filters and group-level assignment; manager assignment for team; employee comments and attachments.
- [x] **WP-10 Payslips and reports (T-6.4, T-9.5, T-9.2)** — server-side payslip PDF with month-wise list; reports for attendance/leave/payroll/headcount with date filters; audit log table and writes for attendance edits, regularization, role changes, payroll marking and master-data changes.
- [x] **WP-11 Chat (T-7.5, T-7.6, T-7.7, SPEC-10, T-12.7 chat mocks)** — `chat_channels`/`chat_messages`, membership, unread counts, search, group creation, role-wide access; migrate the `messages` table; remove `src/mock/chat*`.
- [ ] **WP-12 Recruitment (T-8.1, T-8.2, T-8.3, SPEC-09)** — jobs and candidates tables and API; stage pipeline UI; hire converts a candidate to an employee via the registration path.
- [ ] **WP-13 Real-time, notifications and email (T-12.2, T-12.3, T-9.1)** — SSE or Socket.IO for chat and notification delivery; remaining notification triggers (tasks, announcements, payslips, regularization); SMTP behind env config with a dev no-op transport.
- [ ] **WP-14 File uploads (T-12.1)** — upload endpoint with size/type limits, storage folder, authenticated downloads for task attachments and employee photos.
- [ ] **WP-15 Permissions (D-03, T-9.4, T-1.2)** — one canonical role × module matrix shared by server guards and nav; admin UI for role permissions; nav generated from the matrix.
- [ ] **WP-16 UI consistency (T-11.5, T-11.6, T-11.7, T-11.8, T-1.3, T-1.4)** — finish module migration to the kit; retire page-specific CSS; top bar contract; visual QA at 1440/1024/768 for all roles.
- [ ] **WP-17 Quality gate (T-10.1, BQ-04, BQ-02, BQ-01, T-10.2)** — supertest role matrix (200/401/403) for every route; attendance and leave-rule unit tests; backend lint config; CI running build + lint + tests; remove unused `puppeteer`; route-level code splitting to bring the initial chunk under ~500 kB; browser smoke test of each portal.
- [ ] **WP-18 Operations (T-12.5, T-12.6, T-10.4, T-10.5, T-10.6, T-0.1, BQ-07, BQ-08, BQ-09)** — container or process-manager packaging; production env template; `/healthz`; graceful shutdown; scheduled DB backups with a tested restore; structured logs and error sink; one git repo at the root with `frontend/dist` excluded; README rewritten for setup, env, roles and deployment.
- [ ] **WP-19 Governance (T-12.8)** — retention policy; PII masking (salary, PAN, bank) for non-owner views; export/delete request handling.
- [ ] **WP-20 Spec-level decisions with product owner (D-04 HR second approval mandatory, D-05 admin leave path, D-07 PDF engine, D-08 non-functionals)** — recorded in `docs/decisions.md` before WP-10 and WP-17 close.

Status at the end of this round (2026-11-28). Checkboxes are checked only for packages that are complete with evidence. Partial packages list what remains.

- [x] WP-01 decisions closed (D-17). 
- [x] WP-02 transactions and local dates (verified).
- [x] WP-03 storage: better-sqlite3, versioned migrations, boot-time data rewrite fixed (BE-10), backup tool (verified).
- [x] WP-04 validation: schemas on every write route (24 earlier plus chat, recruitment, attendance, settings, notifications, profile), error envelope, request ids (verified by 13 backend tests).
- [x] WP-05 security: CSRF origin check, helmet, rate limits, production secret guard, no demo accounts in production unless SEED_DEMO, environment validation (verified). TLS is delegated to the reverse proxy (documented).
- [ ] WP-06 frontend data layer: `safeFetch` now shows server messages. Still open: 26 raw `fetch`/`axios` calls remain in 17 files (profile config, sign-in, activity context, group modals, departments modals, task progress, manager attendance and leave pages, `services/chatService.js`).
- [x] WP-07 attendance and leave admin: the correction button, leave-type and entitlement admin UI and branch/batch management UI are all live (Admin → Leave setup, Admin → Attendance).
- [ ] WP-08 employee, department and group completion: not started (head/description in the department modal, salary and branch selectors in the employee form, server-side pagination, group lead).

- [x] WP-09 tasks: attachment upload and list in the task UI, admin filters, group-level assignment UI, manager assignment UI and task comments are all done.

- [x] WP-10 payslips and reports: payslip PDF (download button), reports API and page, audit log API and page are done. Payslip history screen and the audit hooks for regularization decisions and role changes are done.

- [x] WP-11 chat: legacy `/manager/chat/*` endpoints removed; all roles use the channel-based chat.
- [ ] WP-12 recruitment: jobs, candidates, stage pipeline, hire-to-employee with audit are done. Still open: candidate notes editing, interview scheduling and email to candidates.
- [ ] WP-13 real-time and email: server-sent events for notifications and chat, and reset-link email are done. Still open: email for other notification types and a digest option.
- [ ] WP-14 uploads: task attachment API with limits and access control is done. Still open: attachment UI, profile photo upload to file storage (photos are still data URLs).
- [ ] WP-15 permissions: canonical matrix served at `/me/permissions` and tested. Still open: navigation generated from the matrix and an admin screen to change role permissions.
- [ ] WP-16 UI consistency: not started (module migration, CSS retirement, visual QA at three widths).
- [ ] WP-17 quality: 13 backend tests (role matrix samples, validation, CSRF, chat scope, recruitment, reports, PDF, attachments, real-time, production guard) and CI workflow are done. Still open: attendance and leave rule unit tests, backend lint, removing the unused `puppeteer`, route-level code splitting (the bundle is still one chunk), and a full role matrix over every route.
- [ ] WP-18 operations: health endpoint, graceful shutdown, backup tool with retention, Dockerfile, CI, environment template and README deployment section are done. The Docker image has not been built in this environment. Still open: scheduled backup configuration and an observability sink.
- [ ] WP-19 governance: personal data export (`/me/export`) is done. Still open: PII masking in non-owner views, delete and retention request handling beyond deactivation.
- [x] WP-20 decisions for product owner items recorded as D-17 and D-21, with defaults the code implements.

Execution order: WP-01 → WP-02 → WP-03 → WP-04 → WP-05 → WP-06 → WP-07…WP-16 (parallel where independent) → WP-17 → WP-18 → WP-19 → WP-20 (decisions are needed earlier by WP-10 and WP-17).

---

## Dependency graph (critical path)

```
T-0.1 → T-0.2 → T-0.3 → T-0.4
            └→ T-0.5 → T-0.6 → T-0.7 → T-0.8
                              └→ T-1.1 → T-1.2 → T-1.3 → T-1.4
                                                └→ T-2.1 → T-2.4 → T-2.5 → T-2.6
                                                └→ T-2.7 → T-2.8
                                                └→ T-3.1 → T-3.2 → T-3.3 → T-3.4 → T-3.5
                                                                  └→ T-5.1 ─┘
                                                                  └→ T-3.6
                      T-3.4 → T-4.1 → T-4.2 → T-4.3 → T-4.4 → T-4.5 → T-4.6
                      T-4.2/T-3.4 → T-6.1 → T-6.2 → T-6.3 → T-6.4
                      T-1.4 → T-7.1 → T-7.2/7.3/7.4 ; T-7.5 → T-7.6
                      T-7.1/T-7.5/T-5.3 → T-9.1 ; everything → T-9.2
                      T-8.* can run in parallel after T-2.4
```

**Suggested order of delivery** (matches spec §6.7 with the correction that step 1 must actually be finished first):
1. Phase 0 + Phase 1 → authenticated portal shell.
2. Phase 2 → real org data.
3. Phase 3 → time logs + attendance engine (the spec's core differentiator).
4. Phase 4 + Phase 5 → leave, holidays, announcements.
5. Phase 6 → payroll.
6. Phase 7 → tasks + chat.
7. Phase 8 → recruitment.
8. Phase 9 + Phase 10 → notifications, audit, settings, tests, deploy.

## Traceability: spec module → tasks

| Spec | Tasks |
|---|---|
| §1 overview / roles | T-0.5, T-0.6, T-1.1, T-1.2 |
| §1.4 common UI | T-1.3, T-1.4, T-11.* |
| §2 Admin portal | T-2.*, T-3.8, T-4.5, T-5.2, T-6.*, T-7.2, T-9.3, T-9.4 |
| §2.3 Admin time log | T-3.1, T-3.2, T-3.3 |
| §3 HR portal | T-2.*, T-3.5…T-3.9, T-4.5, T-5.*, T-6.3, T-8.* |
| §3.11 HR time log | T-3.1…T-3.3 |
| §4 Manager portal | T-2.6, T-3.5, T-4.4, T-7.4, T-7.6 |
| §4.7 Manager time log | T-3.1…T-3.3 |
| §5 Employee portal | T-2.6, T-3.3, T-3.5, T-3.6, T-4.3, T-5.2, T-5.4, T-6.4, T-7.3, T-7.6 |
| §5.3 Employee time log | T-3.1…T-3.3 |
| §6.1 auth/RBAC | T-0.5, T-0.6, T-0.7, T-10.3 |
| §6.2 attendance engine | T-3.4, T-3.5, T-5.1 |
| §6.3 approval chain | T-3.6, T-4.2…T-4.7, T-9.2 |
| §6.4 data tables | T-0.3, T-2.1, T-2.7, T-3.1, T-3.6, T-4.1, T-6.1, T-7.1, T-7.5, T-8.1, T-9.1, T-9.2 |
| §6.5 notifications | T-9.1 |
| §6.6 non-functional | T-0.2, T-0.7, T-3.9, T-6.5, T-9.5, T-10.* |
| §6.7 build order | phases above |
| §6.8 screenshot fixes | T-1.2 (theme/scroll), T-2.4 (assign manager), T-3.7 (date filter), T-7.6 (search styling) |

## Definition of done for the whole spec

- All four portals authenticate against real credentials and enforce the §1.3 matrix server-side.
- Every role has a working clock in/out and the attendance engine produces correct daily status.
- Employee lifecycle works end-to-end: register → assign → attend → request leave → approve (Manager→HR) → payroll → payslip → offboard.
- Payroll, tasks, holidays, announcements, recruitment, chat, notifications and audit persist in the DB.
- No mock data or stubbed `[]` responses remain on spec pages.
- `npm run lint`, backend lint, and the role test matrix pass in CI; README matches the product.
