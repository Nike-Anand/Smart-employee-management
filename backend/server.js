const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { schemas: S, validate, requestId, requestLog, apiNotFound, errorHandler } = require('./lib/validation');

const { validateEnvironment } = require('./lib/env');
const features = require('./routes/features');
const realtime = require('./lib/realtime');
const { sendMail } = require('./lib/mailer');
validateEnvironment(process.env);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const KNOWN_DEV_SECRETS = new Set(['dev-secret-change-me', '']);
if (IS_PRODUCTION && (!process.env.SESSION_SECRET || KNOWN_DEV_SECRETS.has(process.env.SESSION_SECRET) || process.env.SESSION_SECRET.length < 32)) {
  console.error('Refusing to start: set SESSION_SECRET (32+ random characters) when NODE_ENV=production.');
  process.exit(1);
}
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-secret-change-me';

const app = express();
app.set('trust proxy', 1);
app.use(requestId);
app.use(requestLog);
// CSRF defence for cookie-authenticated writes: a browser write must come from an allowed origin.
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
app.use((req, res, next) => {
  if (!UNSAFE_METHODS.has(req.method) || !req.path.startsWith('/backend/api/')) return next();
  let origin = req.get('origin');
  if (!origin && req.get('referer')) {
    try { origin = new URL(req.get('referer')).origin; } catch { origin = null; }
  }
  if (origin) {
    if (ALLOWED_ORIGINS.includes(origin)) return next();
    return res.status(403).json({ success: false, message: 'Forbidden: request origin is not allowed', requestId: req.requestId });
  }
  // No Origin/Referer: only non-browser clients (no session cookie) may write.
  if ((req.get('cookie') || '').includes('connect.sid=')) {
    return res.status(403).json({ success: false, message: 'Forbidden: missing request origin', requestId: req.requestId });
  }
  return next();
});
const PORT = process.env.PORT || 8000;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'database.sqlite');

// ----------------------------------------------------------------
// SQLite via better-sqlite3 (synchronous API, WAL, transactions)
// ----------------------------------------------------------------
let raw;
let db;

// better-sqlite3 binds booleans and undefined differently from the old driver; normalise here.
function normaliseParams(args) {
  const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
  return flat.map((value) => {
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (value === undefined) return null;
    return value;
  });
}

function prepareStatement(sql) {
  const stmt = raw.prepare(sql);
  return {
    run: (...args) => stmt.run(...normaliseParams(args)),
    get: (...args) => stmt.get(...normaliseParams(args)),
    all: (...args) => stmt.all(...normaliseParams(args)),
  };
}

db = {
  prepare: prepareStatement,
  run: (sql, params = []) => raw.prepare(sql).run(...normaliseParams([params])),
  exec: (sql) => raw.exec(sql),
};

