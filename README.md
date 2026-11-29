# Employee Management System

A full-stack **HR & Employee Management System** built with React 19 + Vite 7 (frontend) and Node.js Express + SQLite (backend).

---

## Project Structure

```
C:\D\Netra\
├── frontend/              ← React 19 + Vite 7
│   ├── src/
│   │   ├── components/    ← Shared UI kit, role modules, profile framework
│   │   ├── pages/         ← Route-level page components
│   │   ├── context/       ← AuthContext, ActivityContext
│   │   ├── layouts/       ← Admin/HR/Manager/Employee portal shells
│   │   ├── services/      ← Chat service
│   │   └── App.jsx        ← Root app with router and route guards
│   ├── .env               ← VITE_API_URL=/
│   ├── vite.config.js     ← Proxy → localhost:8000
│   └── package.json
│
├── backend/               ← Node.js Express + SQLite
│   ├── server.js          ← All REST endpoints
│   ├── database.sqlite    ← Persisted SQLite DB (auto-created)
│   └── package.json
│
├── docs/                  ← Project documentation & sample data
│
├── package.json           ← Monorepo root (concurrently scripts)
├── .gitignore
└── README.md
```

---

## Quick Start

> **Prerequisites**: Node.js 18+ installed

```bash
# From the project root (C:\D\Job)
npm install          # installs concurrently
npm run dev          # starts BOTH servers simultaneously
```

| Server   | URL                        |
|----------|---------------------------|
| Frontend | http://localhost:5173      |
| Backend  | http://localhost:8000      |

---

## Login Credentials

Open **http://localhost:5173/login** (alias: `/LoginFetch`) and sign in with the employee ID or company email plus password. Credentials are verified server-side with bcrypt (`POST /backend/api/auth/login.php`) and the session is an HTTP-only cookie.

| Role     | Employee ID | Email | Password  |
|----------|-------------|-------|-----------|
| Admin    | `ADMIN001`  | john.admin@company.com | `Admin@123` |
| Manager (India) | `EMPMGR001` | rahul.manager@company.com | `Mgr@001` |
| Manager (UAE)   | `EMPMGR002` | sarah.manager@company.com | `Mgr@002` |
| HR (India)      | `HR0001`    | priya.hr@company.com | `Hr@001` |
| HR (UAE)        | `HR0002`    | aisha.hr@company.com | `Hr@002` |
| Employee (India) | `EMP0001`  | ravi.kumar@company.com | `Emp@001` |
| Employee (UAE)   | `EMP0005`  | kiran.das@company.com | `Emp@005` |

Notes:
- Five consecutive failed attempts lock the account for 15 minutes (configurable in Settings).
- Sessions expire after 30 minutes of inactivity (`SESSION_MINUTES`) and are restored on page refresh.
- The seeded demo accounts are development fixtures. Seed data is inserted only once; disable or change these accounts before production.
- Environment variables used by the backend: `PORT`, `SESSION_SECRET`, `SESSION_MINUTES`, `FRONTEND_URL`, `NODE_ENV`.
- **Production**: set `NODE_ENV=production` and a random `SESSION_SECRET` of 32+ characters; the server refuses to start otherwise. Sign-in is limited to 30 attempts per 15 minutes per address (300 in development). Demo accounts must be disabled or rotated before go-live (still open, see `ISSUES.md` SEC-07).

## Password management

| Actor | Can reset | Notes |
|---|---|---|
| Admin | anyone | managers and HR included |
| Manager | own direct reports | cannot reset other teams or HR/manager accounts |
| HR | employees in their branch | cannot reset managers or other branches |
| Employee | nobody else | changes own password from My Profile |

Reset generates a one-time temporary password (or accepts a custom one of 8+ characters) and sets `must_change_password`; the user sees a banner until they change it. Self-service “forgot password” email tokens are not implemented yet.

## Organisation model