function createBaseline() {
  db.run(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','hr','manager','employee')),
      department_id INTEGER,
      designation TEXT,
      phone TEXT,
      dob TEXT,
      gender TEXT,
      address TEXT,
      permanent_address TEXT,
      emergency_contact TEXT,
      joining_date TEXT,
      work_location TEXT,
      qualifications TEXT,
      skills TEXT,
      photo_url TEXT,
      manager_id INTEGER,
      leave_balance INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      is_active INTEGER DEFAULT 1,
      failed_attempts INTEGER DEFAULT 0,
      locked_until TEXT,
      last_login_at TEXT,
      branch_id INTEGER,
      batch_id INTEGER,
      must_change_password INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (department_id) REFERENCES departments(id),
      FOREIGN KEY (manager_id) REFERENCES users(id)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS leave_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      manager_id INTEGER NOT NULL,
      leave_type TEXT NOT NULL,
      from_date TEXT NOT NULL,
      to_date TEXT NOT NULL,
      days REAL NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','deferred')),
      approver_id INTEGER,
      acted_at TEXT,
      rejection_reason TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (employee_id) REFERENCES users(id),
      FOREIGN KEY (manager_id) REFERENCES users(id),
      FOREIGN KEY (approver_id) REFERENCES users(id)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      check_in TEXT,
      check_out TEXT,
      status TEXT NOT NULL DEFAULT 'absent' CHECK(status IN ('present','absent','late','on_leave','half_day')),
      hours REAL DEFAULT 0,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(employee_id, date),
      FOREIGN KEY (employee_id) REFERENCES users(id)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      read_at TEXT,
      FOREIGN KEY (sender_id) REFERENCES users(id),
      FOREIGN KEY (receiver_id) REFERENCES users(id)
    );
  `);

  // Application users (email/password based auth)

  // Password reset tokens (single-use, hashed, 30 min expiry)

  // Key/value system settings (company profile, working hours, login policy)
  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT ''
    );
  `);

  // Multi-country organisation: branches, onboarding batches, notifications
  db.run(`
    CREATE TABLE IF NOT EXISTS branches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      country TEXT,
      timezone TEXT
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS employee_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      branch_id INTEGER,
      manager_id INTEGER,
      start_date TEXT,
      description TEXT,
      FOREIGN KEY (branch_id) REFERENCES branches(id),
      FOREIGN KEY (manager_id) REFERENCES users(id)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT,
      link TEXT,
      read_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  // Persistent express-session storage and password reset tokens
  db.run(`
    CREATE TABLE IF NOT EXISTS session_store (
      sid TEXT PRIMARY KEY,
      sess TEXT NOT NULL,
      expires INTEGER NOT NULL
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  // Groups, group membership and tasks
  db.run(`
    CREATE TABLE IF NOT EXISTS groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      created_by INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS group_members (
      group_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      UNIQUE(group_id, user_id),
      FOREIGN KEY (group_id) REFERENCES groups(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      assigned_to INTEGER,
      assigned_by INTEGER,
      group_id INTEGER,
      priority TEXT DEFAULT 'medium',
      due_date TEXT,
      status TEXT DEFAULT 'pending',
      progress INTEGER DEFAULT 0,
      remarks TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (assigned_to) REFERENCES users(id),
      FOREIGN KEY (assigned_by) REFERENCES users(id),
      FOREIGN KEY (group_id) REFERENCES groups(id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS holidays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      date TEXT NOT NULL,
      type TEXT DEFAULT 'company',
      description TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(name, date)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      audience TEXT DEFAULT 'all',
      created_by INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS salary_structures (
      user_id INTEGER PRIMARY KEY,
      basic REAL NOT NULL DEFAULT 0,
      hra REAL NOT NULL DEFAULT 0,
      allowances REAL NOT NULL DEFAULT 0,
      pf REAL NOT NULL DEFAULT 0,
      tax REAL NOT NULL DEFAULT 0,
      updated_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS payroll (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      month TEXT NOT NULL,
      basic REAL NOT NULL DEFAULT 0,
      hra REAL NOT NULL DEFAULT 0,
      allowances REAL NOT NULL DEFAULT 0,
      gross REAL NOT NULL DEFAULT 0,
      pf REAL NOT NULL DEFAULT 0,
      tax REAL NOT NULL DEFAULT 0,
      unpaid_leave_days REAL NOT NULL DEFAULT 0,
      unpaid_deduction REAL NOT NULL DEFAULT 0,
      net_pay REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      generated_at TEXT,
      paid_at TEXT,
      UNIQUE(user_id, month),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS time_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      clock_in TEXT NOT NULL,
      clock_out TEXT,
      duration_minutes INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'running',
      ip_address TEXT,
      created_at TEXT,
      updated_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS regularizations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      attendance_date TEXT NOT NULL,
      requested_check_in TEXT,
      requested_check_out TEXT,
      reason TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      manager_id INTEGER,
      approver_id INTEGER,
      acted_at TEXT,
      remarks TEXT,
      created_at TEXT,
      updated_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS leave_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      days_per_year REAL NOT NULL DEFAULT 0,
      is_paid INTEGER NOT NULL DEFAULT 1
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS leave_balances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      leave_type_id INTEGER NOT NULL,
      year INTEGER NOT NULL,
      entitled REAL NOT NULL DEFAULT 0,
      used REAL NOT NULL DEFAULT 0,
      UNIQUE(user_id, leave_type_id, year),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (leave_type_id) REFERENCES leave_types(id)
    );
  `);

  DEFAULT_SETTINGS.forEach(([key, value]) => {
    db.run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [key, value]);
  });

  ensureColumn('leave_requests', 'hr_approved_at', 'TEXT');

  // Remove historical duplicate leave rows produced by the old non-idempotent seed
  db.run(`
    DELETE FROM leave_requests
    WHERE id NOT IN (
      SELECT MIN(id) FROM leave_requests
      GROUP BY employee_id, leave_type, from_date, to_date
    )
  `);

  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_leave_unique ON leave_requests (employee_id, leave_type, from_date, to_date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_leave_manager_status ON leave_requests (manager_id, status)');
  db.run('CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance (date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_attendance_employee_date ON attendance (employee_id, date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_users_manager ON users (manager_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_users_branch ON users (branch_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_messages_pair ON messages (sender_id, receiver_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, read_at)');
  db.run('CREATE INDEX IF NOT EXISTS idx_session_expires ON session_store (expires)');
  db.run('CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members (user_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks (assigned_to, status)');
  db.run('CREATE INDEX IF NOT EXISTS idx_tasks_group ON tasks (group_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_payroll_month ON payroll (month, status)');
  db.run('CREATE INDEX IF NOT EXISTS idx_payroll_user ON payroll (user_id, month)');
  db.run('CREATE INDEX IF NOT EXISTS idx_holidays_date ON holidays (date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_time_logs_user_date ON time_logs (user_id, date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_time_logs_date ON time_logs (date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_regularizations_user ON regularizations (user_id, attendance_date)');
  db.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_regularizations_pending ON regularizations (user_id, attendance_date) WHERE status = 'pending'");
  db.run('CREATE INDEX IF NOT EXISTS idx_leave_balances_user ON leave_balances (user_id, year)');

}

// Column upgrades that must run on every boot, including databases that already applied the baseline.
function ensureColumns() {
  ensureColumn('users', 'failed_attempts', 'INTEGER DEFAULT 0');
  ensureColumn('users', 'locked_until', 'TEXT');
  ensureColumn('users', 'last_login_at', 'TEXT');
  ensureColumn('users', 'branch_id', 'INTEGER');
  ensureColumn('users', 'batch_id', 'INTEGER');
  ensureColumn('users', 'must_change_password', 'INTEGER DEFAULT 0');
  ensureColumn('departments', 'head_id', 'INTEGER');
  ensureColumn('departments', 'description', 'TEXT');
  ensureColumn('groups', 'department_id', 'INTEGER');
  ensureColumn('groups', 'lead_id', 'INTEGER');
  ensureColumn('attendance', 'late_minutes', 'INTEGER DEFAULT 0');
  ensureColumn('attendance', 'notes', 'TEXT');
  ensureColumn('time_logs', 'project_id', 'INTEGER');
  ensureColumn('time_logs', 'break_minutes', 'INTEGER DEFAULT 0');
  ensureColumn('time_logs', 'lunch_minutes', 'INTEGER DEFAULT 0');
  ensureColumn('time_logs', 'break_started_at', 'TEXT');
  ensureColumn('time_logs', 'break_type', 'TEXT');
  ensureColumn('leave_requests', 'leave_type_id', 'INTEGER');
  ensureColumn('leave_requests', 'is_half_day', 'INTEGER DEFAULT 0');
  ensureColumn('leave_requests', 'manager_approved_at', 'TEXT');
}

async function initDb() {
  raw = new Database(DB_PATH);
  raw.pragma('journal_mode = WAL');
  migrate(SCHEMA_MIGRATIONS);
  ensureColumns();
  db.run("DELETE FROM session_store WHERE expires < " + Date.now());
  if (IS_PRODUCTION && process.env.SEED_DEMO !== 'true') {
    bootstrapProductionAdmin();
  } else {
    seed();
    seedOrganisation();
  }
  seedProjects();
  migrate(DATA_MIGRATIONS);
}

function seedProjects() {
  db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS project_members (
      project_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (project_id, user_id)
    );
  `);
  db.run('CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members (user_id)');
  const defaults = [
    ['P001', 'Website Redesign'],
    ['P002', 'Mobile App'],
    ['P003', 'Internal Tools'],
    ['P004', 'Client Support'],
  ];
  defaults.forEach(([code, name]) => {
    db.run('INSERT OR IGNORE INTO projects (code, name, is_active) VALUES (?, ?, 1)', [code, name]);
  });
}

function migrate(list) {
  raw.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)');
  const applied = new Set(all('SELECT version FROM schema_migrations').map((row) => row.version));
  list.forEach((migration) => {
    if (applied.has(migration.version)) return;
    transaction(() => {
      migration.up();
      run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [
        migration.version, migration.name, new Date().toISOString(),
      ]);
    });
    console.log(`Applied migration ${migration.version}: ${migration.name}`);
  });
}

function dropUnusedTables() {
  db.run('DROP TABLE IF EXISTS password_reset_tokens');
  db.run('DROP TABLE IF EXISTS app_users');
  db.run('DROP TABLE IF EXISTS sessions');
}

// Schema changes run before seeding.
const SCHEMA_MIGRATIONS = [
  { version: 1, name: 'baseline', up: createBaseline },
  { version: 2, name: 'drop_unused_tables', up: dropUnusedTables },
  { version: 5, name: 'feature_tables', up: () => features.createSchema(db) },
];

// One-time data repairs run after seeding, so a fresh install gets them too. Each runs once and is recorded.
const DATA_MIGRATIONS = [
  { version: 3, name: 'repair_legacy_attendance_checkout', up: repairAttendanceTimes },
  { version: 4, name: 'backfill_legacy_time_logs', up: backfillTimeLogs },
  { version: 6, name: 'migrate_legacy_chat', up: () => features.migrateLegacyChat(db, get, all, new Date().toISOString()) },
];


function ensureColumn(table, column, ddl) {
  const names = db.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name);
  if (!names.includes(column)) {
    db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
  }
}

// ----------------------------------------------------------------
// Helpers

function run(sql, params = []) {
  const result = db.run(sql, params);
  return { changes: result.changes, lastInsertRowid: Number(result.lastInsertRowid) };
}

function get(sql, params = []) {
  return db.prepare(sql).get(params);
}

function all(sql, params = []) {
  return db.prepare(sql).all(params);
}

// Runs fn inside one SQLite transaction; any throw rolls back every write it made.
function transaction(fn) {
  return raw.transaction(fn)();
}
// ----------------------------------------------------------------




// Production never ships demo accounts. On an empty database, the first admin comes from the environment.
function bootstrapProductionAdmin() {
  if ((get('SELECT COUNT(*) AS c FROM users')?.c || 0) > 0) return;
  const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || '';
  if (!email || password.length < 12) {
    console.warn('No users exist. Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD (12+ characters) and restart to create the first admin.');
    return;
  }
  run(`
    INSERT INTO users (employee_id, name, email, password_hash, role, designation, leave_balance, status, is_active, must_change_password, joining_date)
    VALUES ('ADMIN001', 'System Administrator', ?, ?, 'admin', 'Administrator', 0, 'active', 1, 1, ?)
  `, [email, bcrypt.hashSync(password, 12), localDateString()]);
  console.log('Bootstrap admin created: ADMIN001. The password must be changed at first sign-in.');
}

function seed() {
  // One-time demo seed: never re-insert rows or re-hash passwords on later boots.
  if ((get('SELECT COUNT(*) AS c FROM users')?.c || 0) > 0) return;

  const deptInsert = db.prepare('INSERT OR IGNORE INTO departments (name) VALUES (?), (?), (?), (?)');
  deptInsert.run(['Engineering', 'HR', 'Sales', 'Finance']);

  const eng = get('SELECT id FROM departments WHERE name = ?', ['Engineering']).id;
  const hr = get('SELECT id FROM departments WHERE name = ?', ['HR']).id;
  const sales = get('SELECT id FROM departments WHERE name = ?', ['Sales']).id;
  const fin = get('SELECT id FROM departments WHERE name = ?', ['Finance']).id;

  const hash = (pw) => bcrypt.hashSync(pw, 10);

  // Manager: Rahul (manager001)
  const mgrInsert = db.prepare(`
    INSERT OR IGNORE INTO users (employee_id, name, email, password_hash, role, department_id, designation, phone, dob, gender, address, permanent_address, emergency_contact, joining_date, work_location, qualifications, skills, photo_url, manager_id, leave_balance, status, is_active)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  mgrInsert.run([
    'EMPMGR001', 'Rahul Manager', 'rahul.manager@company.com', hash('Mgr@001'), 'manager', eng,
    'Engineering Manager', '9876543200', '1985-01-15', 'Male', '123 MG Road, Bangalore', '123 MG Road, Bangalore',
    '9876543201', '2015-03-01', 'Bangalore', 'B.Tech Computer Science', 'Java, React, Node.js',
    null, null, 15, 'active', 1
  ]);

  const mgr = get('SELECT id FROM users WHERE employee_id = ?', ['EMPMGR001']).id;

  // Second manager (for 403 cross-team tests)
  const mgr2Insert = db.prepare(`
    INSERT OR IGNORE INTO users (employee_id, name, email, password_hash, role, department_id, designation, phone, manager_id, leave_balance, status, is_active)
    VALUES (?,?,?,?,?,?,?,?,NULL,?,?,?)
  `);
  mgr2Insert.run(['EMPMGR002', 'Sarah Manager', 'sarah.manager@company.com', hash('Mgr@002'), 'manager', hr, 'HR Manager', '9876543202', 12, 'active', 1]);
  const mgr2 = get('SELECT id FROM users WHERE employee_id = ?', ['EMPMGR002']).id;

  // Direct reports of Rahul
  const reports = [
    { eid: 'EMP0001', name: 'Ravi Kumar', email: 'ravi.kumar@company.com', pw: 'Emp@001', role: 'employee', dept: eng, desig: 'Senior Developer', phone: '9876543210', dob: '1990-05-15', gender: 'Male', addr: '123 MG Road, Bangalore', perm: '123 MG Road, Bangalore', emerg: '9876543211', join: '2018-03-01', loc: 'Bangalore', qual: 'B.Tech Computer Science', skills: 'Java, Spring Boot', bal: 12 },
    { eid: 'EMP0002', name: 'Anita Patel', email: 'anita.patel@company.com', pw: 'Emp@002', role: 'employee', dept: hr, desig: 'HR Executive', phone: '9876543212', dob: '1992-08-20', gender: 'Female', addr: '456 Brigade Road, Bangalore', perm: '456 Brigade Road, Bangalore', emerg: '9876543213', join: '2019-06-15', loc: 'Bangalore', qual: 'MBA HR', skills: 'Recruitment, Payroll', bal: 10 },
    { eid: 'EMP0003', name: 'Rohan Mehta', email: 'rohan.mehta@company.com', pw: 'Emp@003', role: 'employee', dept: sales, desig: 'Sales Manager', phone: '9876543213', dob: '1988-11-10', gender: 'Male', addr: '789 Cantonment Rd, Bangalore', perm: '789 Cantonment Rd, Bangalore', emerg: '9876543214', join: '2017-01-20', loc: 'Bangalore', qual: 'B.Com', skills: 'Sales, Negotiation', bal: 8 },
    { eid: 'EMP0004', name: 'Priya Sharma', email: 'priya.sharma@company.com', pw: 'Emp@004', role: 'employee', dept: fin, desig: 'Accountant', phone: '9876543214', dob: '1991-03-25', gender: 'Female', addr: '321 Jayanagar, Bangalore', perm: '321 Jayanagar, Bangalore', emerg: '9876543215', join: '2019-09-10', loc: 'Bangalore', qual: 'M.Com', skills: 'Accounting, Tally', bal: 9 },
  ];
  const empInsert = db.prepare(`
    INSERT OR IGNORE INTO users (employee_id, name, email, password_hash, role, department_id, designation, phone, dob, gender, address, permanent_address, emergency_contact, joining_date, work_location, qualifications, skills, manager_id, leave_balance, status, is_active)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  for (const r of reports) {
    empInsert.run([r.eid, r.name, r.email, hash(r.pw), r.role, r.dept, r.desig, r.phone, r.dob, r.gender, r.addr, r.perm, r.emerg, r.join, r.loc, r.qual, r.skills, mgr, r.bal, 'active', 1]);
  }

  // Employee reporting to Sarah (for cross-team 403 test)
  empInsert.run(['EMP0005', 'Kiran Das', 'kiran.das@company.com', hash('Emp@005'), 'employee', eng, 'Junior Developer', '9876543215', '1995-07-12', 'Male', '555 Koramangala, Bangalore', '555 Koramangala, Bangalore', '9876543216', '2022-02-01', 'Bangalore', 'B.Tech IT', 'React, Node.js', mgr2, 11, 'active', 1]);

  // Admin (for role redirect test)
  db.prepare(`INSERT OR IGNORE INTO users (employee_id, name, email, password_hash, role, department_id, designation, manager_id, leave_balance, status, is_active) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(['ADMIN001', 'John Admin', 'john.admin@company.com', hash('Admin@123'), 'admin', eng, 'System Admin', null, 20, 'active', 1]);

  // HR (for role redirect test)
  db.prepare(`INSERT OR IGNORE INTO users (employee_id, name, email, password_hash, role, department_id, designation, manager_id, leave_balance, status, is_active) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(['HR0001', 'Priya HR', 'priya.hr@company.com', hash('Hr@001'), 'hr', hr, 'HR Lead', null, 18, 'active', 1]);

  // Leave requests for Rahul's team
  const today = new Date();
  const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const leaveInsert = db.prepare(`
    INSERT OR IGNORE INTO leave_requests (employee_id, manager_id, leave_type, from_date, to_date, days, reason, status, created_at)
    VALUES (?,?,?,?,?,?,?,?,?)
  `);
  const ravi = get('SELECT id FROM users WHERE employee_id = ?', ['EMP0001']).id;
  const anita = get('SELECT id FROM users WHERE employee_id = ?', ['EMP0002']).id;
  const rohan = get('SELECT id FROM users WHERE employee_id = ?', ['EMP0003']).id;

  leaveInsert.run([ravi, mgr, 'Sick Leave', fmt(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2)), fmt(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3)), 2, 'Fever and cold', 'pending', new Date().toISOString()]);
  leaveInsert.run([anita, mgr, 'Casual Leave', fmt(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 5)), fmt(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 5)), 1, 'Personal work', 'pending', new Date().toISOString()]);
  leaveInsert.run([rohan, mgr, 'Annual Leave', fmt(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 10)), fmt(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 5)), 6, 'Family vacation', 'approved', new Date().toISOString()]);

  // Attendance for today for Rahul's team
  const attInsert = db.prepare(`
    INSERT OR IGNORE INTO attendance (employee_id, date, check_in, check_out, status, hours, updated_at)
    VALUES (?,?,?,?,?,?,?)
  `);
  const todayStr = fmt(today);
  attInsert.run([ravi, todayStr, '09:00', '18:30', 'present', 9.5, new Date().toISOString()]);
  attInsert.run([anita, todayStr, '09:15', '18:00', 'late', 8.75, new Date().toISOString()]);
  attInsert.run([rohan, todayStr, null, null, 'absent', 0, new Date().toISOString()]);
  const priya = get('SELECT id FROM users WHERE employee_id = ?', ['EMP0004']).id;
  attInsert.run([priya, todayStr, null, null, 'on_leave', 0, new Date().toISOString()]);

}

// ----------------------------------------------------------------
// Multi-country organisation seed (idempotent, also upgrades old DBs)
// ----------------------------------------------------------------
function seedOrganisation() {
  db.run("INSERT OR IGNORE INTO branches (name, country, timezone) VALUES ('India', 'India', 'Asia/Kolkata')");
  db.run("INSERT OR IGNORE INTO branches (name, country, timezone) VALUES ('UAE', 'United Arab Emirates', 'Asia/Dubai')");
  const india = get("SELECT id FROM branches WHERE name = 'India'");
  const uae = get("SELECT id FROM branches WHERE name = 'UAE'");
  if (!india || !uae) return;

  db.run('UPDATE users SET branch_id = ? WHERE branch_id IS NULL', [india.id]);
  db.run("UPDATE users SET branch_id = ? WHERE employee_id IN ('EMPMGR002', 'EMP0005') AND branch_id IS NULL", [uae.id]);

  if (!get("SELECT id FROM users WHERE employee_id = 'HR0002'")) {
    db.run(`
      INSERT INTO users (employee_id, name, email, password_hash, role, department_id, designation, branch_id, leave_balance, status, is_active)
      VALUES ('HR0002', 'Aisha HR', 'aisha.hr@company.com', ?, 'hr',
        (SELECT id FROM departments WHERE name = 'HR'), 'HR Manager', ?, 18, 'active', 1)
    `, [bcrypt.hashSync('Hr@002', 10), uae.id]);
  }

  if ((get('SELECT COUNT(*) AS c FROM employee_batches')?.c || 0) === 0) {
    const mgrIndia = get("SELECT id FROM users WHERE employee_id = 'EMPMGR001'")?.id || null;
    const mgrUae = get("SELECT id FROM users WHERE employee_id = 'EMPMGR002'")?.id || null;
    const batches = [
      ['India Engineering – 2025 batch', india.id, mgrIndia, '2025-01-06', 'Graduate engineers reporting to Rahul Manager'],
      ['UAE Sales – 2025 batch', uae.id, mgrUae, '2025-02-03', 'UAE hires reporting to Sarah Manager'],
      ['Corporate HR & Finance', india.id, null, '2024-11-04', 'HR and finance staff across India'],
    ];
    batches.forEach(([name, branchId, managerId, startDate, description]) => {
      run('INSERT INTO employee_batches (name, branch_id, manager_id, start_date, description) VALUES (?,?,?,?,?)', [name, branchId, managerId, startDate, description]);
    });
  }

  const batchesByName = Object.fromEntries(all('SELECT id, name FROM employee_batches').map((row) => [row.name, row.id]));
  const assign = (employeeIds, batchName) => {
    const batchId = batchesByName[batchName];
    if (!batchId) return;
    employeeIds.forEach((employeeId) => {
      db.run('UPDATE users SET batch_id = ? WHERE employee_id = ? AND batch_id IS NULL', [batchId, employeeId]);
    });
  };
  assign(['EMP0001', 'EMP0003', 'EMPMGR001'], 'India Engineering – 2025 batch');
  assign(['EMP0005', 'EMPMGR002'], 'UAE Sales – 2025 batch');
  assign(['EMP0002', 'EMP0004', 'HR0001', 'HR0002', 'ADMIN001'], 'Corporate HR & Finance');
  seedGroups();
  seedHolidays();
  seedSalaryStructures();
  seedLeaveSetup();
}

// Repair legacy demo rows where check_out was stored as 06:xx instead of 18:xx.
function repairAttendanceTimes() {
  all("SELECT id, check_in, check_out, hours FROM attendance WHERE check_in IS NOT NULL AND check_out IS NOT NULL").forEach((row) => {
    const inMinutes = timeToMinutes(row.check_in);
    const outMinutes = timeToMinutes(row.check_out);
    if (inMinutes === null || outMinutes === null || Number(row.hours) <= 0 || outMinutes > inMinutes) return;
    const endMinutes = inMinutes + Math.round(Number(row.hours) * 60);
    const checkOut = `${String(Math.floor(endMinutes / 60) % 24).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
    db.run('UPDATE attendance SET check_out = ? WHERE id = ?', [checkOut, row.id]);
  });
}

// One-time migration: represent legacy attendance punches as time-log sessions
// so the attendance engine can be recomputed without erasing seeded records.
function backfillTimeLogs() {
  const rows = all("SELECT * FROM attendance WHERE check_in IS NOT NULL AND check_out IS NOT NULL");
  rows.forEach((row) => {
    if (get('SELECT id FROM time_logs WHERE user_id = ? AND date = ?', [row.employee_id, row.date])) return;
    const clockIn = new Date(`${row.date}T${row.check_in}`);
    if (Number.isNaN(clockIn.getTime())) return;
    const duration = Number(row.hours) > 0
      ? Math.max(1, Math.round(Number(row.hours) * 60))
      : Math.max(1, Math.round((new Date(`${row.date}T${row.check_out}`).getTime() - clockIn.getTime()) / 60000));
    if (!Number.isFinite(duration) || duration <= 0) return;
    const clockOut = new Date(clockIn.getTime() + duration * 60000);
    run(`
      INSERT INTO time_logs (user_id, date, clock_in, clock_out, duration_minutes, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'completed', ?, ?)
    `, [row.employee_id, row.date, clockIn.toISOString(), clockOut.toISOString(), duration, row.date, row.date]);
  });
}

function defaultSalaryForRole(role) {
  if (role === 'admin') return { basic: 60000, hra: 24000, allowances: 5000, pf: 0, tax: 5000 };
  if (role === 'manager') return { basic: 55000, hra: 22000, allowances: 4000, pf: 6000, tax: 4000 };
  if (role === 'hr') return { basic: 45000, hra: 18000, allowances: 3000, pf: 5000, tax: 3000 };
  return { basic: 30000, hra: 12000, allowances: 2500, pf: 1800, tax: 2000 };
}

function seedSalaryStructures() {
  all('SELECT id, role FROM users').forEach((user) => {
    if (get('SELECT user_id FROM salary_structures WHERE user_id = ?', [user.id])) return;
    const salary = defaultSalaryForRole(user.role);
    run(`
      INSERT INTO salary_structures (user_id, basic, hra, allowances, pf, tax, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [user.id, salary.basic, salary.hra, salary.allowances, salary.pf, salary.tax, new Date().toISOString()]);
  });
}

function seedLeaveSetup() {
  const types = [
    ['Casual Leave', 12, 1],
    ['Sick Leave', 10, 1],
    ['Earned Leave', 15, 1],
    ['Maternity/Paternity Leave', 60, 1],
    ['Unpaid Leave', 0, 0],
  ];
  types.forEach(([name, days, isPaid]) => {
    db.run('INSERT OR IGNORE INTO leave_types (name, days_per_year, is_paid) VALUES (?, ?, ?)', [name, days, isPaid]);
  });

  const year = new Date().getFullYear();
  all('SELECT id FROM users').forEach((user) => {
    all('SELECT id, days_per_year FROM leave_types').forEach((type) => {
      db.run('INSERT OR IGNORE INTO leave_balances (user_id, leave_type_id, year, entitled, used) VALUES (?, ?, ?, ?, 0)', [
        user.id, type.id, year, type.days_per_year,
      ]);
    });
  });

  db.run("UPDATE leave_requests SET leave_type_id = 1 WHERE leave_type_id IS NULL AND leave_type LIKE 'Casual%'");
  db.run("UPDATE leave_requests SET leave_type_id = 2 WHERE leave_type_id IS NULL AND leave_type LIKE 'Sick%'");
  db.run("UPDATE leave_requests SET leave_type_id = 3 WHERE leave_type_id IS NULL AND leave_type LIKE 'Earned%'");
  db.run("UPDATE leave_requests SET leave_type_id = 4 WHERE leave_type_id IS NULL AND leave_type LIKE 'Maternity%'");
  db.run("UPDATE leave_requests SET leave_type_id = 5 WHERE leave_type_id IS NULL AND leave_type LIKE 'Unpaid%'");
}

function countWorkingLeaveDays(fromDate, toDate) {
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0;
  let days = 0;
  for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
    const dateString = localDateString(cursor);
    if (isHoliday(dateString) || isWeeklyOff(cursor)) continue;
    days += 1;
  }
  return days;
}

function leaveYearFor(dateString) {
  return Number(String(dateString).slice(0, 4)) || new Date().getFullYear();
}

function useLeaveBalance(employeeId, leaveTypeId, dateString, days) {
  if (!leaveTypeId) return;
  const year = leaveYearFor(dateString);
  let balance = get('SELECT * FROM leave_balances WHERE user_id = ? AND leave_type_id = ? AND year = ?', [employeeId, leaveTypeId, year]);
  if (!balance) {
    const type = get('SELECT days_per_year FROM leave_types WHERE id = ?', [leaveTypeId]);
    run('INSERT INTO leave_balances (user_id, leave_type_id, year, entitled, used) VALUES (?, ?, ?, ?, 0)', [
      employeeId, leaveTypeId, year, type?.days_per_year || 0,
    ]);
    balance = get('SELECT * FROM leave_balances WHERE user_id = ? AND leave_type_id = ? AND year = ?', [employeeId, leaveTypeId, year]);
  }
  run('UPDATE leave_balances SET used = used + ? WHERE id = ?', [Number(days) || 0, balance.id]);
}

function seedHolidays() {
  const defaults = [
    ['New Year', '2026-01-01', 'national', 'New Year holiday'],
    ['Republic Day', '2026-01-26', 'national', 'Republic Day'],
    ['Independence Day', '2026-08-15', 'national', 'Independence Day'],
    ['Diwali', '2026-11-08', 'company', 'Festival of lights'],
    ['Christmas', '2026-12-25', 'company', 'Christmas Day'],
  ];
  defaults.forEach(([name, date, type, description]) => {
    db.run('INSERT OR IGNORE INTO holidays (name, date, type, description) VALUES (?, ?, ?, ?)', [name, date, type, description]);
  });
}

function seedGroups() {
  if ((get('SELECT COUNT(*) AS c FROM groups')?.c || 0) > 0) return;
  const adminId = get("SELECT id FROM users WHERE employee_id = 'ADMIN001'")?.id || null;
  const engineering = get("SELECT id FROM departments WHERE name = 'Engineering'")?.id || null;
  const hrDept = get("SELECT id FROM departments WHERE name = 'HR'")?.id || null;
  const now = new Date().toISOString();
  const development = run('INSERT INTO groups (name, description, department_id, created_by, created_at) VALUES (?, ?, ?, ?, ?)', [
    'Development Team', 'Core software engineering and web application group', engineering, adminId, now,
  ]);
  const operations = run('INSERT INTO groups (name, description, department_id, created_by, created_at) VALUES (?, ?, ?, ?, ?)', [
    'Operations & HR', 'Human resources, talent acquisition and admin operations', hrDept, adminId, now,
  ]);
  const addMember = (employeeId, groupId) => {
    const user = get('SELECT id FROM users WHERE employee_id = ?', [employeeId]);
    if (user) run('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)', [groupId, user.id]);
  };
  ['EMP0001', 'EMP0003'].forEach((employeeId) => addMember(employeeId, development.lastInsertRowid));
  ['HR0001', 'EMP0002', 'EMP0004'].forEach((employeeId) => addMember(employeeId, operations.lastInsertRowid));
}

// ----------------------------------------------------------------
// Middleware
// ----------------------------------------------------------------
const SESSION_MINUTES = Math.max(5, parseInt(process.env.SESSION_MINUTES || '30', 10) || 30);

// Sessions persist in SQLite so a backend restart does not sign everyone out.
class SqlSessionStore extends session.Store {
  get(sid, callback) {
    try {
      const row = get('SELECT sess, expires FROM session_store WHERE sid = ?', [sid]);
      if (!row) return callback(null, null);
      if (Number(row.expires) < Date.now()) {
        run('DELETE FROM session_store WHERE sid = ?', [sid]);
        return callback(null, null);
      }
      return callback(null, JSON.parse(row.sess));
    } catch (err) {
      return callback(err);
    }
  }

  set(sid, sess, callback) {
    try {
      const expires = sess.cookie?.expires
        ? new Date(sess.cookie.expires).getTime()
        : Date.now() + SESSION_MINUTES * 60 * 1000;
      run('INSERT OR REPLACE INTO session_store (sid, sess, expires) VALUES (?, ?, ?)', [sid, JSON.stringify(sess), expires]);
      return callback?.(null);
    } catch (err) {
      return callback?.(err);
    }
  }

  destroy(sid, callback) {
    try {
      run('DELETE FROM session_store WHERE sid = ?', [sid]);
      return callback?.(null);
    } catch (err) {
      return callback?.(err);
    }
  }

  touch(sid, sess, callback) {
    try {
      const expires = sess.cookie?.expires
        ? new Date(sess.cookie.expires).getTime()
        : Date.now() + SESSION_MINUTES * 60 * 1000;
      run('UPDATE session_store SET expires = ? WHERE sid = ?', [expires, sid]);
      return callback?.(null);
    } catch (err) {
      return callback?.(err);
    }
  }
}

const ALLOWED_ORIGINS = (process.env.FRONTEND_URL || 'http://localhost:5173,http://localhost:8000,http://127.0.0.1:5173,http://127.0.0.1:8000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin: ALLOWED_ORIGINS,
  credentials: true,
}));
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());
app.use(session({
  name: 'connect.sid',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  store: new SqlSessionStore(),
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_MINUTES * 60 * 1000,
  },
}));

// ----------------------------------------------------------------
// Auth middleware
// ----------------------------------------------------------------
const PASSWORD_CHANGE_EXEMPT = new Set([
  '/backend/api/auth/login',
  '/backend/api/auth/login.php',
  '/backend/api/auth/logout',
  '/backend/api/auth/logout.php',
  '/backend/api/auth/check_session',
  '/backend/api/auth/check_session.php',
  '/backend/api/auth/change_password',
  '/backend/api/auth/forgot_password',
  '/backend/api/auth/reset_password',
  '/backend/api/auth/validate_reset_token',
]);

// A user holding a temporary password can only authenticate and change it.
app.use((req, res, next) => {
  if (!req.session || !req.session.userId) return next();
  if (req.method === 'OPTIONS' || PASSWORD_CHANGE_EXEMPT.has(req.path)) return next();
  if (!req.path.startsWith('/backend/api')) return next();
  const row = get('SELECT must_change_password FROM users WHERE id = ?', [req.session.userId]);
  if (row && row.must_change_password) {
    return res.status(428).json({
      success: false,
      code: 'PASSWORD_CHANGE_REQUIRED',
      message: 'Change your temporary password before continuing.',
    });
  }
  next();
});

function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ success: false, message: 'Unauthorized: no session' });
  }
  next();
}

function requireRole(...roles) {
  const allowed = roles.flat();
  return (req, res, next) => {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized: no session' });
    }
    if (allowed.length === 0 || req.session.role === 'admin' || allowed.includes(req.session.role)) {
      return next();
    }
    return res.status(403).json({ success: false, message: 'Forbidden: insufficient permissions' });
  };
}

function sanitizeUser(user) {
  if (!user) return null;
  // eslint-disable-next-line no-unused-vars -- destructured only to strip sensitive fields
  const { password_hash, failed_attempts, locked_until, ...safe } = user;
  return safe;
}

function notify(userId, type, title, message, link = null) {
  if (!userId) return;
  const createdAt = new Date().toISOString();
  const result = run(
    'INSERT INTO notifications (user_id, type, title, message, link, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [userId, type, title, message || '', link, createdAt]
  );
  realtime.publish(userId, 'notification', { id: result.lastInsertRowid, type, title, message: message || '', link, created_at: createdAt });
}

function audit(actorId, action, entity, entityId, details) {
  features.audit(actorId, action, entity, entityId, details);
}

// Seeds a new employee's salary structure and current-year leave balances.
function seedEmployeeDefaults(userId) {
  const user = get('SELECT id, role FROM users WHERE id = ?', [userId]);
  if (!user) return;
  const salary = defaultSalaryForRole(user.role);
  run(`INSERT OR REPLACE INTO salary_structures (user_id, basic, hra, allowances, pf, tax, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [user.id, salary.basic, salary.hra, salary.allowances, salary.pf, salary.tax, new Date().toISOString()]);
  const year = new Date().getFullYear();
  all('SELECT id, days_per_year FROM leave_types').forEach((type) => {
    run('INSERT OR IGNORE INTO leave_balances (user_id, leave_type_id, year, entitled, used) VALUES (?, ?, ?, ?, 0)', [user.id, type.id, year, type.days_per_year]);
  });
}

// Admin sees everything; HR is limited to their branch; manager to direct reports; employee to self.
function scopeClause(session, alias = 'u') {
  if (session.role === 'admin') return { sql: '1 = 1', params: [] };
  if (session.role === 'hr') {
    const branchId = get('SELECT branch_id FROM users WHERE id = ?', [session.userId])?.branch_id;
    return branchId ? { sql: `${alias}.branch_id = ?`, params: [branchId] } : { sql: '1 = 1', params: [] };
  }
  if (session.role === 'manager') return { sql: `${alias}.manager_id = ?`, params: [session.userId] };
  return { sql: `${alias}.id = ?`, params: [session.userId] };
}

function nextEmployeeCode(role) {
  const prefix = role === 'manager' ? 'EMPMGR' : role === 'hr' ? 'HR' : role === 'admin' ? 'ADMIN' : 'EMP';
  const width = prefix === 'ADMIN' ? 3 : prefix === 'EMPMGR' ? 3 : 4;
  const rows = all('SELECT employee_id FROM users WHERE employee_id LIKE ?', [`${prefix}%`]);
  const max = rows.reduce((highest, row) => {
    const numeric = parseInt(String(row.employee_id).slice(prefix.length), 10);
    return Number.isFinite(numeric) ? Math.max(highest, numeric) : highest;
  }, 0);
  return `${prefix}${String(max + 1).padStart(width, '0')}`;
}

// ----------------------------------------------------------------
// Attendance engine helpers
// ----------------------------------------------------------------
function settingValue(key, fallback) {
  return get('SELECT value FROM settings WHERE key = ?', [key])?.value ?? fallback;
}

function localDateString(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function localTimeString(date = new Date()) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
}

function timeToMinutes(value) {
  if (!value) return null;
  const text = String(value);
  const iso = text.includes('T') ? new Date(text) : null;
  if (iso && !Number.isNaN(iso.getTime())) return iso.getHours() * 60 + iso.getMinutes();
  const match = text.match(/^(\d{1,2}):(\d{2})/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function isWeeklyOff(date) {
  const days = settingValue('weekly_offs', 'Saturday,Sunday')
    .split(',')
    .map((day) => day.trim().toLowerCase())
    .filter(Boolean);
  const name = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][date.getDay()].toLowerCase();
  return days.includes(name);
}

function isHoliday(dateString) {
  return Boolean(get('SELECT id FROM holidays WHERE date = ?', [dateString]));
}

function upsertAttendance(employeeId, dateString, values) {
  run(`
    INSERT INTO attendance (employee_id, date, check_in, check_out, status, hours, late_minutes, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(employee_id, date) DO UPDATE SET
      check_in = excluded.check_in,
      check_out = excluded.check_out,
      status = excluded.status,
      hours = excluded.hours,
      late_minutes = excluded.late_minutes,
      notes = COALESCE(excluded.notes, attendance.notes),
      updated_at = excluded.updated_at
  `, [
    employeeId,
    dateString,
    values.checkIn ?? null,
    values.checkOut ?? null,
    values.status,
    values.hours ?? 0,
    values.lateMinutes ?? 0,
    values.notes ?? null,
    new Date().toISOString(),
  ]);
}

// Derive one attendance row for a user/day from time logs, leave, holidays and settings.
function recomputeAttendance(employeeId, dateString) {
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return { status: null };

  const logs = all(
    'SELECT * FROM time_logs WHERE user_id = ? AND date = ? AND clock_out IS NOT NULL ORDER BY clock_in',
    [employeeId, dateString]
  );
  const approvedLeave = get(
    "SELECT id FROM leave_requests WHERE employee_id = ? AND status = 'approved' AND ? BETWEEN from_date AND to_date",
    [employeeId, dateString]
  );
  const holiday = isHoliday(dateString);
  const weeklyOff = isWeeklyOff(date);

  if (logs.length === 0) {
    if (approvedLeave) {
      upsertAttendance(employeeId, dateString, { status: 'on_leave', hours: 0, notes: 'Approved leave' });
      return { status: 'on_leave' };
    }
    if (holiday || weeklyOff) return { status: null };
    const today = localDateString();
    if (dateString >= today) return { status: null };
    upsertAttendance(employeeId, dateString, { status: 'absent', hours: 0 });
    return { status: 'absent' };
  }

  const firstIn = logs[0].clock_in;
  const lastOut = logs[logs.length - 1].clock_out;
  const totalMinutes = logs.reduce((sum, log) => sum + Number(log.duration_minutes || 0), 0);
  const hours = Math.round((totalMinutes / 60) * 100) / 100;

  const startMinutes = timeToMinutes(settingValue('working_hours_start', '09:00')) ?? 540;
  const grace = Number(settingValue('grace_minutes', '15')) || 0;
  const firstInMinutes = timeToMinutes(firstIn) ?? startMinutes;
  const lateMinutes = Math.max(0, firstInMinutes - (startMinutes + grace));

  let status = 'present';
  if (totalMinutes < 240) status = 'half_day';
  else if (lateMinutes > 0) status = 'late';

  upsertAttendance(employeeId, dateString, {
    checkIn: firstIn ? localTimeString(new Date(firstIn)) : null,
    checkOut: lastOut ? localTimeString(new Date(lastOut)) : null,
    status,
    hours,
    lateMinutes,
    notes: null,
  });
  return { status, hours, lateMinutes };
}

function markLeaveAttendance(employeeId, fromDate, toDate) {
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  let marked = 0;
  for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
    const dateString = localDateString(cursor);
    const logged = get('SELECT id FROM time_logs WHERE user_id = ? AND date = ?', [employeeId, dateString]);
    if (!logged && !isHoliday(dateString) && !isWeeklyOff(cursor)) {
      upsertAttendance(employeeId, dateString, { status: 'on_leave', hours: 0, notes: 'Approved leave' });
      marked += 1;
    }
  }
  return marked;
}

function getUserById(id) {
  return get('SELECT id, employee_id, name, email, role, department_id, designation, phone, dob, gender, address, permanent_address, emergency_contact, joining_date, work_location, qualifications, skills, photo_url, manager_id, leave_balance, status, is_active FROM users WHERE id = ?', [id]);
}

// ----------------------------------------------------------------
// Auth routes
// ----------------------------------------------------------------
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: IS_PRODUCTION ? 30 : 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many sign-in attempts. Try again in 15 minutes.' },
});
const resetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many password reset requests. Try again later.' },
});
app.use(['/backend/api/auth/login', '/backend/api/auth/login.php'], authLimiter);
app.use(['/backend/api/auth/forgot_password', '/backend/api/auth/reset_password'], resetLimiter);

app.post(['/backend/api/auth/login', '/backend/api/auth/login.php'], validate(S.login), (req, res) => {
  const identifier = String(req.body.employee_id || req.body.identifier || req.body.email || '').trim();
  const password = String(req.body.password || '');

  if (!identifier || !password) {
    return res.status(400).json({ success: false, message: 'Employee ID or email and password are required' });
  }

  const user = get(`
    SELECT u.*, d.name AS department, d.name AS department_name,
           b.name AS branch, eb.name AS batch
    FROM users u
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN branches b ON u.branch_id = b.id
    LEFT JOIN employee_batches eb ON u.batch_id = eb.id
    WHERE u.employee_id = ? COLLATE NOCASE OR u.email = ? COLLATE NOCASE
  `, [identifier, identifier]);

  if (!user) {
    return res.status(401).json({ success: false, message: 'Invalid employee ID or password' });
  }

  if (user.status && String(user.status).toLowerCase() !== 'active') {
    return res.status(403).json({ success: false, message: 'This account is inactive. Contact HR.' });
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    const minutes = Math.max(1, Math.ceil((new Date(user.locked_until) - new Date()) / 60000));
    return res.status(423).json({ success: false, message: `Account locked. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.` });
  }

  if (!user.password_hash || !bcrypt.compareSync(password, user.password_hash)) {
    const maxAttempts = parseInt(get("SELECT value FROM settings WHERE key = 'max_login_attempts'")?.value || '5', 10);
    const lockoutMinutes = parseInt(get("SELECT value FROM settings WHERE key = 'lockout_duration'")?.value || '15', 10);
    const attempts = (user.failed_attempts || 0) + 1;
    let lockedUntil = null;
    if (attempts >= maxAttempts) {
      lockedUntil = new Date(Date.now() + lockoutMinutes * 60 * 1000).toISOString();
    }
    run('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?', [attempts, lockedUntil, user.id]);
    const remaining = Math.max(0, maxAttempts - attempts);
    return res.status(401).json({
      success: false,
      message: lockedUntil
        ? `Too many failed attempts. Account locked for ${lockoutMinutes} minutes.`
        : `Invalid employee ID or password. ${remaining} attempt${remaining === 1 ? '' : 's'} left.`,
    });
  }

  run('UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = ? WHERE id = ?', [new Date().toISOString(), user.id]);
  const safeUser = sanitizeUser(user);

  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ success: false, message: 'Could not start session' });
    req.session.userId = user.id;
    req.session.role = user.role;
    req.session.employeeId = user.employee_id;
    req.session.managerId = user.manager_id;
    res.json({ success: true, message: 'Login successful', user: safeUser });
  });
});

app.post(['/backend/api/auth/logout', '/backend/api/auth/logout.php'], (req, res) => {
  if (!req.session) {
    res.clearCookie('connect.sid');
    return res.json({ success: true, message: 'Logged out' });
  }
  req.session.destroy((err) => {
    res.clearCookie('connect.sid');
    if (err) return res.status(500).json({ success: false, message: 'Logout failed' });
    res.json({ success: true, message: 'Logged out' });
  });
});

app.get(['/backend/api/auth/check_session', '/backend/api/auth/check_session.php'], (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ success: false, message: 'No active session' });
  }
  const user = get(`
    SELECT u.*, d.name AS department, d.name AS department_name,
           b.name AS branch, eb.name AS batch
    FROM users u
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN branches b ON u.branch_id = b.id
    LEFT JOIN employee_batches eb ON u.batch_id = eb.id
    WHERE u.id = ?
  `, [req.session.userId]);
  if (!user || String(user.status || '').toLowerCase() !== 'active') {
    return res.status(401).json({ success: false, message: 'Session invalid' });
  }
  res.json({ success: true, user: sanitizeUser(user) });
});

// ----------------------------------------------------------------
// Password management
// ----------------------------------------------------------------
app.post('/backend/api/auth/change_password', requireAuth, validate(S.changePassword), (req, res) => {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password) {
    return res.status(400).json({ success: false, message: 'Current and new password are required' });
  }
  if (String(new_password).length < 8) {
    return res.status(400).json({ success: false, message: 'New password must be at least 8 characters' });
  }
  const user = get('SELECT password_hash FROM users WHERE id = ?', [req.session.userId]);
  if (!user || !bcrypt.compareSync(current_password, user.password_hash)) {
    return res.status(401).json({ success: false, message: 'Current password is incorrect' });
  }
  run('UPDATE users SET password_hash = ?, must_change_password = 0, password_changed_at = ? WHERE id = ?', [
    bcrypt.hashSync(String(new_password), 10),
    new Date().toISOString(),
    req.session.userId,
  ]);
  res.json({ success: true, message: 'Password changed successfully' });
});

app.post('/backend/api/auth/forgot_password', validate(S.forgotPassword), (req, res) => {
  const identifier = String(req.body.identifier || req.body.employee_id || req.body.email || '').trim();
  const generic = {
    success: true,
    message: 'If this account exists, a password reset link has been generated. Ask your administrator if you do not receive it.',
  };
  if (!identifier) return res.json(generic);

  const user = get(
    'SELECT id, employee_id, name FROM users WHERE employee_id = ? COLLATE NOCASE OR email = ? COLLATE NOCASE',
    [identifier, identifier]
  );
  if (!user) return res.json(generic);

  const token = crypto.randomBytes(24).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const now = new Date();
  run('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL', [now.toISOString(), user.id]);
  run('INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)', [
    user.id,
    tokenHash,
    new Date(now.getTime() + 30 * 60 * 1000).toISOString(),
    now.toISOString(),
  ]);
  notify(user.id, 'security', 'Password reset requested', 'A password reset was requested for your account. It expires in 30 minutes.', null);
  const mailEmail = get('SELECT email FROM users WHERE id = ?', [user.id])?.email;
  if (mailEmail) {
    sendMail({ to: mailEmail, subject: 'Desk.in password reset', text: `Use this link within 30 minutes to reset your password:\n${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password?token=${token}` })
      .catch((err) => console.error('[mail] reset email failed', err.message));
  }

  const resetLink = `/reset-password?token=${token}`;
  console.log(`[password-reset] ${user.employee_id} -> ${resetLink}`);

  if (process.env.NODE_ENV === 'production') return res.json(generic);
  return res.json({ ...generic, reset_token: token, reset_link: resetLink });
});

app.post('/backend/api/auth/validate_reset_token', (req, res) => {
  const token = String(req.body.token || '').trim();
  if (!token) return res.status(400).json({ success: false, message: 'Token is required' });
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const row = get('SELECT expires_at, used_at FROM password_resets WHERE token_hash = ?', [tokenHash]);
  const valid = Boolean(row && !row.used_at && new Date(row.expires_at) > new Date());
  return res.json({ success: valid, message: valid ? 'Token is valid' : 'This reset link is invalid or has expired' });
});

app.post('/backend/api/auth/reset_password', validate(S.resetPassword), (req, res) => {
  const token = String(req.body.token || '').trim();
  const newPassword = String(req.body.new_password || '');
  if (!token || !newPassword) {
    return res.status(400).json({ success: false, message: 'Token and new password are required' });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ success: false, message: 'New password must be at least 8 characters' });
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const row = get('SELECT * FROM password_resets WHERE token_hash = ?', [tokenHash]);
  if (!row || row.used_at || new Date(row.expires_at) < new Date()) {
    return res.status(400).json({ success: false, message: 'This reset link is invalid or has expired' });
  }

  const now = new Date().toISOString();
  run('UPDATE users SET password_hash = ?, must_change_password = 0, failed_attempts = 0, locked_until = NULL, password_changed_at = ? WHERE id = ?', [
    bcrypt.hashSync(newPassword, 10),
    now,
    row.user_id,
  ]);
  run('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL', [now, row.user_id]);
  notify(row.user_id, 'security', 'Password changed', 'Your password was reset successfully.', null);

  res.json({ success: true, message: 'Password reset successfully. You can now sign in.' });
});