- **Branches**: India and UAE, each with a country and timezone. HR users are scoped to their own branch for employees, attendance, leave and reports.
- **Managers**: multiple managers, each seeing only their direct reports (`users.manager_id`).
- **Batches**: onboarding batches (India Engineering 2025, UAE Sales 2025, Corporate HR & Finance) group employees under a branch/manager; shown on employee and profile records.
- **HR**: multiple HR users (`HR0001` India, `HR0002` UAE); the same person cannot act on another branch.
- **Notifications**: leave submissions notify the reporting manager; decisions notify the employee; the bell in the top bar polls every minute.
- **Employee leave**: Apply from **Leave** in the employee portal, cancel while pending; the request appears immediately in the manager's Leave Requests queue.

## Payroll

- Salary structures are seeded by role and created automatically for new employees (`basic`, HRA, allowances, PF, tax).
- Admin/HR run a month from **Payroll → Generate payroll**; active employees in scope get a payroll row, unpaid days from attendance are deducted, and totals (employees / net / paid / pending) are shown.
- Regenerating preserves rows already marked paid.
- Employees open **Salary Slip** to view their payslip; HR/admin can open any employee in their scope. Use the browser print dialog to save a PDF (server-side PDF export is pending).

## Attendance and time logs

- Every dashboard has a **Time clock** card: clock in/out with server time, a live session timer, worked-today total and today's attendance badge. One open session per user; duplicate clock-in is rejected.
- `time_logs` stores each session (user, date, clock-in/out, duration, IP, status). Legacy seeded attendance was migrated into sessions.
- The attendance engine derives `present` / `late` (shift start + grace) / `half_day` (<4h) / `absent` (past day, no log, no approved leave) / `on_leave` from logs, approved leave, holidays and weekly offs, using Settings.
- Employees request corrections from **My Attendance → Regularize**; the manager (or HR/admin) approves or rejects from the attendance/time-tracking correction queue. Approved corrections update the attendance row and notify the employee.
- HR **Time Tracking** shows sessions by date, totals, running sessions, a month recompute and the correction queue.

## Leave

- Leave types (Casual 12, Sick 10, Earned 15, Maternity/Paternity 60, Unpaid) and yearly balances are seeded per employee and created automatically for new hires.
- Employees apply from **Leave** with type, dates, half-day and reason; the server counts working days (skipping holidays and weekly offs), blocks overlaps and insufficient paid balances, and notifies the reporting manager.
- Pending requests can be cancelled. The reporting manager approves first; HR (or an admin override) finalises. Only final approval consumes the balance, marks attendance as `on_leave`, and notifies the employee. Managers without a reporting manager route to an admin and cannot approve their own leave.
- Balances for the current year are shown on the employee leave page.

---

## Tech Stack

### Frontend
| Package | Version | Purpose |
|---------|---------|---------|
| React | 19 | UI framework |
| Vite | 7 | Build tool + dev server |
| React Router | v6 | Client-side routing |
| Bootstrap | 5 | Styling |

### Backend
| Package | Version | Purpose |
|---------|---------|---------|
| Express | 4 | HTTP server |
| better-sqlite3 | ^12 | SQLite (synchronous API, WAL mode, real transactions) |
| cors | 2 | Cross-origin requests |
| express-session | 1 | Session management |

---

## Authentication & access control

- `/login` (alias `/LoginFetch`) authenticates against `POST /backend/api/auth/login.php` with an employee ID or email; the server sets an HTTP-only session cookie stored in SQLite, so sessions survive restarts.
- `/forgot-password` creates a single-use, 30-minute reset token (SHA-256 hashed). In development the reset link is returned in the response; production email delivery is pending.
- `/reset-password?token=…` sets the new password.
- A temporary password issued by an admin/manager/HR forces `/change-password` before any other API call is allowed (HTTP 428).
- Route access is enforced by the server (`requireAuth`/`requireRole` + branch/team/self scoping) and mirrored by `ProtectedRoute` in the router; hiding UI is never the only control.

---

## Available Routes