app.post(['/backend/api/users/reset_password', '/backend/api/users/reset_password.php'], requireRole('admin', 'hr', 'manager'), validate(S.adminResetPassword), (req, res) => {
  const identifier = req.body.user_id || req.body.employee_id || req.body.id;
  if (!identifier) return res.status(400).json({ success: false, message: 'Employee is required' });

  const target = get('SELECT * FROM users WHERE id = ? OR employee_id = ?', [identifier, identifier]);
  if (!target) return res.status(404).json({ success: false, message: 'Employee not found' });

  const actor = req.session;
  let allowed = actor.role === 'admin';
  if (!allowed && actor.role === 'manager') {
    allowed = target.role === 'employee' && target.manager_id === actor.userId;
  }
  if (!allowed && actor.role === 'hr') {
    const branchId = get('SELECT branch_id FROM users WHERE id = ?', [actor.userId])?.branch_id;
    allowed = target.role === 'employee' && branchId && target.branch_id === branchId;
  }
  if (!allowed) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: manager/HR passwords can only be reset by an admin',
    });
  }

  const requested = String(req.body.new_password || '');
  const temporaryPassword = requested.length >= 8
    ? requested
    : `Temp@${Math.floor(100000 + Math.random() * 900000)}`;

  run(`
    UPDATE users
    SET password_hash = ?, must_change_password = 1, failed_attempts = 0, locked_until = NULL, password_changed_at = ?
    WHERE id = ?
  `, [bcrypt.hashSync(temporaryPassword, 10), new Date().toISOString(), target.id]);

  notify(
    target.id,
    'security',
    'Password reset',
    `${actor.role === 'admin' ? 'An administrator' : actor.role === 'hr' ? 'HR' : 'Your manager'} reset your password. Sign in with the temporary password and change it from My Profile.`,
    null
  );

  res.json({
    success: true,
    message: `Password reset for ${target.name}`,
    user_id: target.id,
    employee_id: target.employee_id,
    temporary_password: requested.length >= 8 ? undefined : temporaryPassword,
    must_change_password: true,
  });
});

// ----------------------------------------------------------------
// Notifications
// ----------------------------------------------------------------
app.get(['/backend/api/notifications', '/backend/api/notifications.php'], requireAuth, (req, res) => {
  const rows = all(
    'SELECT id, type, title, message, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30',
    [req.session.userId]
  );
  const unread = get('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL', [req.session.userId])?.c || 0;
  res.json({ success: true, notifications: rows, unread });
});

app.post(['/backend/api/notifications/read', '/backend/api/notifications/read.php'], requireAuth, validate(S.notificationsRead), (req, res) => {
  const now = new Date().toISOString();
  if (Array.isArray(req.body?.ids) && req.body.ids.length > 0) {
    req.body.ids.forEach((id) => {
      run('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?', [now, id, req.session.userId]);
    });
  } else {
    run('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [now, req.session.userId]);
  }
  res.json({ success: true, message: 'Notifications marked read' });
});

// ----------------------------------------------------------------
// Manager: Dashboard stats
// ----------------------------------------------------------------
app.get('/backend/api/manager/dashboard_stats', requireRole('manager'), (req, res) => {
  const managerId = req.session.userId;
  const today = localDateString();

  const teamSize = get('SELECT COUNT(*) AS c FROM users WHERE manager_id = ? AND is_active = 1', [managerId]).c;
  const pendingLeaves = get('SELECT COUNT(*) AS c FROM leave_requests WHERE manager_id = ? AND status = ?', [managerId, 'pending']).c;

  const presentToday = get(`SELECT COUNT(*) AS c FROM attendance a JOIN users u ON a.employee_id = u.id WHERE u.manager_id = ? AND a.date = ? AND a.status = 'present'`, [managerId, today]).c;
  const absentToday = get(`SELECT COUNT(*) AS c FROM attendance a JOIN users u ON a.employee_id = u.id WHERE u.manager_id = ? AND a.date = ? AND a.status = 'absent'`, [managerId, today]).c;
  const onLeaveToday = get(`SELECT COUNT(*) AS c FROM attendance a JOIN users u ON a.employee_id = u.id WHERE u.manager_id = ? AND a.date = ? AND a.status = 'on_leave'`, [managerId, today]).c;

  const recentLeaves = all(`
    SELECT lr.id, u.name AS employee_name, u.employee_id, lr.leave_type, lr.from_date, lr.to_date, lr.days, lr.reason, lr.status, lr.created_at
    FROM leave_requests lr
    JOIN users u ON lr.employee_id = u.id
    WHERE lr.manager_id = ?
    ORDER BY lr.created_at DESC
    LIMIT 5
  `, [managerId]);

  const recentActivity = all(`
    SELECT a.id, u.name AS employee_name, u.employee_id, a.date, a.status, a.check_in, a.check_out
    FROM attendance a
    JOIN users u ON a.employee_id = u.id
    WHERE u.manager_id = ?
    ORDER BY a.date DESC, a.id DESC
    LIMIT 5
  `, [managerId]);

  res.json({
    success: true,
    data: {
      total_team_members: teamSize,
      pending_leaves: pendingLeaves,
      present_today: presentToday,
      absent_today: absentToday,
      on_leave_today: onLeaveToday,
      recent_leaves: recentLeaves,
      recent_activity: recentActivity,
    },
  });
});

// ----------------------------------------------------------------
// Manager: Leave requests
// ----------------------------------------------------------------
app.get('/backend/api/manager/leave_requests', requireRole('manager'), (req, res) => {
  const managerId = req.session.userId;
  const { status, from, to } = req.query;
  let sql = `
    SELECT lr.id, u.name AS employee_name, u.employee_id, lr.leave_type, lr.from_date, lr.to_date,
           lr.days, lr.reason, lr.status, lr.rejection_reason, lr.approver_id, lr.acted_at, lr.created_at,
           lr.manager_approved_at, lr.hr_approved_at
    FROM leave_requests lr
    JOIN users u ON lr.employee_id = u.id
    WHERE lr.manager_id = ?
  `;
  const params = [managerId];
  if (status) { sql += ' AND lr.status = ?'; params.push(status); }
  if (from) { sql += ' AND lr.from_date >= ?'; params.push(from); }
  if (to) { sql += ' AND lr.to_date <= ?'; params.push(to); }
  sql += ' ORDER BY lr.created_at DESC';
  const rows = all(sql, params);
  res.json({ success: true, requests: rows });
});

app.post('/backend/api/manager/leave_requests', requireRole('manager'), validate(S.managerLeaveDecision), (req, res) => {
  const managerId = req.session.userId;
  const { id, action, remarks } = req.body;
  if (!id || !action) {
    return res.status(400).json({ success: false, message: 'Request ID and action are required' });
  }
  if (action === 'reject' && (!remarks || remarks.trim() === '')) {
    return res.status(400).json({ success: false, message: 'Rejection comment is required' });
  }

  const leave = get('SELECT * FROM leave_requests WHERE id = ? AND manager_id = ?', [id, managerId]);
  if (!leave) {
    return res.status(404).json({ success: false, message: 'Leave request not found or not in your team' });
  }
  if (leave.status !== 'pending') {
    return res.status(400).json({ success: false, message: `Leave request already ${leave.status}` });
  }

  const now = new Date().toISOString();

  if (action === 'approve') {
    if (leave.manager_approved_at) {
      return res.status(400).json({ success: false, message: 'Already approved by the manager; waiting for HR' });
    }
    run('UPDATE leave_requests SET manager_approved_at = ?, updated_at = ? WHERE id = ?', [now, now, id]);
    notify(
      leave.employee_id,
      'leave',
      'Leave approved by manager',
      `Your ${leave.leave_type} request (${leave.from_date} → ${leave.to_date}) was approved by your manager and is awaiting HR.`,
      null
    );
    const employee = get('SELECT name, branch_id FROM users WHERE id = ?', [leave.employee_id]);
    const hrs = employee?.branch_id
      ? all("SELECT id FROM users WHERE role = 'hr' AND is_active = 1 AND branch_id = ?", [employee.branch_id])
      : all("SELECT id FROM users WHERE role = 'hr' AND is_active = 1");
    hrs.forEach((hr) => {
      notify(hr.id, 'leave', 'Leave awaiting HR approval', `${employee?.name || 'An employee'}'s ${leave.leave_type} request needs final approval.`, null);
    });
    return res.json({ success: true, message: 'Approved by manager; awaiting HR' });
  }

  const newStatus = action === 'reject' ? 'rejected' : 'deferred';
  const updateLeave = db.prepare(`UPDATE leave_requests SET status = ?, approver_id = ?, acted_at = ?, rejection_reason = ?, updated_at = ? WHERE id = ?`);
  updateLeave.run([newStatus, managerId, now, action === 'reject' ? remarks : null, now, id]);

  notify(
    leave.employee_id,
    'leave',
    `Leave request ${newStatus}`,
    `Your ${leave.leave_type} request (${leave.from_date} → ${leave.to_date}) was ${newStatus}.`,
    null
  );

  res.json({ success: true, message: `Leave request ${newStatus}` });
});

// ----------------------------------------------------------------
// Manager: Attendance
// ----------------------------------------------------------------
app.get('/backend/api/manager/attendance', requireAuth, (req, res) => {
  const { role, userId } = req.session;
  const { date, from, to, month, status, department, search, employee_id } = req.query;
  let sql = `
    SELECT a.id, u.name AS employee_name, u.employee_id, a.date, a.check_in, a.check_out,
           a.status, a.hours, a.late_minutes, a.notes, d.name AS department
    FROM attendance a
    JOIN users u ON a.employee_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    WHERE 1 = 1
  `;
  const params = [];

  if (role === 'employee') {
    sql += ' AND a.employee_id = ?';
    params.push(userId);
  } else if (role === 'manager') {
    sql += ' AND u.manager_id = ?';
    params.push(userId);
  } else if (role !== 'admin' && role !== 'hr') {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  } else if (employee_id) {
    sql += ' AND (u.id = ? OR u.employee_id = ?)';
    params.push(employee_id, employee_id);
  }

  if (date) { sql += ' AND a.date = ?'; params.push(date); }
  if (month) { sql += ' AND a.date LIKE ?'; params.push(`${month}%`); }
  if (from) { sql += ' AND a.date >= ?'; params.push(from); }
  if (to) { sql += ' AND a.date <= ?'; params.push(to); }
  if (status) { sql += ' AND a.status = ?'; params.push(status); }
  if (department) { sql += ' AND u.department_id = ?'; params.push(department); }
  if (search) {
    sql += ' AND (u.name LIKE ? OR u.employee_id LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }
  sql += ' ORDER BY a.date DESC, u.name';
  res.json({ success: true, records: all(sql, params) });
});

app.get('/backend/api/manager/attendance/summary', requireAuth, (req, res) => {
  const { role, userId } = req.session;
  const { month } = req.query;
  if (!month) {
    return res.status(400).json({ success: false, message: 'Month (YYYY-MM) is required' });
  }

  let scope = '1 = 1';
  const params = [`${month}%`];
  if (role === 'manager') {
    scope = 'u.manager_id = ?';
    params.push(userId);
  } else if (role === 'employee') {
    scope = 'u.id = ?';
    params.push(userId);
  } else if (role !== 'admin' && role !== 'hr') {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }

  const rows = all(`
    SELECT u.id, u.name AS employee_name, u.employee_id, u.designation,
           SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS present_days,
           SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent_days,
           SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) AS late_days,
           SUM(CASE WHEN a.status = 'on_leave' THEN 1 ELSE 0 END) AS on_leave_days,
           SUM(a.hours) AS total_hours
    FROM users u
    LEFT JOIN attendance a ON a.employee_id = u.id AND a.date LIKE ?
    WHERE ${scope} AND u.is_active = 1
    GROUP BY u.id
    ORDER BY u.name
  `, params);
  res.json({ success: true, summary: rows });
});

// ----------------------------------------------------------------
// Manager: Team members (direct reports)
// ----------------------------------------------------------------
app.get('/backend/api/manager/employees', requireRole('manager'), (req, res) => {
  const managerId = req.session.userId;
  const { search, department } = req.query;
  let sql = `
    SELECT u.id, u.employee_id, u.name, u.email, u.phone, u.designation, u.status,
           u.photo_url, u.joining_date, u.leave_balance, d.name AS department_name,
           b.name AS branch, eb.name AS batch
    FROM users u
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN branches b ON u.branch_id = b.id
    LEFT JOIN employee_batches eb ON u.batch_id = eb.id
    WHERE u.manager_id = ? AND u.is_active = 1 AND u.role = 'employee'
  `;
  const params = [managerId];
  if (search) {
    sql += ' AND (u.name LIKE ? OR u.employee_id LIKE ? OR u.email LIKE ?)';
    const s = `%${search}%`;
    params.push(s, s, s);
  }
  if (department) {
    sql += ' AND u.department_id = ?';
    params.push(department);
  }
  sql += ' ORDER BY u.name';
  const rows = all(sql, params);
  res.json({ success: true, employees: rows });
});

// ----------------------------------------------------------------
// Manager: Profile
// ----------------------------------------------------------------
const READ_ONLY_FIELDS = ['employee_id', 'role', 'department_id', 'designation'];

app.get('/backend/api/manager/profile', requireRole('manager', 'hr', 'employee'), (req, res) => {
  let targetId = req.session.userId;
  if (req.query.id) {
    const target = get('SELECT id, manager_id FROM users WHERE employee_id = ? OR id = ?', [req.query.id, req.query.id]);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });
    const isSelf = target.id === req.session.userId;
    const isTeam = target.manager_id === req.session.userId;
    const isPrivileged = req.session.role === 'admin' || req.session.role === 'hr';
    if (!isSelf && !isTeam && !isPrivileged) {
      return res.status(403).json({ success: false, message: 'Forbidden: not your team member' });
    }
    targetId = target.id;
  }

  const user = get(`
    SELECT u.*, d.name as department, d.name as department_name,
           b.name as branch, eb.name as batch
    FROM users u
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN branches b ON u.branch_id = b.id
    LEFT JOIN employee_batches eb ON u.batch_id = eb.id
    WHERE u.id = ?
  `, [targetId]);

  if (!user) return res.status(404).json({ success: false, message: 'User not found' });
  const safe = sanitizeUser(user);
  res.json({ success: true, user: safe, data: safe, ...safe });
});

app.put('/backend/api/manager/profile', requireRole('manager'), validate(S.managerProfile), (req, res) => {
  const userId = req.session.userId;
  const {
    name, email, phone, dob, gender, address, permanent_address,
    emergency_contact, joining_date, work_location, qualifications, skills, photo_url,
  } = req.body;

  const bodyKeys = Object.keys(req.body);
  const attemptedReadOnly = bodyKeys.filter(k => READ_ONLY_FIELDS.includes(k));
  if (attemptedReadOnly.length > 0) {
    return res.status(403).json({
      success: false,
      message: `Read-only fields cannot be changed: ${attemptedReadOnly.join(', ')}`,
    });
  }

  const user = getUserById(userId);
  if (!user) return res.status(404).json({ success: false, message: 'User not found' });

  if (email && email !== user.email) {
    const existing = get('SELECT id FROM users WHERE email = ? AND id != ?', [email, userId]);
    if (existing) {
      return res.status(409).json({ success: false, message: 'Email already in use' });
    }
  }

  const update = db.prepare(`
    UPDATE users SET
      name = COALESCE(?, name),
      email = COALESCE(?, email),
      phone = COALESCE(?, phone),
      dob = COALESCE(?, dob),
      gender = COALESCE(?, gender),
      address = COALESCE(?, address),
      permanent_address = COALESCE(?, permanent_address),
      emergency_contact = COALESCE(?, emergency_contact),
      joining_date = COALESCE(?, joining_date),
      work_location = COALESCE(?, work_location),
      qualifications = COALESCE(?, qualifications),
      skills = COALESCE(?, skills),
      photo_url = COALESCE(?, photo_url)
    WHERE id = ?
  `);
  update.run([name, email, phone, dob, gender, address, permanent_address, emergency_contact,
    joining_date, work_location, qualifications, skills, photo_url, userId]);

  const updated = get(`
    SELECT u.*, d.name as department, d.name as department_name
    FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.id = ?
  `, [userId]);
  res.json({ success: true, message: 'Profile updated', user: sanitizeUser(updated) });
});

app.post('/backend/api/manager/change_password', requireRole('manager'), validate(S.changePassword), (req, res) => {
  const userId = req.session.userId;
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password) {
    return res.status(400).json({ success: false, message: 'Current password and new password are required' });
  }
  if (new_password.length < 6) {
    return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
  }
  const user = get('SELECT password_hash FROM users WHERE id = ?', [userId]);
  if (!user || !bcrypt.compareSync(current_password, user.password_hash)) {
    return res.status(401).json({ success: false, message: 'Current password is incorrect' });
  }
  const hash = bcrypt.hashSync(new_password, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run([hash, userId]);
  res.json({ success: true, message: 'Password changed successfully' });
});

// ----------------------------------------------------------------
// ----------------------------------------------------------------
// Departments, Groups, Employees, Attendance, Profile & Activity
// ----------------------------------------------------------------
app.get(['/backend/api/departments', '/backend/api/department/fetctDepartment.php', '/backend/api/department/fetctDepartment'], requireAuth, (req, res) => {
  const rows = all(`
    SELECT d.id, d.name, d.description, d.head_id, h.name AS head_name,
           (SELECT COUNT(*) FROM users u WHERE u.department_id = d.id AND u.is_active = 1) AS employee_count
    FROM departments d
    LEFT JOIN users h ON d.head_id = h.id
    ORDER BY d.name
  `);
  res.json({ success: true, departments: rows });
});

app.post('/backend/api/department/create.php', requireRole('admin', 'hr'), validate(S.department), (req, res) => {
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  const headId = req.body.head_id || null;
  if (!name) return res.status(400).json({ success: false, message: 'Department name is required' });
  if (get('SELECT id FROM departments WHERE name = ? COLLATE NOCASE', [name])) {
    return res.status(409).json({ success: false, message: 'A department with this name already exists' });
  }
  if (headId && !get('SELECT id FROM users WHERE id = ? AND is_active = 1', [headId])) {
    return res.status(400).json({ success: false, message: 'Selected head does not exist' });
  }
  const result = run('INSERT INTO departments (name, description, head_id) VALUES (?, ?, ?)', [name, description, headId]);
  res.json({ success: true, message: 'Department created', department: { id: result.lastInsertRowid, name, description, head_id: headId } });
});

app.post('/backend/api/department/edit.php', requireRole('admin', 'hr'), validate(S.department), (req, res) => {
  const id = req.body.id;
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  const headId = req.body.head_id || null;
  if (!id || !name) return res.status(400).json({ success: false, message: 'Department and name are required' });
  if (!get('SELECT id FROM departments WHERE id = ?', [id])) {
    return res.status(404).json({ success: false, message: 'Department not found' });
  }
  if (get('SELECT id FROM departments WHERE name = ? COLLATE NOCASE AND id != ?', [name, id])) {
    return res.status(409).json({ success: false, message: 'Another department already uses this name' });
  }
  if (headId && !get('SELECT id FROM users WHERE id = ? AND is_active = 1', [headId])) {
    return res.status(400).json({ success: false, message: 'Selected head does not exist' });
  }
  run('UPDATE departments SET name = ?, description = ?, head_id = ? WHERE id = ?', [name, description, headId, id]);
  res.json({ success: true, message: 'Department updated' });
});

app.post('/backend/api/department/delete.php', requireRole('admin', 'hr'), validate(S.departmentTarget), (req, res) => {
  const id = req.body.id;
  if (!id) return res.status(400).json({ success: false, message: 'Department id is required' });
  const department = get('SELECT id, name FROM departments WHERE id = ?', [id]);
  if (!department) return res.status(404).json({ success: false, message: 'Department not found' });
  const employees = get('SELECT COUNT(*) AS c FROM users WHERE department_id = ?', [id])?.c || 0;
  if (employees > 0) {
    return res.status(409).json({ success: false, message: `Move ${employees} employee${employees === 1 ? '' : 's'} out of this department first` });
  }
  run('DELETE FROM departments WHERE id = ?', [id]);
  audit(req.session.userId, 'department.deleted', 'department', id, { name: department.name });
  res.json({ success: true, message: 'Department deleted' });
});

app.all(['/backend/api/activity/sessions.php', '/backend/api/activity/sessions'], requireAuth, (req, res) => {
  const action = req.query.action || 'status';
  if (action === 'status') {
    return res.json({ success: true, is_running: false });
  }
  if (action === 'today_total') {
    return res.json({ success: true, total_minutes: 0, total_units: 0 });
  }
  res.json({ success: true, is_running: false });
});

function loadGroups() {
  const groups = all(`
    SELECT g.id, g.name, g.description, g.department_id, g.lead_id, g.created_at, g.created_by,
           u.name AS created_by_name, u.role AS created_role, l.name AS lead_name
    FROM groups g
    LEFT JOIN users u ON g.created_by = u.id
    LEFT JOIN users l ON g.lead_id = l.id
    ORDER BY g.name
  `);
  const members = all(`
    SELECT gm.group_id, u.id, u.employee_id, u.name, u.email, u.department_id,
           d.name AS department_name
    FROM group_members gm
    JOIN users u ON gm.user_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    ORDER BY u.name
  `);
  return groups.map((group) => ({
    id: group.id,
    group_id: group.id,
    name: group.name,
    group_name: group.name,
    description: group.description || '',
    department_id: group.department_id || '',
    lead_id: group.lead_id || '',
    lead_name: group.lead_name || '',
    created_by: group.created_by_name || 'Admin',
    created_role: group.created_role || 'admin',
    created_at: group.created_at,
    members: members
      .filter((member) => member.group_id === group.id)
      // eslint-disable-next-line no-unused-vars -- group_id is stripped from the payload
      .map(({ group_id, ...member }) => {
        const [first_name, ...rest] = String(member.name || '').split(' ');
        return {
          ...member,
          first_name,
          last_name: rest.join(' '),
          department: member.department_name,
        };
      }),
  }));
}

app.get(['/backend/api/groups/view.php', '/backend/api/groups/fetchAllGroups.php', '/backend/api/groups'], requireAuth, (req, res) => {
  res.json({ success: true, groups: loadGroups() });
});

app.get('/backend/api/employees/fetchGroupEmployees.php', requireAuth, (req, res) => {
  const groupId = req.query.group_id || req.query.id;
  if (!groupId) return res.status(400).json({ success: false, message: 'group_id is required' });
  const rows = all(`
    SELECT u.id, u.employee_id, u.name, u.email, u.department_id, d.name AS department_name, u.designation
    FROM group_members gm
    JOIN users u ON gm.user_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    WHERE gm.group_id = ? AND u.is_active = 1
    ORDER BY u.name
  `, [groupId]);
  res.json({ success: true, employees: rows });
});

app.post('/backend/api/employees/fetchByDepartment.php', requireRole('admin', 'hr'), (req, res) => {
  const departmentId = req.body.department_id || req.query.department_id;
  if (!departmentId) return res.status(400).json({ success: false, message: 'department_id is required' });
  const scope = scopeClause(req.session, 'u');
  const rows = all(`
    SELECT u.id, u.employee_id, u.name, u.email, u.phone, u.designation, u.department_id,
           d.name AS department_name
    FROM users u
    LEFT JOIN departments d ON u.department_id = d.id
    WHERE u.department_id = ? AND u.is_active = 1 AND ${scope.sql}
    ORDER BY u.name
  `, [departmentId, ...scope.params]);
  res.json({
    success: true,
    employees: rows.map((row) => {
      const [first_name, ...rest] = String(row.name || '').split(' ');
      return { ...row, first_name, last_name: rest.join(' ') };
    }),
  });
});

app.post('/backend/api/groups/create.php', requireRole('admin', 'hr'), validate(S.group), (req, res) => {
  const name = String(req.body.group_name || req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  const departmentId = req.body.department_id || null;
  const leadId = req.body.lead_id || null;
  const memberIds = Array.isArray(req.body.member_ids)
    ? req.body.member_ids
    : Array.isArray(req.body.employee_ids)
      ? req.body.employee_ids
      : Array.isArray(req.body.employees)
        ? req.body.employees
        : [];
  if (!name) return res.status(400).json({ success: false, message: 'Group name is required' });
  if (get('SELECT id FROM groups WHERE name = ? COLLATE NOCASE', [name])) {
    return res.status(409).json({ success: false, message: 'A group with this name already exists' });
  }
  if (leadId && !get('SELECT id FROM users WHERE id = ? AND is_active = 1', [leadId])) {
    return res.status(400).json({ success: false, message: 'Selected lead does not exist' });
  }
  const result = run('INSERT INTO groups (name, description, department_id, lead_id, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
    name, description, departmentId, leadId, req.session.userId, new Date().toISOString(),
  ]);
  memberIds.forEach((userId) => {
    if (get('SELECT id FROM users WHERE id = ? AND is_active = 1', [userId])) {
      run('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)', [result.lastInsertRowid, userId]);
    }
  });
  res.json({ success: true, message: 'Group created', group: loadGroups().find((group) => group.id === result.lastInsertRowid) });
});