| Path | Access |
|------|--------|
| `/` | Public (Home) |
| `/login` (alias `/LoginFetch`) | Public (Login) |
| `/forgot-password`, `/reset-password` | Public (account recovery) |
| `/admin/*` | Admin |
| `/hr/*` | HR (branch-scoped data) |
| `/manager/*` | Manager (direct reports) |
| `/employee/*` | Employee (self) |

---

## Running Servers Individually

```bash
# Backend only (port 8000)
npm run dev:backend

# Frontend only (port 5173)
npm run dev:frontend

# Production build
npm run build
```

---

## Notes

- The SQLite database is created on first backend run at `backend/database.sqlite` (WAL mode; `-wal`/`-shm` sidecar files are normal).
- Schema is versioned in `schema_migrations`: version 1 is the baseline (idempotent), version 2 drops legacy unused tables. New schema changes are added as new migrations in `server.js`, never by editing an applied one.
- Back up by copying `database.sqlite` while the backend is stopped, or with `sqlite3 .backup` while running. Copies made by the old `sql.js` build are compatible.
- Transactions: multi-row business operations (leave finalisation, payroll runs) go through `transaction()`, which rolls back everything on error.

## API errors

Errors use one shape: `{ "success": false, "message": "...", "requestId": "..." }`. Validation errors add `errors: [{ "path": "field", "message": "..." }]`. Quote the `requestId` (also sent as the `X-Request-Id` header) when reporting a problem; the server log has the matching entry.
- Vite proxies `/backend/*` (including `/backend/api/*`) to `http://localhost:8000`
- All API calls from frontend go through the Vite dev server proxy — no CORS issues

## Deployment and operations

**Single container (recommended):** the Dockerfile builds the frontend and runs the API, which also serves the built app and `/healthz`. All persistent state (database, task attachments, backups) lives in `/app/backend/data`, which is the volume to keep.

```bash
docker build -t deskin .
docker run -p 8000:8000 \
  -e SESSION_SECRET="$(openssl rand -hex 32)" \
  -e FRONTEND_URL=https://hr.example.com \
  -e BOOTSTRAP_ADMIN_EMAIL=admin@example.com \
  -e BOOTSTRAP_ADMIN_PASSWORD="a-long-initial-password" \
  -v deskin-data:/app/backend/data \
  deskin
```

- TLS: terminate HTTPS at a reverse proxy (nginx, Caddy, a cloud load balancer). Cookies are `Secure` in production, so the app must be served over HTTPS.
- Production never seeds demo accounts. On an empty database it creates one admin from `BOOTSTRAP_ADMIN_*`, who must change the password at first sign-in. Set `SEED_DEMO=true` only for demos.
- Health: `GET /healthz` returns `200` with uptime and open real-time connections, or `503` if the database is unreachable.
- Shutdown: `SIGTERM` stops accepting requests, closes the database, and exits.

**Backups:** `node lib/backup.js` (run from `backend/`) writes a consistent snapshot with `VACUUM INTO`, safe while the server runs, and keeps the newest `BACKUP_KEEP` files. Schedule it with cron or Task Scheduler, for example daily at 02:00. Restore by stopping the server and copying a snapshot over `database.sqlite` (remove the `-wal` and `-shm` files first). Test a restore before relying on backups.

**Tests and CI:** `cd backend && npm test` runs the API suite (role matrix, validation, CSRF, chat scope, recruitment, reports, PDF, attachments, real-time, production guard) against a temporary database. `.github/workflows/ci.yml` runs frontend lint and build, then the backend tests.

**Real-time:** notifications and chat push over `GET /backend/api/notifications/stream` (server-sent events). Through a reverse proxy, disable response buffering for that path.

**Email:** configure `SMTP_*` to send password-reset links. Without SMTP the link is never sent or returned in production.

**Audit:** sensitive changes (payroll payments, attendance corrections, department deletion, deactivations, recruitment hires) are recorded in the audit log, visible to admins at `/admin/audit`.