app.post('/backend/api/groups/edit.php', requireRole('admin', 'hr'), validate(S.group), (req, res) => {
  const groupId = req.body.group_id || req.body.id;
  const name = String(req.body.group_name || req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  const departmentId = req.body.department_id || null;
  const leadId = req.body.lead_id || null;
  const memberIds = Array.isArray(req.body.member_ids)
    ? req.body.member_ids
    : Array.isArray(req.body.employee_ids)
      ? req.body.employee_ids
      : Array.isArray(req.body.employees)
        ? req.body.employees
        : null;
  if (!groupId || !name) return res.status(400).json({ success: false, message: 'Group and name are required' });
  const existing = get('SELECT id FROM groups WHERE id = ?', [groupId]);
  if (!existing) return res.status(404).json({ success: false, message: 'Group not found' });
  if (get('SELECT id FROM groups WHERE name = ? COLLATE NOCASE AND id != ?', [name, groupId])) {
    return res.status(409).json({ success: false, message: 'Another group already uses this name' });
  }
  if (leadId && !get('SELECT id FROM users WHERE id = ? AND is_active = 1', [leadId])) {
    return res.status(400).json({ success: false, message: 'Selected lead does not exist' });
  }
  run('UPDATE groups SET name = ?, description = ?, department_id = ?, lead_id = ? WHERE id = ?', [name, description, departmentId, leadId, groupId]);
  if (memberIds) {
    run('DELETE FROM group_members WHERE group_id = ?', [groupId]);
    memberIds.forEach((userId) => {
      if (get('SELECT id FROM users WHERE id = ? AND is_active = 1', [userId])) {
        run('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)', [groupId, userId]);
      }
    });
  }
  res.json({ success: true, message: 'Group updated', group: loadGroups().find((group) => group.id === Number(groupId)) });
});

app.post('/backend/api/groups/delete.php', requireRole('admin', 'hr'), validate(S.groupTarget), (req, res) => {
  const groupId = req.body.group_id || req.body.id;
  if (!groupId) return res.status(400).json({ success: false, message: 'group_id is required' });
  if (!get('SELECT id FROM groups WHERE id = ?', [groupId])) {
    return res.status(404).json({ success: false, message: 'Group not found' });
  }
  run('DELETE FROM group_members WHERE group_id = ?', [groupId]);
  run('DELETE FROM groups WHERE id = ?', [groupId]);
  res.json({ success: true, message: 'Group deleted' });
});

app.get(['/backend/api/employees/view.php', '/backend/api/employees'], requireRole('admin', 'hr'), (req, res) => {
  const scope = scopeClause(req.session, 'u');
  const rows = all(`
    SELECT u.id, u.employee_id, u.name, u.email, u.role, u.department_id, d.name as department,
           u.designation, u.phone, u.status, u.joining_date, u.photo_url as image, u.work_location,
           u.leave_balance, u.manager_id, u.branch_id, u.batch_id, b.name as branch, eb.name as batch
    FROM users u
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN branches b ON u.branch_id = b.id
    LEFT JOIN employee_batches eb ON u.batch_id = eb.id
    WHERE ${scope.sql}
    ORDER BY u.id
  `, scope.params);
  res.json({ success: true, employees: rows });
});

app.post(['/backend/api/employees/reg_employee.php', '/backend/api/employees/reg_employee'], requireRole('admin', 'hr'), validate(S.createEmployee), (req, res) => {
  const body = req.body || {};
  const name = String(body.name || `${body.first_name || ''} ${body.last_name || ''}`).trim();
  const email = String(body.email || '').trim().toLowerCase();
  const role = String(body.role || 'employee').toLowerCase();
  const departmentId = body.department_id || null;
  const managerId = body.manager_id || null;
  const allowedRoles = ['employee', 'manager', 'hr', 'admin'];

  if (!name || !email) return res.status(400).json({ success: false, message: 'Name and email are required' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ success: false, message: 'Enter a valid email address' });
  if (!allowedRoles.includes(role)) return res.status(400).json({ success: false, message: 'Invalid role' });
  if (req.session.role === 'hr' && role !== 'employee') {
    return res.status(403).json({ success: false, message: 'HR can only register employees' });
  }
  if (get('SELECT id FROM users WHERE email = ? COLLATE NOCASE', [email])) {
    return res.status(409).json({ success: false, message: 'An account with this email already exists' });
  }
  if (departmentId && !get('SELECT id FROM departments WHERE id = ?', [departmentId])) {
    return res.status(400).json({ success: false, message: 'Selected department does not exist' });
  }
  if (managerId) {
    const manager = get('SELECT id, role FROM users WHERE id = ? AND is_active = 1', [managerId]);
    if (!manager || !['manager', 'admin'].includes(manager.role)) {
      return res.status(400).json({ success: false, message: 'Reporting manager must be an active manager' });
    }
  }

  const hrBranch = req.session.role === 'hr'
    ? get('SELECT branch_id FROM users WHERE id = ?', [req.session.userId])?.branch_id
    : null;
  const branchId = hrBranch || body.branch_id || null;
  const batchId = body.batch_id || null;
  const employeeId = nextEmployeeCode(role);
  const temporaryPassword = String(body.password || '').length >= 8
    ? String(body.password)
    : `Temp@${Math.floor(100000 + Math.random() * 900000)}`;

  run(`
    INSERT INTO users (
      employee_id, name, email, password_hash, role, department_id, designation, phone,
      manager_id, branch_id, batch_id, joining_date, leave_balance, status, is_active,
      must_change_password, work_location, address, emergency_contact, photo_url
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `, [
    employeeId, name, email, bcrypt.hashSync(temporaryPassword, 10), role, departmentId,
    body.designation || '', body.phone || '', managerId, branchId, batchId,
    body.joining_date || localDateString(),
    Number.isFinite(Number(body.leave_balance)) ? Number(body.leave_balance) : 12,
    'active', 1, 1, body.work_location || '', body.address || '', body.emergency_contact || '', body.photo_url || null,
  ]);

  const created = get('SELECT id, employee_id, name, email, role, department_id, branch_id, batch_id FROM users WHERE employee_id = ?', [employeeId]);
  const salary = defaultSalaryForRole(role);
  run(`
    INSERT OR REPLACE INTO salary_structures (user_id, basic, hra, allowances, pf, tax, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [created.id, salary.basic, salary.hra, salary.allowances, salary.pf, salary.tax, new Date().toISOString()]);

  const leaveYear = new Date().getFullYear();
  all('SELECT id, days_per_year FROM leave_types').forEach((type) => {
    run('INSERT OR IGNORE INTO leave_balances (user_id, leave_type_id, year, entitled, used) VALUES (?, ?, ?, ?, 0)', [
      created.id, type.id, leaveYear, type.days_per_year,
    ]);
  });
  notify(created.id, 'account', 'Welcome to Desk.in', 'Your account has been created. Sign in with your temporary password and change it.', null);
  res.json({
    success: true,
    message: `Employee ${employeeId} created`,
    employee: created,
    temporary_password: temporaryPassword,
    must_change_password: true,
  });
});

app.post(['/backend/api/employees/update.php', '/backend/api/employees/update'], requireRole('admin', 'hr'), validate(S.updateEmployee), (req, res) => {
  const body = req.body || {};
  const identifier = body.id || body.user_id || body.employee_id;
  if (!identifier) return res.status(400).json({ success: false, message: 'Employee is required' });

  const target = get('SELECT * FROM users WHERE id = ? OR employee_id = ?', [identifier, identifier]);
  if (!target) return res.status(404).json({ success: false, message: 'Employee not found' });

  if (req.session.role === 'hr') {
    const branchId = get('SELECT branch_id FROM users WHERE id = ?', [req.session.userId])?.branch_id;
    if (target.role !== 'employee' || (branchId && target.branch_id !== branchId)) {
      return res.status(403).json({ success: false, message: 'HR can only edit employees in their branch' });
    }
  }

  const role = body.role ? String(body.role).toLowerCase() : target.role;
  if (body.role && req.session.role !== 'admin' && role !== target.role) {
    return res.status(403).json({ success: false, message: 'Only an admin can change roles' });
  }
  if (!['employee', 'manager', 'hr', 'admin'].includes(role)) {
    return res.status(400).json({ success: false, message: 'Invalid role' });
  }
  if (body.email && body.email.toLowerCase() !== target.email.toLowerCase()
    && get('SELECT id FROM users WHERE email = ? COLLATE NOCASE AND id != ?', [body.email, target.id])) {
    return res.status(409).json({ success: false, message: 'Another account already uses this email' });
  }
  if (body.department_id && !get('SELECT id FROM departments WHERE id = ?', [body.department_id])) {
    return res.status(400).json({ success: false, message: 'Selected department does not exist' });
  }
  if (body.manager_id) {
    const manager = get('SELECT id, role FROM users WHERE id = ? AND is_active = 1', [body.manager_id]);
    if (!manager || !['manager', 'admin'].includes(manager.role)) {
      return res.status(400).json({ success: false, message: 'Reporting manager must be an active manager' });
    }
  }

  const status = body.status ? String(body.status).toLowerCase() : target.status;
  run(`
    UPDATE users SET
      name = COALESCE(?, name),
      email = COALESCE(?, email),
      phone = COALESCE(?, phone),
      role = ?,
      department_id = COALESCE(?, department_id),
      designation = COALESCE(?, designation),
      manager_id = COALESCE(?, manager_id),
      branch_id = COALESCE(?, branch_id),
      batch_id = COALESCE(?, batch_id),
      joining_date = COALESCE(?, joining_date),
      leave_balance = COALESCE(?, leave_balance),
      status = ?,
      is_active = ?,
      work_location = COALESCE(?, work_location),
      address = COALESCE(?, address),
      emergency_contact = COALESCE(?, emergency_contact),
      photo_url = COALESCE(?, photo_url)
    WHERE id = ?
  `, [
    body.name || null,
    body.email ? String(body.email).toLowerCase() : null,
    body.phone || null,
    role,
    body.department_id || null,
    body.designation || null,
    body.manager_id || null,
    body.branch_id || null,
    body.batch_id || null,
    body.joining_date || null,
    Number.isFinite(Number(body.leave_balance)) ? Number(body.leave_balance) : null,
    status,
    status === 'active' ? 1 : 0,
    body.work_location || null,
    body.address || null,
    body.emergency_contact || null,
    body.photo_url || null,
    target.id,
  ]);

  const updated = get('SELECT id, employee_id, name, email, role, department_id, branch_id, batch_id, status FROM users WHERE id = ?', [target.id]);

  if (role !== target.role || status !== target.status) {
    features.audit(req.session.userId, role !== target.role ? 'user.role_changed' : 'user.status_changed', 'user', target.id, {
      employee: target.employee_id,
      name: target.name,
      before: { role: target.role, status: target.status },
      after: { role, status },
    });
  }

  res.json({ success: true, message: 'Employee updated', employee: updated });
});

app.post(['/backend/api/employees/delete.php', '/backend/api/employees/delete'], requireRole('admin', 'hr'), validate(S.employeeTarget), (req, res) => {
  const identifier = req.body.id || req.body.user_id || req.body.employee_id;
  if (!identifier) return res.status(400).json({ success: false, message: 'Employee is required' });

  const target = get('SELECT * FROM users WHERE id = ? OR employee_id = ?', [identifier, identifier]);
  if (!target) return res.status(404).json({ success: false, message: 'Employee not found' });
  if (target.id === req.session.userId) {
    return res.status(400).json({ success: false, message: 'You cannot deactivate your own account' });
  }
  if (req.session.role === 'hr') {
    const branchId = get('SELECT branch_id FROM users WHERE id = ?', [req.session.userId])?.branch_id;
    if (target.role !== 'employee' || (branchId && target.branch_id !== branchId)) {
      return res.status(403).json({ success: false, message: 'HR can only deactivate employees in their branch' });
    }
  }

  run("UPDATE users SET is_active = 0, status = 'inactive' WHERE id = ?", [target.id]);
  audit(req.session.userId, 'employee.deactivated', 'user', target.id, { employee_id: target.employee_id });
  run('DELETE FROM group_members WHERE user_id = ?', [target.id]);
  res.json({ success: true, message: `${target.name} deactivated` });
});

app.get(['/backend/api/profile/profile.php', '/backend/api/profile'], requireAuth, (req, res) => {
  const { role, userId } = req.session;
  let targetId = userId;

  if (req.query.id) {
    const target = get('SELECT id, manager_id FROM users WHERE employee_id = ? OR id = ?', [req.query.id, req.query.id]);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });
    const isPrivileged = role === 'admin' || role === 'hr';
    const isSelf = target.id === userId;
    const isTeam = role === 'manager' && target.manager_id === userId;
    if (!isPrivileged && !isSelf && !isTeam) {
      return res.status(403).json({ success: false, message: 'Forbidden: you can only view your own profile' });
    }
    targetId = target.id;
  }

  const user = get(`
    SELECT u.*, d.name as department, d.name as department_name,
           b.name as branch, eb.name as batch
    FROM users u
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN branches b ON u.branch_id = b.id
    LEFT JOIN employee_batches eb ON u.batch_id = eb.id
    WHERE u.id = ?
  `, [targetId]);

  if (!user) return res.status(404).json({ success: false, message: 'User not found' });
  const safe = sanitizeUser(user);
  res.json({ success: true, data: safe, profile: safe });
});

app.get(['/backend/api/attendence/reports.php', '/backend/api/hr/attendance.php'], requireRole('admin', 'hr'), (req, res) => {
  const scope = scopeClause(req.session, 'u');
  const rows = all(`
    SELECT a.*, u.name as employee_name, u.employee_id, d.name as department, b.name as branch
    FROM attendance a
    JOIN users u ON a.employee_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN branches b ON u.branch_id = b.id
    WHERE ${scope.sql}
    ORDER BY a.date DESC
  `, scope.params);
  const totalEmployees = get(`SELECT COUNT(*) AS c FROM users u WHERE u.is_active = 1 AND ${scope.sql}`, scope.params)?.c || 0;
  const present = rows.filter(r => (r.status || '').toLowerCase() === 'present').length;
  const absent = rows.filter(r => (r.status || '').toLowerCase() === 'absent').length;
  const late = rows.filter(r => (r.status || '').toLowerCase() === 'late').length;

  res.json({
    success: true,
    reports: rows,
    attendance: rows,
    summary: {
      total_employees: totalEmployees,
      present,
      absent,
      late
    }
  });
});

// ----------------------------------------------------------------
// Time logs and regularization
// ----------------------------------------------------------------
function timeSummaryForToday(userId) {
  const today = localDateString();
  const open = get(`
    SELECT l.*, p.name AS project_name, p.code AS project_code
    FROM time_logs l LEFT JOIN projects p ON l.project_id = p.id
    WHERE l.user_id = ? AND l.clock_out IS NULL ORDER BY l.id DESC LIMIT 1
  `, [userId]);
  const closed = all(`
    SELECT l.*, p.name AS project_name, p.code AS project_code
    FROM time_logs l LEFT JOIN projects p ON l.project_id = p.id
    WHERE l.user_id = ? AND l.date = ? AND l.clock_out IS NOT NULL
  `, [userId, today]);

  const closedWorked = closed.reduce((sum, log) => sum + Number(log.duration_minutes || 0), 0);
  const closedBreak = closed.reduce((sum, log) => sum + Number(log.break_minutes || 0), 0);
  const closedLunch = closed.reduce((sum, log) => sum + Number(log.lunch_minutes || 0), 0);

  let runningNetSeconds = 0;
  let activeBreakSeconds = 0;
  let runningMinutes = 0;
  if (open) {
    const elapsed = Math.max(0, Math.floor((Date.now() - new Date(open.clock_in).getTime()) / 1000));
    const breakSoFar = (Number(open.break_minutes || 0) + Number(open.lunch_minutes || 0)) * 60;
    activeBreakSeconds = open.break_started_at
      ? Math.max(0, Math.floor((Date.now() - new Date(open.break_started_at).getTime()) / 1000))
      : 0;
    runningNetSeconds = Math.max(0, elapsed - breakSoFar - activeBreakSeconds);
    runningMinutes = Math.floor(runningNetSeconds / 60);
  }

  const totalMinutes = closedWorked + runningMinutes;
  const projectId = open?.project_id || null;
  let projectMinutes = 0;
  if (projectId) {
    const rows = all(
      'SELECT duration_minutes FROM time_logs WHERE user_id = ? AND date = ? AND project_id = ? AND clock_out IS NOT NULL',
      [userId, today, projectId]
    );
    projectMinutes = rows.reduce((sum, row) => sum + Number(row.duration_minutes || 0), 0) + runningMinutes;
  }

  const activeBreakMinutes = Math.floor(activeBreakSeconds / 60);
  const openIsLunch = open?.break_type === 'lunch';
  const breakMinutes = closedBreak + Number(open?.break_minutes || 0) + (open?.break_started_at && !openIsLunch ? activeBreakMinutes : 0);
  const lunchMinutes = closedLunch + Number(open?.lunch_minutes || 0) + (open?.break_started_at && openIsLunch ? activeBreakMinutes : 0);

  return {
    today, open, closed, closedWorked, closedBreak, closedLunch,
    runningNetSeconds, activeBreakSeconds, runningMinutes,
    totalMinutes, projectId, projectMinutes, breakMinutes, lunchMinutes,
  };
}

app.get(['/backend/api/time/status', '/backend/api/time/status.php'], requireAuth, (req, res) => {
  const summary = timeSummaryForToday(req.session.userId);
  const attendance = get('SELECT * FROM attendance WHERE employee_id = ? AND date = ?', [req.session.userId, summary.today]);
  const open = summary.open;

  res.json({
    success: true,
    date: summary.today,
    open,
    sessions: summary.closed.length + (open ? 1 : 0),
    closed_minutes: summary.closedWorked,
    total_minutes: summary.totalMinutes,
    total_hours: Math.round((summary.totalMinutes / 60) * 100) / 100,
    break_minutes: summary.breakMinutes,
    lunch_minutes: summary.lunchMinutes,
    attendance,
    project: open && open.project_id
      ? { id: open.project_id, code: open.project_code, name: open.project_name }
      : null,
    project_minutes: summary.projectMinutes,
    on_break: Boolean(open && open.break_started_at),
    break_type: open?.break_type || null,
    break_started_at: open?.break_started_at || null,
    break_elapsed_seconds: summary.activeBreakSeconds,
    running_seconds: summary.runningNetSeconds,
  });
});

app.get(['/backend/api/time/projects', '/backend/api/time/projects.php'], requireAuth, (req, res) => {
  const assigned = all(`
    SELECT p.id, p.code, p.name
    FROM projects p JOIN project_members m ON m.project_id = p.id
    WHERE m.user_id = ? AND p.is_active = 1 ORDER BY p.code`, [req.session.userId]);
  if (assigned.length > 0) {
    return res.json({ success: true, projects: assigned, scoped: true });
  }
  const rows = all('SELECT id, code, name FROM projects WHERE is_active = 1 ORDER BY code');
  res.json({ success: true, projects: rows, scoped: false });
});

app.post(['/backend/api/time/session/project', '/backend/api/time/session/project.php'], requireAuth, (req, res) => {
  const projectId = req.body?.project_id;
  const open = get('SELECT id FROM time_logs WHERE user_id = ? AND clock_out IS NULL ORDER BY id DESC LIMIT 1', [req.session.userId]);
  if (!open) return res.status(400).json({ success: false, message: 'Clock in first to pick a project' });
  if (projectId) {
    const project = get('SELECT id FROM projects WHERE id = ? AND is_active = 1', [projectId]);
    if (!project) return res.status(400).json({ success: false, message: 'Project not found' });
  }
  run('UPDATE time_logs SET project_id = ?, updated_at = ? WHERE id = ?', [projectId || null, new Date().toISOString(), open.id]);
  res.json({ success: true, message: 'Project updated' });
});


app.post(['/backend/api/time/clock_in', '/backend/api/time/clock_in.php'], requireAuth, (req, res) => {
  const open = get('SELECT id FROM time_logs WHERE user_id = ? AND clock_out IS NULL', [req.session.userId]);
  if (open) return res.status(409).json({ success: false, message: 'You are already clocked in' });

  let projectId = null;
  if (req.body?.project_id) {
    const project = get('SELECT id FROM projects WHERE id = ? AND is_active = 1', [req.body.project_id]);
    if (!project) return res.status(400).json({ success: false, message: 'Project not found' });
    projectId = project.id;
  }

  const now = new Date();
  const result = run(`
    INSERT INTO time_logs (user_id, date, clock_in, status, project_id, break_minutes, ip_address, created_at, updated_at)
    VALUES (?, ?, ?, 'running', ?, 0, ?, ?, ?)
  `, [
    req.session.userId,
    localDateString(now),
    now.toISOString(),
    projectId,
    req.ip || '',
    now.toISOString(),
    now.toISOString(),
  ]);

  res.json({
    success: true,
    message: 'Clocked in',
    log: {
      id: result.lastInsertRowid,
      date: localDateString(now),
      clock_in: now.toISOString(),
      project_id: projectId,
    },
  });
});

app.post(['/backend/api/time/clock_out', '/backend/api/time/clock_out.php'], requireAuth, (req, res) => {
  const open = get('SELECT * FROM time_logs WHERE user_id = ? AND clock_out IS NULL ORDER BY id DESC LIMIT 1', [req.session.userId]);
  if (!open) return res.status(400).json({ success: false, message: 'You are not clocked in' });

  const now = new Date();
  const elapsedMinutes = Math.floor((now.getTime() - new Date(open.clock_in).getTime()) / 60000);
  const activeBreak = open.break_started_at
    ? Math.max(0, Math.floor((now.getTime() - new Date(open.break_started_at).getTime()) / 60000))
    : 0;
  const isLunch = open.break_type === 'lunch';
  const breakMinutes = Number(open.break_minutes || 0) + (!isLunch ? activeBreak : 0);
  const lunchMinutes = Number(open.lunch_minutes || 0) + (isLunch ? activeBreak : 0);
  const durationMinutes = Math.max(0, elapsedMinutes - breakMinutes - lunchMinutes);

  run('UPDATE time_logs SET clock_out = ?, duration_minutes = ?, break_minutes = ?, lunch_minutes = ?, break_started_at = NULL, break_type = NULL, status = ?, updated_at = ? WHERE id = ?', [
    now.toISOString(), durationMinutes, breakMinutes, lunchMinutes, 'completed', now.toISOString(), open.id,
  ]);

  const summary = recomputeAttendance(req.session.userId, open.date);
  notify(req.session.userId, 'attendance', 'Attendance updated', `You worked ${Math.floor(durationMinutes / 60)}h ${durationMinutes % 60}m today (${summary.status || 'logged'}).`, null);

  res.json({
    success: true,
    message: 'Clocked out',
    duration_minutes: durationMinutes,
    break_minutes: breakMinutes,
    lunch_minutes: lunchMinutes,
    attendance_status: summary.status,
    hours: summary.hours,
  });
});

app.post(['/backend/api/time/break/start', '/backend/api/time/break/start.php'], requireAuth, (req, res) => {
  const type = String(req.body?.type || 'break').toLowerCase() === 'lunch' ? 'lunch' : 'break';
  const open = get('SELECT * FROM time_logs WHERE user_id = ? AND clock_out IS NULL ORDER BY id DESC LIMIT 1', [req.session.userId]);
  if (!open) return res.status(400).json({ success: false, message: 'Clock in before taking a break' });
  if (open.break_started_at) return res.status(409).json({ success: false, message: 'You are already on a break' });

  const now = new Date().toISOString();
  run('UPDATE time_logs SET break_started_at = ?, break_type = ?, updated_at = ? WHERE id = ?', [now, type, now, open.id]);
  res.json({ success: true, message: type === 'lunch' ? 'Lunch started' : 'Break started', break_type: type, break_started_at: now });
});

app.post(['/backend/api/time/break/end', '/backend/api/time/break/end.php'], requireAuth, (req, res) => {
  const open = get('SELECT * FROM time_logs WHERE user_id = ? AND clock_out IS NULL ORDER BY id DESC LIMIT 1', [req.session.userId]);
  if (!open) return res.status(400).json({ success: false, message: 'You are not clocked in' });
  if (!open.break_started_at) return res.status(400).json({ success: false, message: 'You are not on a break' });

  const now = new Date();
  const addedMinutes = Math.max(0, Math.floor((now.getTime() - new Date(open.break_started_at).getTime()) / 60000));
  const wasLunch = open.break_type === 'lunch';
  const totalBreak = Number(open.break_minutes || 0) + (wasLunch ? 0 : addedMinutes);
  const totalLunch = Number(open.lunch_minutes || 0) + (wasLunch ? addedMinutes : 0);
  run('UPDATE time_logs SET break_minutes = ?, lunch_minutes = ?, break_started_at = NULL, break_type = NULL, updated_at = ? WHERE id = ?', [totalBreak, totalLunch, now.toISOString(), open.id]);

  res.json({ success: true, message: 'Back to work', break_minutes: totalBreak, lunch_minutes: totalLunch });
});

app.get(['/backend/api/time/logs', '/backend/api/time/logs.php'], requireAuth, (req, res) => {
  const scope = scopeClause(req.session, 'u');
  const { date, month, employee_id } = req.query;
  let sql = `
    SELECT l.*, p.name AS project_name, p.code AS project_code,
           u.name AS employee_name, u.employee_id, u.role, d.name AS department, b.name AS branch
    FROM time_logs l
    JOIN users u ON l.user_id = u.id
    LEFT JOIN projects p ON l.project_id = p.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN branches b ON u.branch_id = b.id
    WHERE ${scope.sql}
  `;
  const params = [...scope.params];
  if (date) { sql += ' AND l.date = ?'; params.push(date); }
  if (month) { sql += ' AND l.date LIKE ?'; params.push(`${month}%`); }
  if (employee_id && req.session.role !== 'employee' && req.session.role !== 'manager') {
    sql += ' AND (u.id = ? OR u.employee_id = ?)';
    params.push(employee_id, employee_id);
  }
  sql += ' ORDER BY l.clock_in DESC';
  res.json({ success: true, logs: all(sql, params) });
});

app.post(['/backend/api/attendance/recompute', '/backend/api/attendance/recompute.php'], requireRole('admin', 'hr'), (req, res) => {
  const month = String(req.body.month || currentMonth());
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ success: false, message: 'Month must be in YYYY-MM format' });
  }
  const scope = scopeClause(req.session, 'u');
  const users = all(`SELECT u.id FROM users u WHERE u.is_active = 1 AND ${scope.sql}`, scope.params);
  const today = localDateString();
  const start = new Date(`${month}-01T00:00:00`);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
  const counts = { present: 0, late: 0, half_day: 0, absent: 0, on_leave: 0 };

  users.forEach((user) => {
    for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
      const dateString = localDateString(cursor);
      if (dateString > today) break;
      const result = recomputeAttendance(user.id, dateString);
      if (result.status && counts[result.status] !== undefined) counts[result.status] += 1;
    }
  });

  res.json({ success: true, message: `Attendance recomputed for ${month}`, month, counts });
});

app.post(['/backend/api/time/regularization', '/backend/api/time/regularization.php'], requireAuth, validate(S.regularization), (req, res) => {
  const { attendance_date, check_in, check_out, reason } = req.body || {};
  if (!attendance_date) return res.status(400).json({ success: false, message: 'Attendance date is required' });
  if (attendance_date > localDateString()) return res.status(400).json({ success: false, message: 'Future dates cannot be regularized' });
  if (!check_in && !check_out) return res.status(400).json({ success: false, message: 'Provide a corrected check-in or check-out time' });
  if (!reason || String(reason).trim().length < 3) return res.status(400).json({ success: false, message: 'A reason is required' });

  const existing = get(
    "SELECT id FROM regularizations WHERE user_id = ? AND attendance_date = ? AND status = 'pending'",
    [req.session.userId, attendance_date]
  );
  if (existing) return res.status(409).json({ success: false, message: 'A pending request already exists for this date' });

  const self = get('SELECT manager_id, role FROM users WHERE id = ?', [req.session.userId]);
  const admin = get("SELECT id FROM users WHERE role = 'admin' AND is_active = 1 ORDER BY id LIMIT 1");
  const approver = self?.manager_id || admin?.id || null;
  const now = new Date().toISOString();

  run(`
    INSERT INTO regularizations (user_id, attendance_date, requested_check_in, requested_check_out, reason, status, manager_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)
  `, [req.session.userId, attendance_date, check_in || null, check_out || null, String(reason).trim(), approver, now, now]);

  notify(approver, 'attendance', 'Regularization request', `${req.session.employeeId || 'An employee'} requested an attendance correction for ${attendance_date}.`, null);
  res.json({ success: true, message: 'Regularization request submitted' });
});

app.get(['/backend/api/time/regularizations', '/backend/api/time/regularizations.php'], requireAuth, (req, res) => {
  const { role, userId } = req.session;
  let sql = `
    SELECT r.*, u.name AS employee_name, u.employee_id, a.name AS approver_name
    FROM regularizations r
    JOIN users u ON r.user_id = u.id
    LEFT JOIN users a ON r.approver_id = a.id
    WHERE 1 = 1
  `;
  const params = [];
  if (role === 'employee') {
    sql += ' AND r.user_id = ?';
    params.push(userId);
  } else if (role === 'manager') {
    sql += ' AND (r.manager_id = ? OR r.user_id = ?)';
    params.push(userId, userId);
  } else if (role === 'hr') {
    const branchId = get('SELECT branch_id FROM users WHERE id = ?', [userId])?.branch_id;
    if (branchId) { sql += ' AND u.branch_id = ?'; params.push(branchId); }
  }
  if (req.query.status) { sql += ' AND r.status = ?'; params.push(req.query.status); }
  sql += ' ORDER BY r.created_at DESC';
  res.json({ success: true, regularizations: all(sql, params) });
});

app.post(['/backend/api/time/regularization/decide', '/backend/api/time/regularization/decide.php'], requireRole('admin', 'hr', 'manager'), validate(S.regularizationDecision), (req, res) => {
  const { id, action, remarks } = req.body || {};
  if (!id || !['approve', 'reject'].includes(action)) {
    return res.status(400).json({ success: false, message: 'A request id and approve/reject action are required' });
  }
  const request = get(`
    SELECT r.*, u.manager_id, u.branch_id FROM regularizations r JOIN users u ON r.user_id = u.id WHERE r.id = ?
  `, [id]);
  if (!request) return res.status(404).json({ success: false, message: 'Regularization request not found' });
  if (request.status !== 'pending') return res.status(400).json({ success: false, message: `Request already ${request.status}` });

  if (req.session.role === 'manager' && request.manager_id !== req.session.userId) {
    return res.status(403).json({ success: false, message: 'This request is not for your team' });
  }
  if (req.session.role === 'hr') {
    const branchId = get('SELECT branch_id FROM users WHERE id = ?', [req.session.userId])?.branch_id;
    if (branchId && request.branch_id !== branchId) {
      return res.status(403).json({ success: false, message: 'Outside your branch' });
    }
  }

  const now = new Date().toISOString();
  if (action === 'approve') {
    const checkIn = request.requested_check_in || null;
    const checkOut = request.requested_check_out || null;
    const startMinutes = timeToMinutes(settingValue('working_hours_start', '09:00')) ?? 540;
    const grace = Number(settingValue('grace_minutes', '15')) || 0;
    const inMinutes = timeToMinutes(checkIn);
    const outMinutes = timeToMinutes(checkOut);
    const lateMinutes = inMinutes !== null ? Math.max(0, inMinutes - (startMinutes + grace)) : 0;
    const workedMinutes = inMinutes !== null && outMinutes !== null ? Math.max(0, outMinutes - inMinutes) : 0;
    let status = 'present';
    if (workedMinutes > 0 && workedMinutes < 240) status = 'half_day';
    else if (lateMinutes > 0) status = 'late';

    upsertAttendance(request.user_id, request.attendance_date, {
      checkIn,
      checkOut,
      status,
      hours: workedMinutes ? Math.round((workedMinutes / 60) * 100) / 100 : 0,
      lateMinutes,
      notes: `Regularized: ${request.reason}`,
    });
    notify(request.user_id, 'attendance', 'Regularization approved', `Your attendance for ${request.attendance_date} was corrected.`, null);
  } else {
    notify(request.user_id, 'attendance', 'Regularization rejected', `Your attendance correction for ${request.attendance_date} was rejected.`, null);
  }

  run('UPDATE regularizations SET status = ?, approver_id = ?, acted_at = ?, remarks = ?, updated_at = ? WHERE id = ?', [
    action === 'approve' ? 'approved' : 'rejected',
    req.session.userId,
    now,
    remarks || '',
    now,
    id,
  ]);

  features.audit(req.session.userId, `regularization.${action === 'approve' ? 'approved' : 'rejected'}`, 'regularization', id, {
    employee: request.user_id,
    attendance_date: request.attendance_date,
    requested: { check_in: request.requested_check_in, check_out: request.requested_check_out },
    remarks: remarks || '',
  });

  res.json({ success: true, message: `Regularization ${action === 'approve' ? 'approved' : 'rejected'}` });
});

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function payrollRows(month, scope) {
  return all(`
    SELECT p.*, u.name AS employee_name, u.employee_id, u.designation,
           d.name AS department, b.name AS branch
    FROM payroll p
    JOIN users u ON p.user_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN branches b ON u.branch_id = b.id
    WHERE p.month = ? AND ${scope.sql}
    ORDER BY u.name
  `, [month, ...scope.params]);
}

function payrollSummary(rows) {
  const total = rows.reduce((sum, row) => sum + Number(row.net_pay || 0), 0);
  const paid = rows.filter((row) => row.status === 'paid').reduce((sum, row) => sum + Number(row.net_pay || 0), 0);
  return {
    employees: rows.length,
    total_net: Math.round(total),
    paid_net: Math.round(paid),
    pending_net: Math.round(total - paid),
    paid_count: rows.filter((row) => row.status === 'paid').length,
    pending_count: rows.filter((row) => row.status !== 'paid').length,
  };
}

app.post(['/backend/api/payroll/generate.php', '/backend/api/payroll/generate'], requireRole('admin', 'hr'), validate(S.payrollGenerate), (req, res) => {
  const month = String(req.body.month || currentMonth());
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ success: false, message: 'Month must be in YYYY-MM format' });
  }
  const scope = scopeClause(req.session, 'u');
  const employees = all(`SELECT u.id, u.name, u.role FROM users u WHERE u.is_active = 1 AND ${scope.sql}`, scope.params);
  let generated = 0;
  let skippedPaid = 0;
  let unpaidDeductions = 0;
  const now = new Date().toISOString();

  transaction(() => employees.forEach((employee) => {
    const existing = get('SELECT status FROM payroll WHERE user_id = ? AND month = ?', [employee.id, month]);
    if (existing && existing.status === 'paid') {
      skippedPaid += 1;
      return;
    }

    const structure = get('SELECT * FROM salary_structures WHERE user_id = ?', [employee.id]) || defaultSalaryForRole(employee.role);
    const absentDays = get(
      "SELECT COUNT(*) AS c FROM attendance WHERE employee_id = ? AND date LIKE ? AND status = 'absent'",
      [employee.id, `${month}%`]
    )?.c || 0;
    const perDay = Number(structure.basic || 0) / 22;
    const unpaidDeduction = Math.round(perDay * absentDays);
    const gross = Number(structure.basic || 0) + Number(structure.hra || 0) + Number(structure.allowances || 0);
    const net = Math.max(0, Math.round(gross - Number(structure.pf || 0) - Number(structure.tax || 0) - unpaidDeduction));

    if (existing) {
      run('DELETE FROM payroll WHERE user_id = ? AND month = ? AND status != ?', [employee.id, month, 'paid']);
    }

    run(`
      INSERT OR REPLACE INTO payroll (
        user_id, month, basic, hra, allowances, gross, pf, tax,
        unpaid_leave_days, unpaid_deduction, net_pay, status, generated_at, paid_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NULL)
    `, [
      employee.id, month, structure.basic, structure.hra, structure.allowances, gross,
      structure.pf, structure.tax, absentDays, unpaidDeduction, net, now,
    ]);

    generated += 1;
    unpaidDeductions += unpaidDeduction;
    notify(employee.id, 'payroll', 'Payslip generated', `Your payslip for ${month} is ready.`, null);
  }));

  const rows = payrollRows(month, scope);
  res.json({
    success: true,
    message: `Payroll generated for ${generated} employee${generated === 1 ? '' : 's'}${skippedPaid ? `; ${skippedPaid} already paid` : ''}`,
    month,
    generated,
    skipped_paid: skippedPaid,
    unpaid_deductions: Math.round(unpaidDeductions),
    summary: payrollSummary(rows),
  });
});

app.get(['/backend/api/payroll/reports.php', '/backend/api/payroll/reports'], requireRole('admin', 'hr'), (req, res) => {
  const month = String(req.query.month || currentMonth());
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ success: false, message: 'Month must be in YYYY-MM format' });
  }
  const rows = payrollRows(month, scopeClause(req.session, 'u'));
  res.json({ success: true, month, reports: rows, payroll: rows, summary: payrollSummary(rows) });
});

app.get('/backend/api/payroll/fetch_employee_payroll.php', requireAuth, (req, res) => {
  const identifier = req.query.employee_id || req.query.id || req.session.userId;
  const target = get('SELECT id, employee_id, role, branch_id FROM users WHERE id = ? OR employee_id = ?', [identifier, identifier]);
  if (!target) return res.status(404).json({ success: false, message: 'Employee not found' });

  const { role, userId } = req.session;
  if ((role === 'employee' || role === 'manager') && target.id !== userId) {
    return res.status(403).json({ success: false, message: 'Forbidden: you can only view your own payroll' });
  }
  if (role === 'hr') {
    const branchId = get('SELECT branch_id FROM users WHERE id = ?', [userId])?.branch_id;
    if (branchId && target.branch_id !== branchId) {
      return res.status(403).json({ success: false, message: 'Forbidden: outside your branch' });
    }
  }

  const rows = all(`
    SELECT p.*, u.name AS employee_name, u.employee_id
    FROM payroll p JOIN users u ON p.user_id = u.id
    WHERE p.user_id = ?
    ORDER BY p.month DESC
  `, [target.id]);
  res.json({ success: true, payroll: rows, reports: rows });
});

app.post('/backend/api/payroll/mark_paid.php', requireRole('admin', 'hr'), validate(S.payrollMarkPaid), (req, res) => {
  const id = req.body.id;
  if (!id) return res.status(400).json({ success: false, message: 'Payroll id is required' });
  const row = get(`
    SELECT p.id, p.status, u.branch_id FROM payroll p JOIN users u ON p.user_id = u.id WHERE p.id = ?
  `, [id]);
  if (!row) return res.status(404).json({ success: false, message: 'Payroll record not found' });
  if (req.session.role === 'hr') {
    const branchId = get('SELECT branch_id FROM users WHERE id = ?', [req.session.userId])?.branch_id;
    if (branchId && row.branch_id !== branchId) {
      return res.status(403).json({ success: false, message: 'Forbidden: outside your branch' });
    }
  }
  if (row.status === 'paid') {
    return res.status(400).json({ success: false, message: 'Payroll is already marked paid' });
  }
  run("UPDATE payroll SET status = 'paid', paid_at = ? WHERE id = ?", [new Date().toISOString(), id]);
  audit(req.session.userId, 'payroll.marked_paid', 'payroll', id, { employee_user_id: row.user_id });
  res.json({ success: true, message: 'Payroll marked as paid' });
});

app.get('/backend/api/payroll/salary_slip.php', requireAuth, (req, res) => {
  const { role, userId } = req.session;
  const identifier = req.query.employee_id || req.query.id || userId;
  const target = get('SELECT id, employee_id, name, designation, branch_id FROM users WHERE id = ? OR employee_id = ?', [identifier, identifier]);
  if (!target) return res.status(404).json({ success: false, message: 'Employee not found' });

  if (role === 'employee' && target.id !== userId) {
    return res.status(403).json({ success: false, message: 'Forbidden: you can only view your own payslip' });
  }
  if (role === 'manager' && target.id !== userId) {
    return res.status(403).json({ success: false, message: 'Forbidden: you can only view your own payslip' });
  }
  if (role === 'hr') {
    const branchId = get('SELECT branch_id FROM users WHERE id = ?', [userId])?.branch_id;
    if (branchId && target.branch_id !== branchId) {
      return res.status(403).json({ success: false, message: 'Forbidden: outside your branch' });
    }
  }

  const month = String(req.query.month || '');
  const row = month
    ? get('SELECT * FROM payroll WHERE user_id = ? AND month = ?', [target.id, month])
    : get('SELECT * FROM payroll WHERE user_id = ? ORDER BY month DESC LIMIT 1', [target.id]);

  if (!row) {
    return res.status(404).json({ success: false, message: 'Payslip not generated yet for this employee' });
  }

  const company = get("SELECT value FROM settings WHERE key = 'company_name'")?.value || 'Desk.in';
  const detail = get(`
    SELECT u.*, d.name AS department, b.name AS branch
    FROM users u
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN branches b ON u.branch_id = b.id
    WHERE u.id = ?
  `, [row.user_id]);

  // PII masking: people data is fully visible only to the owner and to admins.
  const canSeePersonal = target.id === userId || role === 'admin';
  const maskAccount = (value) => {
    const text = String(value || '');
    if (!text || canSeePersonal) return value || '';
    return text.length <= 4 ? '••••' : `••••${text.slice(-4)}`;
  };
  const maskUan = (value) => (canSeePersonal ? value || '' : '••••');

  res.json({
    success: true,
    data: {
      ...row,
      pan_number: maskAccount(detail?.pan_number),
      bank_account_details: maskAccount(detail?.bank_account_details),
      pf_uan_number: maskUan(detail?.pf_uan_number),
      company,
      employee_name: detail?.name || target.name,
      employee_id: detail?.employee_id || target.employee_id,
      designation: detail?.designation || target.designation,
      department: detail?.department || '',
      branch: detail?.branch || '',
    },
  });
});

function taskRows(scopeSql, params) {
  return all(`
    SELECT t.*, t.created_at AS assigned_at, t.due_date AS deadline,
           assignee.name AS assignee_name, assignee.employee_id AS assignee_employee_id,
           assigner.name AS assigner_name, g.name AS group_name
    FROM tasks t
    LEFT JOIN users assignee ON t.assigned_to = assignee.id
    LEFT JOIN users assigner ON t.assigned_by = assigner.id
    LEFT JOIN groups g ON t.group_id = g.id
    WHERE ${scopeSql}
    ORDER BY t.created_at DESC, t.id DESC
  `, params);
}

function deriveTaskStatus(progress) {
  if (progress >= 100) return 'completed';
  if (progress > 0) return 'in_progress';
  return 'pending';
}

app.post('/backend/api/tasks/admin/assign.php', requireRole('admin', 'hr', 'manager'), validate(S.taskAssign), (req, res) => {
  const { title, description, assigned_to, group_id, priority, due_date } = req.body || {};
  if (!title) return res.status(400).json({ success: false, message: 'Task title is required' });
  if (!assigned_to && !group_id) return res.status(400).json({ success: false, message: 'Choose an employee or a group' });

  let targets;
  if (assigned_to) {
    const user = get('SELECT id, name, role, manager_id, branch_id FROM users WHERE id = ? AND is_active = 1', [assigned_to]);
    if (!user) return res.status(404).json({ success: false, message: 'Employee not found' });
    if (req.session.role === 'manager' && user.manager_id !== req.session.userId) {
      return res.status(403).json({ success: false, message: 'You can only assign tasks to your direct reports' });
    }
    if (req.session.role === 'hr') {
      const branchId = get('SELECT branch_id FROM users WHERE id = ?', [req.session.userId])?.branch_id;
      if (branchId && user.branch_id !== branchId) {
        return res.status(403).json({ success: false, message: 'HR can only assign tasks in their branch' });
      }
    }
    targets = [user];
  } else {
    const group = get('SELECT id FROM groups WHERE id = ?', [group_id]);
    if (!group) return res.status(404).json({ success: false, message: 'Group not found' });
    targets = all(`
      SELECT u.id, u.name, u.manager_id, u.branch_id FROM group_members gm
      JOIN users u ON gm.user_id = u.id
      WHERE gm.group_id = ? AND u.is_active = 1
    `, [group_id]);
    if (req.session.role === 'manager') {
      targets = targets.filter((user) => user.manager_id === req.session.userId);
    }
    if (targets.length === 0) {
      return res.status(400).json({ success: false, message: 'No assignable members in this group' });
    }
  }

  const now = new Date().toISOString();
  const created = [];
  targets.forEach((target) => {
    const result = run(`
      INSERT INTO tasks (title, description, assigned_to, assigned_by, group_id, priority, due_date, status, progress, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)
    `, [title, description || '', target.id, req.session.userId, group_id || null, priority || 'medium', due_date || null, now, now]);
    created.push(result.lastInsertRowid);
    notify(target.id, 'task', 'New task assigned', `${title}${due_date ? ` — due ${due_date}` : ''}`, null);
  });

  res.json({ success: true, message: `Task assigned to ${created.length} employee${created.length === 1 ? '' : 's'}`, task_ids: created });
});

app.get(['/backend/api/tasks/manager/list', '/backend/api/tasks/manager/list.php'], requireRole('manager'), (req, res) => {
  const managerId = req.session.userId;
  const rows = taskRows('t.assigned_by = ? OR t.assigned_to IN (SELECT id FROM users WHERE manager_id = ?)', [managerId, managerId]);
  res.json({ success: true, tasks: rows });
});

app.get(['/backend/api/tasks/admin/list.php', '/backend/api/tasks/admin/list'], requireRole('admin', 'hr'), (req, res) => {
  res.json({ success: true, tasks: taskRows('1 = 1', []) });
});

app.get(['/backend/api/tasks/employee/show_task.php', '/backend/api/tasks/employee/show_task'], requireAuth, (req, res) => {
  const rows = taskRows('t.assigned_to = ?', [req.session.userId]).map((row) => ({ ...row, files: [] }));
  res.json({ success: true, tasks: rows, data: rows });
});

app.post(['/backend/api/tasks/employee/update_progress.php', '/backend/api/tasks/employee/update_progress'], requireAuth, validate(S.taskProgress), (req, res) => {
  const { task_id, progress, remarks } = req.body || {};
  const task = get('SELECT * FROM tasks WHERE id = ?', [task_id]);
  if (!task) return res.status(404).json({ success: false, message: 'Task not found' });
  if (task.assigned_to !== req.session.userId && req.session.role !== 'admin' && req.session.role !== 'hr') {
    return res.status(403).json({ success: false, message: 'This task is not assigned to you' });
  }
  const value = Math.max(0, Math.min(100, Number(progress) || 0));
  const status = deriveTaskStatus(value);
  run('UPDATE tasks SET progress = ?, status = ?, remarks = ?, updated_at = ? WHERE id = ?', [
    value, status, remarks || task.remarks || '', new Date().toISOString(), task.id,
  ]);
  notify(task.assigned_by, 'task', `Task ${status === 'completed' ? 'completed' : 'updated'}`, `${task.title} is now ${value}% complete.`, null);
  res.json({ success: true, message: 'Task progress updated', status, progress: value });
});

app.get(['/backend/api/hr/tasks.php'], requireRole('admin', 'hr'), (req, res) => {
  const rows = taskRows('1 = 1', []);
  const summary = {
    total: rows.length,
    completed: rows.filter((task) => task.status === 'completed').length,
    pending: rows.filter((task) => task.status === 'pending').length,
    in_progress: rows.filter((task) => task.status === 'in_progress').length,
  };
  res.json({ success: true, tasks: rows, summary });
});

app.get('/backend/api/tasks/view.php', requireAuth, (req, res) => {
  const task = taskRows('t.id = ?', [req.query.id])[0];
  if (!task) return res.status(404).json({ success: false, message: 'Task not found' });
  const canView = task.assigned_to === req.session.userId
    || task.assigned_by === req.session.userId
    || req.session.role === 'admin'
    || req.session.role === 'hr';
  if (!canView) return res.status(403).json({ success: false, message: 'Forbidden' });
  res.json({ success: true, task });
});

app.get('/backend/api/tasks/employee/work_records.php', requireAuth, (req, res) => {
  const records = taskRows("t.assigned_to = ? AND t.status = 'completed'", [req.session.userId]);
  res.json({ success: true, records });
});

app.get(['/backend/api/leave/leave_types.php', '/backend/api/leave_types'], requireAuth, (req, res) => {
  const rows = all('SELECT id, name, days_per_year, is_paid FROM leave_types ORDER BY id');
  res.json({ success: true, leave_types: rows, leaveTypes: rows });
});

app.get(['/backend/api/leave/leave_balances.php', '/backend/api/leave/leave_balances'], requireAuth, (req, res) => {
  const { role, userId } = req.session;
  const identifier = req.query.employee_id || req.query.id || userId;
  const target = get('SELECT id, manager_id, branch_id FROM users WHERE id = ? OR employee_id = ?', [identifier, identifier]);
  if (!target) return res.status(404).json({ success: false, message: 'Employee not found' });
  if (role === 'employee' && target.id !== userId) {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }
  if (role === 'manager' && target.id !== userId && target.manager_id !== userId) {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }
  if (role === 'hr') {
    const branchId = get('SELECT branch_id FROM users WHERE id = ?', [userId])?.branch_id;
    if (branchId && target.branch_id !== branchId) {
      return res.status(403).json({ success: false, message: 'Forbidden: outside your branch' });
    }
  }

  const year = Number(req.query.year) || new Date().getFullYear();
  const rows = all(`
    SELECT lb.*, lt.name AS leave_type, lt.is_paid,
           (lb.entitled - lb.used) AS remaining
    FROM leave_balances lb
    JOIN leave_types lt ON lb.leave_type_id = lt.id
    WHERE lb.user_id = ? AND lb.year = ?
    ORDER BY lt.id
  `, [target.id, year]);

  res.json({ success: true, year, balances: rows });
});

app.get('/backend/api/leave/leave_requests.php', requireAuth, (req, res) => {
  const { role, userId } = req.session;
  let sql = `
    SELECT l.*, u.name as employee_name, u.employee_id
    FROM leave_requests l
    JOIN users u ON l.employee_id = u.id
    WHERE 1 = 1
  `;
  const params = [];
  if (role === 'employee') {
    sql += ' AND l.employee_id = ?';
    params.push(userId);
  } else if (role === 'manager') {
    sql += ' AND (l.manager_id = ? OR l.employee_id = ?)';
    params.push(userId, userId);
  } else if (role === 'hr') {
    const branchId = get('SELECT branch_id FROM users WHERE id = ?', [userId])?.branch_id;
    if (branchId) {
      sql += ' AND u.branch_id = ?';
      params.push(branchId);
    }
  } else if (role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }
  sql += ' ORDER BY l.created_at DESC';
  res.json({ success: true, requests: all(sql, params) });
});

app.post('/backend/api/leave/leave_requests.php', requireAuth, validate(S.leaveRequest), (req, res) => {
  const { action, id, employee_id, leave_type_id, start_date, end_date, reason, half_day } = req.body;
  const { role, userId } = req.session;
  const now = new Date().toISOString();

  if (action === 'cancel') {
    const own = get('SELECT * FROM leave_requests WHERE id = ? AND employee_id = ?', [id, userId]);
    if (!own) return res.status(404).json({ success: false, message: 'Leave request not found' });
    if (own.status !== 'pending') {
      return res.status(400).json({ success: false, message: `Cannot cancel a ${own.status} request` });
    }
    run('DELETE FROM leave_requests WHERE id = ?', [id]);
    notify(own.manager_id, 'leave', 'Leave request cancelled', `${req.session.employeeId || 'An employee'} cancelled a ${own.leave_type} request.`, null);
    return res.json({ success: true, message: 'Leave request cancelled' });
  }

  if (action === 'approve' || action === 'reject') {
    if (!['admin', 'hr', 'manager'].includes(role)) {
      return res.status(403).json({ success: false, message: 'Forbidden: only approvers can act on leave' });
    }
    const leave = get('SELECT * FROM leave_requests WHERE id = ?', [id]);
    if (!leave) return res.status(404).json({ success: false, message: 'Leave request not found' });
    if (role === 'manager' && leave.manager_id !== userId) {
      return res.status(403).json({ success: false, message: 'Forbidden: not your team member' });
    }
    if (leave.status !== 'pending') {
      return res.status(400).json({ success: false, message: `Leave request already ${leave.status}` });
    }

    if (role === 'manager') {
      if (leave.employee_id === userId) {
        return res.status(403).json({ success: false, message: 'You cannot approve your own leave request' });
      }
      if (action === 'approve') {
        if (leave.manager_approved_at) {
          return res.status(400).json({ success: false, message: 'Already approved by the manager; waiting for HR' });
        }
        run('UPDATE leave_requests SET manager_approved_at = ?, updated_at = ? WHERE id = ?', [now, now, id]);
        notify(
          leave.employee_id,
          'leave',
          'Leave approved by manager',
          `Your ${leave.leave_type} request (${leave.from_date} to ${leave.to_date}) is awaiting HR approval.`,
          null
        );
        const employee = get('SELECT name, branch_id FROM users WHERE id = ?', [leave.employee_id]);
        const hrs = employee?.branch_id
          ? all("SELECT id FROM users WHERE role = 'hr' AND is_active = 1 AND branch_id = ?", [employee.branch_id])
          : all("SELECT id FROM users WHERE role = 'hr' AND is_active = 1");
        hrs.forEach((hr) => {
          notify(hr.id, 'leave', 'Leave awaiting HR approval', `${employee?.name || 'An employee'}'s ${leave.leave_type} request needs final approval.`, null);
        });
        return res.json({ success: true, message: 'Approved by manager; awaiting HR' });
      }
      run('UPDATE leave_requests SET status = ?, approver_id = ?, acted_at = ?, updated_at = ? WHERE id = ?', ['rejected', userId, now, now, id]);
      notify(leave.employee_id, 'leave', 'Leave request rejected', `Your ${leave.leave_type} request was rejected.`, null);
      return res.json({ success: true, message: 'Leave request rejected' });
    }

    if (action === 'approve') {
      const outcome = transaction(() => {
        const year = leaveYearFor(leave.from_date);
        const balance = leave.leave_type_id
          ? get('SELECT entitled, used FROM leave_balances WHERE user_id = ? AND leave_type_id = ? AND year = ?', [leave.employee_id, leave.leave_type_id, year])
          : null;
        if (balance && Number(leave.days) > (Number(balance.entitled) - Number(balance.used))) {
          return { error: 'Insufficient leave balance for this request' };
        }
        const employee = get('SELECT leave_balance FROM users WHERE id = ?', [leave.employee_id]);
        if (employee && Number(employee.leave_balance) >= Number(leave.days)) {
          run('UPDATE users SET leave_balance = leave_balance - ? WHERE id = ?', [leave.days, leave.employee_id]);
        }
        markLeaveAttendance(leave.employee_id, leave.from_date, leave.to_date);
        useLeaveBalance(leave.employee_id, leave.leave_type_id, leave.from_date, leave.days);
        run(`
          UPDATE leave_requests
          SET status = 'approved', approver_id = ?, acted_at = ?, updated_at = ?,
              manager_approved_at = COALESCE(manager_approved_at, ?), hr_approved_at = ?
          WHERE id = ?
        `, [userId, now, now, now, now, id]);
        return null;
      });
      if (outcome && outcome.error) {
        return res.status(409).json({ success: false, message: outcome.error });
      }
    } else {
      run('UPDATE leave_requests SET status = ?, approver_id = ?, acted_at = ?, updated_at = ? WHERE id = ?', [
        'rejected', userId, now, now, id,
      ]);
    }

    notify(
      leave.employee_id,
      'leave',
      `Leave request ${action === 'approve' ? 'approved' : 'rejected'}`,
      `Your ${leave.leave_type} request (${leave.from_date} → ${leave.to_date}) was ${action === 'approve' ? 'approved by HR' : 'rejected'}.`,
      null
    );
    return res.json({ success: true, message: `Leave request ${action === 'approve' ? 'approved' : 'rejected'}` });
  }

  if (employee_id && start_date) {
    const emp = role === 'employee'
      ? get('SELECT id, name, manager_id, role, branch_id FROM users WHERE id = ?', [userId])
      : get('SELECT id, name, manager_id, role, branch_id FROM users WHERE employee_id = ? OR id = ?', [employee_id, employee_id]);
    if (!emp) return res.status(404).json({ success: false, message: 'Employee not found' });

    const type = get('SELECT * FROM leave_types WHERE id = ?', [leave_type_id]);
    if (!type) return res.status(400).json({ success: false, message: 'Select a valid leave type' });

    const start = new Date(`${start_date}T00:00:00`);
    const end = new Date(`${end_date || start_date}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      return res.status(400).json({ success: false, message: 'Invalid leave dates' });
    }
    const halfDay = Boolean(half_day) && (!end_date || end_date === start_date);
    const workingDays = countWorkingLeaveDays(start_date, end_date || start_date);
    if (workingDays === 0) {
      return res.status(409).json({ success: false, message: 'The selected dates are weekly offs or holidays' });
    }
    const days = halfDay ? 0.5 : workingDays;

    const overlap = get(`
      SELECT id FROM leave_requests
      WHERE employee_id = ? AND status IN ('pending', 'approved')
        AND from_date <= ? AND to_date >= ?
    `, [emp.id, end_date || start_date, start_date]);
    if (overlap) {
      return res.status(409).json({ success: false, message: 'This overlaps an existing leave request' });
    }

    const year = leaveYearFor(start_date);
    let balance = get('SELECT * FROM leave_balances WHERE user_id = ? AND leave_type_id = ? AND year = ?', [emp.id, type.id, year]);
    if (!balance) {
      run('INSERT INTO leave_balances (user_id, leave_type_id, year, entitled, used) VALUES (?, ?, ?, ?, 0)', [
        emp.id, type.id, year, type.days_per_year,
      ]);
      balance = get('SELECT * FROM leave_balances WHERE user_id = ? AND leave_type_id = ? AND year = ?', [emp.id, type.id, year]);
    }
    const available = Number(balance.entitled) - Number(balance.used);
    if (type.is_paid && days > available) {
      return res.status(409).json({
        success: false,
        message: `Insufficient ${type.name} balance: ${available} day${available === 1 ? '' : 's'} left`,
      });
    }

    let managerId = emp.manager_id;
    if (!managerId) {
      const admin = get("SELECT id FROM users WHERE role = 'admin' AND is_active = 1 ORDER BY id LIMIT 1");
      const hr = emp.branch_id
        ? get("SELECT id FROM users WHERE role = 'hr' AND is_active = 1 AND branch_id = ? ORDER BY id LIMIT 1", [emp.branch_id])
        : get("SELECT id FROM users WHERE role = 'hr' AND is_active = 1 ORDER BY id LIMIT 1");
      managerId = emp.role === 'employee' ? (hr?.id || admin?.id || userId) : (admin?.id || userId);
    }

    try {
      run(`
        INSERT INTO leave_requests (employee_id, manager_id, leave_type_id, leave_type, from_date, to_date, days, is_half_day, reason, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
      `, [emp.id, managerId, type.id, type.name, start_date, end_date || start_date, days, halfDay ? 1 : 0, reason || '', now, now]);
    } catch (err) {
      return res.status(409).json({ success: false, message: 'A leave request for these dates already exists' });
    }
    notify(
      managerId,
      'leave',
      'New leave request',
      `${emp.name} requested ${days} day${days === 1 ? '' : 's'} of ${type.name} (${start_date} → ${end_date || start_date}).`,
      null
    );
    return res.json({ success: true, message: 'Leave request submitted successfully' });
  }

  res.status(400).json({ success: false, message: 'Invalid leave request payload' });
});

app.get(['/backend/api/common/holidays.php', '/backend/api/holidays'], requireAuth, (req, res) => {
  res.json({ success: true, holidays: all('SELECT * FROM holidays ORDER BY date') });
});

app.post(['/backend/api/common/holidays.php', '/backend/api/holidays'], requireRole('admin', 'hr'), validate(S.holiday), (req, res) => {
  const body = req.body || {};
  const id = body.id;
  const name = String(body.holiday_name || body.name || '').trim();
  const date = String(body.date || '').trim();
  const type = String(body.type || 'company').toLowerCase();
  const description = String(body.description || '').trim();

  if (!name && id) {
    const existing = get('SELECT id FROM holidays WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Holiday not found' });
    run('DELETE FROM holidays WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Holiday deleted' });
  }

  if (!name || !date) {
    return res.status(400).json({ success: false, message: 'Holiday name and date are required' });
  }
  if (get('SELECT id FROM holidays WHERE name = ? COLLATE NOCASE AND date = ? AND id != ?', [name, date, id || -1])) {
    return res.status(409).json({ success: false, message: 'This holiday already exists' });
  }

  if (id) {
    if (!get('SELECT id FROM holidays WHERE id = ?', [id])) {
      return res.status(404).json({ success: false, message: 'Holiday not found' });
    }
    run('UPDATE holidays SET name = ?, date = ?, type = ?, description = ? WHERE id = ?', [name, date, type, description, id]);
    return res.json({ success: true, message: 'Holiday updated' });
  }

  run('INSERT INTO holidays (name, date, type, description) VALUES (?, ?, ?, ?)', [name, date, type, description]);
  res.json({ success: true, message: 'Holiday created' });
});

app.get(['/backend/api/announcements', '/backend/api/announcements.php'], requireAuth, (req, res) => {
  const rows = all(`
    SELECT a.*, u.name AS created_by_name
    FROM announcements a
    LEFT JOIN users u ON a.created_by = u.id
    ORDER BY a.created_at DESC, a.id DESC
  `);
  res.json({ success: true, announcements: rows });
});

app.post(['/backend/api/announcements', '/backend/api/announcements.php'], requireRole('admin', 'hr'), validate(S.announcement), (req, res) => {
  const body = req.body || {};
  const id = body.id;
  const title = String(body.title || '').trim();
  const message = String(body.message || '').trim();
  const audience = String(body.audience || 'all').toLowerCase();

  if (!title && id) {
    if (!get('SELECT id FROM announcements WHERE id = ?', [id])) {
      return res.status(404).json({ success: false, message: 'Announcement not found' });
    }
    run('DELETE FROM announcements WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Announcement deleted' });
  }

  if (!title || !message) {
    return res.status(400).json({ success: false, message: 'Title and message are required' });
  }
  if (!['all', 'department', 'role'].includes(audience)) {
    return res.status(400).json({ success: false, message: 'Invalid audience' });
  }

  if (id) {
    if (!get('SELECT id FROM announcements WHERE id = ?', [id])) {
      return res.status(404).json({ success: false, message: 'Announcement not found' });
    }
    run('UPDATE announcements SET title = ?, message = ?, audience = ?, updated_at = ? WHERE id = ?', [
      title, message, audience, new Date().toISOString(), id,
    ]);
    return res.json({ success: true, message: 'Announcement updated' });
  }

  run('INSERT INTO announcements (title, message, audience, created_by, created_at) VALUES (?, ?, ?, ?, ?)', [
    title, message, audience, req.session.userId, new Date().toISOString(),
  ]);

  const recipients = audience === 'all'
    ? all('SELECT id FROM users WHERE is_active = 1')
    : all('SELECT id FROM users WHERE is_active = 1 AND role != ?', ['admin']);
  recipients.forEach((user) => notify(user.id, 'announcement', title, message, null));

  res.json({ success: true, message: 'Announcement published' });
});

app.get('/backend/api/common/weekends.php', requireAuth, (req, res) => {
  res.json({ success: true, weekends: ['Saturday', 'Sunday'] });
});

// ----------------------------------------------------------------
// System settings
// ----------------------------------------------------------------
const DEFAULT_SETTINGS = [
  ['company_name', 'Desk.in'],
  ['company_email', 'admin@desk.in'],
  ['timezone', 'Asia/Kolkata'],
  ['date_format', 'YYYY-MM-DD'],
  ['working_hours_start', '09:00'],
  ['working_hours_end', '18:00'],
  ['grace_minutes', '15'],
  ['weekly_offs', 'Saturday,Sunday'],
  ['session_timeout', '30'],
  ['max_login_attempts', '5'],
  ['lockout_duration', '15'],
  ['enable_2fa', 'false'],
];
const SETTINGS_KEYS = DEFAULT_SETTINGS.map(([key]) => key);

app.get(['/backend/api/settings.php', '/backend/api/settings'], requireRole('admin', 'hr'), (req, res) => {
  const rows = all('SELECT key, value FROM settings');
  const settings = Object.fromEntries(DEFAULT_SETTINGS);
  rows.forEach((row) => { settings[row.key] = row.value; });
  res.json({ success: true, settings, data: settings });
});

const saveSettingsHandler = (req, res) => {
  const updates = Object.entries(req.body || {}).filter(([key]) => SETTINGS_KEYS.includes(key));
  updates.forEach(([key, value]) => {
    run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, String(value ?? '')]);
  });
  const rows = all('SELECT key, value FROM settings');
  const settings = Object.fromEntries(DEFAULT_SETTINGS);
  rows.forEach((row) => { settings[row.key] = row.value; });
  res.json({ success: true, message: 'Settings saved', settings });
};
app.put('/backend/api/settings.php', requireRole('admin', 'hr'), validate(S.settingsPatch), saveSettingsHandler);
app.post('/backend/api/settings.php', requireRole('admin', 'hr'), validate(S.settingsPatch), saveSettingsHandler);

// ----------------------------------------------------------------
features.register(app, { get, all, run, transaction, requireAuth, requireRole, validate, S, localDateString, scopeClause, IS_PRODUCTION, db, bcrypt, notify, nextEmployeeCode, seedEmployeeDefaults });

// In production the built frontend is served from the same origin, with client-side routing fallback.
const FRONTEND_DIST = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(FRONTEND_DIST)) {
  app.use(express.static(FRONTEND_DIST, { index: 'index.html', maxAge: '1h' }));
  app.get(/^\/(?!backend\/|healthz).*/, (req, res) => res.sendFile(path.join(FRONTEND_DIST, 'index.html')));
}

app.use(apiNotFound);
app.use(errorHandler);

initDb().then(() => {
  const server = app.listen(PORT, () => {
    console.log(`Backend running on http://localhost:${PORT}`);
  });
  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => {
      try { raw.close(); } catch { /* already closed */ }
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}).catch((err) => {
  console.error('Failed to init DB', err);
  process.exit(1);
});
