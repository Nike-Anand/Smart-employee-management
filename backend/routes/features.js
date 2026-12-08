const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const PDFDocument = require('pdfkit');
const realtime = require('../lib/realtime');

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads', 'tasks');
const ALLOWED_UPLOADS = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'text/plain': '.txt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
};

// Canonical role → module matrix. Exposed to clients and checked by the test suite.
const MODULES = {
  dashboard: ['admin', 'hr', 'manager', 'employee'],
  employees: ['admin', 'hr', 'manager'],
  departments: ['admin', 'hr'],
  groups: ['admin', 'hr'],
  attendance: ['admin', 'hr', 'manager', 'employee'],
  leave: ['admin', 'hr', 'manager', 'employee'],
  payroll: ['admin', 'hr', 'employee'],
  tasks: ['admin', 'hr', 'manager', 'employee'],
  holidays: ['admin', 'hr', 'manager', 'employee'],
  announcements: ['admin', 'hr', 'manager', 'employee'],
  chat: ['admin', 'hr', 'manager', 'employee'],
  recruitment: ['admin', 'hr'],
  reports: ['admin', 'hr'],
  audit: ['admin'],
  settings: ['admin', 'hr'],
  profile: ['admin', 'hr', 'manager', 'employee'],
};

function modulesFor(role) {
  return Object.keys(MODULES).filter((module) => MODULES[module].includes(role));
}

// ---------------------------------------------------------------- schema
function createSchema(db) {
  db.run(`CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id TEXT,
    details TEXT,
    created_at TEXT NOT NULL
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs (entity, entity_id)');
  db.run(`CREATE TABLE IF NOT EXISTS task_attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    original_name TEXT NOT NULL,
    stored_name TEXT NOT NULL,
    mime TEXT,
    size INTEGER,
    uploaded_by INTEGER,
    created_at TEXT NOT NULL
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS task_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    author_id INTEGER NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_task_comments_task ON task_comments (task_id, id)');
  db.run(`CREATE TABLE IF NOT EXISTS project_members (
    project_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (project_id, user_id)
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members (user_id)');
  db.run(`CREATE TABLE IF NOT EXISTS chat_channels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL CHECK (kind IN ('org', 'department', 'group', 'direct')),
    name TEXT,
    direct_key TEXT UNIQUE,
    created_by INTEGER,
    created_at TEXT NOT NULL
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS chat_members (
    channel_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    last_read_id INTEGER NOT NULL DEFAULT 0,
    joined_at TEXT NOT NULL,
    PRIMARY KEY (channel_id, user_id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    channel_id INTEGER NOT NULL,
    sender_id INTEGER NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_chat_messages_channel ON chat_messages (channel_id, id)');
  db.run(`CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    department_id INTEGER,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'filled')),
    created_by INTEGER,
    created_at TEXT NOT NULL
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS candidates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    email TEXT,
    stage TEXT NOT NULL DEFAULT 'applied',
    notes TEXT,
    employee_id INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT
  )`);
}

// Data migration: legacy direct messages become direct channels, and everyone joins the company channel.
function migrateLegacyChat(db, get, all, now) {
  const legacy = all('SELECT id, sender_id, receiver_id, content, created_at FROM messages ORDER BY id');
  legacy.forEach((row) => {
    const a = Math.min(row.sender_id, row.receiver_id);
    const b = Math.max(row.sender_id, row.receiver_id);
    const key = `${a}:${b}`;
    db.run('INSERT OR IGNORE INTO chat_channels (kind, name, direct_key, created_by, created_at) VALUES (?, ?, ?, ?, ?)', ['direct', null, key, row.sender_id, row.created_at || now]);
    const channel = get('SELECT id FROM chat_channels WHERE direct_key = ?', [key]);
    db.run('INSERT OR IGNORE INTO chat_members (channel_id, user_id, joined_at) VALUES (?, ?, ?)', [channel.id, a, now]);
    db.run('INSERT OR IGNORE INTO chat_members (channel_id, user_id, joined_at) VALUES (?, ?, ?)', [channel.id, b, now]);
    db.run('INSERT INTO chat_messages (channel_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)', [channel.id, row.sender_id, row.content, row.created_at || now]);
  });
  let company = get("SELECT id FROM chat_channels WHERE kind = 'org'");
  if (!company) {
    db.run("INSERT INTO chat_channels (kind, name, created_by, created_at) VALUES ('org', 'Company', NULL, ?)", [now]);
    company = get("SELECT id FROM chat_channels WHERE kind = 'org'");
  }
  all('SELECT id FROM users WHERE is_active = 1').forEach((user) => {
    db.run('INSERT OR IGNORE INTO chat_members (channel_id, user_id, joined_at) VALUES (?, ?, ?)', [company.id, user.id, now]);
  });
}

// ---------------------------------------------------------------- policy helpers
function directKey(a, b) {
  return `${Math.min(a, b)}:${Math.max(a, b)}`;
}

function canChat(actor, target) {
  if (!target || target.id === actor.id || !target.is_active) return false;
  if (actor.role === 'admin') return true;
  const sameBranch = actor.branch_id && target.branch_id === actor.branch_id;
  if (actor.role === 'hr') return Boolean(sameBranch);
  if (actor.role === 'manager') {
    return target.manager_id === actor.id || actor.manager_id === target.id || (sameBranch && ['manager', 'hr'].includes(target.role));
  }
  return target.id === actor.manager_id || (sameBranch && target.role === 'hr');
}

// ---------------------------------------------------------------- register routes
function register(app, ctx) {
  const { get, all, run, transaction, requireAuth, requireRole, validate, S, localDateString, scopeClause, notify } = ctx;

  const audit = (actorId, action, entity, entityId, details) => {
    run('INSERT INTO audit_logs (actor_id, action, entity, entity_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
      actorId ?? null, action, entity, entityId == null ? null : String(entityId), details ? JSON.stringify(details) : null, new Date().toISOString(),
    ]);
  };
  module.exports.audit = audit;

  const me = (req) => get('SELECT id, role, branch_id, manager_id, is_active FROM users WHERE id = ?', [req.session.userId]);

  // ---------------- permissions
  app.get('/backend/api/me/permissions', requireAuth, (req, res) => {
    const role = req.session.role;
    res.json({ success: true, role, modules: modulesFor(role) });
  });

  // ---------------- health
  app.get('/healthz', (req, res) => {
    try {
      get('SELECT 1 AS ok');
      res.json({ status: 'ok', uptime: Math.round(process.uptime()), realtimeConnections: realtime.connectionCount() });
    } catch (err) {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  // ---------------- audit log (admin)
  app.get('/backend/api/audit', requireRole('admin'), (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const params = [];
    let where = '1 = 1';
    if (req.query.entity) { where += ' AND a.entity = ?'; params.push(String(req.query.entity)); }
    if (req.query.entity_id) { where += ' AND a.entity_id = ?'; params.push(String(req.query.entity_id)); }
    const rows = all(`
      SELECT a.id, a.action, a.entity, a.entity_id, a.details, a.created_at, u.name AS actor_name, u.employee_id AS actor_code
      FROM audit_logs a LEFT JOIN users u ON a.actor_id = u.id
      WHERE ${where} ORDER BY a.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
    const total = get(`SELECT COUNT(*) AS c FROM audit_logs a WHERE ${where}`, params).c;
    res.json({
      success: true,
      total,
      entries: rows.map((row) => ({ ...row, details: row.details ? JSON.parse(row.details) : null })),
    });
  });

  // ---------------- reports (admin/hr, scoped)
  app.get('/backend/api/reports/summary', requireRole('admin', 'hr'), (req, res) => {
    const today = localDateString();
    const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ? req.query.from : `${today.slice(0, 8)}01`;
    const to = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '') ? req.query.to : today;
    if (from > to) return res.status(400).json({ success: false, message: 'from must be on or before to' });
    const scope = scopeClause(req.session, 'u');

    const headcount = all(`
      SELECT COALESCE(d.name, 'Unassigned') AS department, COUNT(*) AS count
      FROM users u LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.is_active = 1 AND ${scope.sql} GROUP BY d.name ORDER BY count DESC`, scope.params);
    const attendance = all(`
      SELECT a.status, COUNT(*) AS count FROM attendance a JOIN users u ON a.employee_id = u.id
      WHERE a.date BETWEEN ? AND ? AND ${scope.sql} GROUP BY a.status`, [from, to, ...scope.params]);
    const leave = all(`
      SELECT lr.status, COUNT(*) AS count, COALESCE(SUM(lr.days), 0) AS days
      FROM leave_requests lr JOIN users u ON lr.employee_id = u.id
      WHERE lr.from_date <= ? AND lr.to_date >= ? AND ${scope.sql} GROUP BY lr.status`, [to, from, ...scope.params]);
    const payroll = all(`
      SELECT p.month, COUNT(*) AS employees, ROUND(SUM(p.net_pay)) AS net,
             ROUND(SUM(CASE WHEN p.status = 'paid' THEN p.net_pay ELSE 0 END)) AS paid
      FROM payroll p JOIN users u ON p.user_id = u.id
      WHERE p.month BETWEEN ? AND ? AND ${scope.sql} GROUP BY p.month ORDER BY p.month`, [from.slice(0, 7), to.slice(0, 7), ...scope.params]);

    res.json({ success: true, range: { from, to }, headcount, attendance, leave, payroll });
  });

  // ---------------- project-wise time report (admin/hr, scoped)
  app.get('/backend/api/reports/projects', requireRole('admin', 'hr'), (req, res) => {
    const today = localDateString();
    const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ? req.query.from : `${today.slice(0, 8)}01`;
    const to = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '') ? req.query.to : today;
    if (from > to) return res.status(400).json({ success: false, message: 'from must be on or before to' });
    const scope = scopeClause(req.session, 'u');

    const projects = all('SELECT id, code, name FROM projects WHERE is_active = 1 ORDER BY code');

    const raw = all(`
      SELECT u.id AS user_id, u.employee_id AS employee_code, u.name AS employee_name,
             l.date AS work_date, l.project_id,
             SUM(COALESCE(l.duration_minutes, 0)) AS minutes,
             SUM(COALESCE(l.break_minutes, 0)) AS break_minutes,
             SUM(COALESCE(l.lunch_minutes, 0)) AS lunch_minutes
      FROM time_logs l JOIN users u ON l.user_id = u.id
      WHERE l.date BETWEEN ? AND ? AND l.clock_out IS NOT NULL AND ${scope.sql}
      GROUP BY u.id, l.date, l.project_id
      ORDER BY l.date DESC, u.name`, [from, to, ...scope.params]);

    const byKey = new Map();
    raw.forEach((row) => {
      const key = `${row.user_id}|${row.work_date}`;
      if (!byKey.has(key)) {
        byKey.set(key, {
          user_id: row.user_id,
          employee_id: row.employee_code,
          employee_name: row.employee_name,
          date: row.work_date,
          projects: {},
          other: 0,
          total: 0,
          break: 0,
          lunch: 0,
          otherBreak: 0,
          otherLunch: 0,
        });
      }
      const entry = byKey.get(key);
      const minutes = Number(row.minutes) || 0;
      const rowBreak = Number(row.break_minutes) || 0;
      const rowLunch = Number(row.lunch_minutes) || 0;
      if (row.project_id) {
        const bucket = entry.projects[row.project_id] || { minutes: 0, break: 0, lunch: 0 };
        bucket.minutes += minutes;
        bucket.break += rowBreak;
        bucket.lunch += rowLunch;
        entry.projects[row.project_id] = bucket;
      } else {
        entry.other += minutes;
        entry.otherBreak += rowBreak;
        entry.otherLunch += rowLunch;
      }
      entry.total += minutes;
      entry.break += rowBreak;
      entry.lunch += rowLunch;
    });

    const rows = [...byKey.values()];
    const employees = new Set(raw.map((row) => row.user_id));
    const activeProjects = new Set(raw.filter((row) => row.project_id).map((row) => row.project_id));
    const totalMinutes = rows.reduce((sum, row) => sum + row.total, 0);

    res.json({
      success: true,
      range: { from, to },
      projects,
      rows,
      totals: {
        employees: employees.size,
        minutes: totalMinutes,
        hours: Math.round((totalMinutes / 60) * 10) / 10,
        activeProjects: activeProjects.size,
        avgHours: employees.size ? Math.round((totalMinutes / 60 / employees.size) * 10) / 10 : 0,
      },
    });
  });

  // ---------------- project management (admin/hr)
  app.get('/backend/api/projects', requireRole('admin', 'hr'), (req, res) => {
    const projects = all(`
      SELECT p.id, p.code, p.name, p.is_active, p.created_at,
             (SELECT COUNT(*) FROM project_members m WHERE m.project_id = p.id) AS members
      FROM projects p ORDER BY p.code`);
    res.json({ success: true, projects });
  });

  app.post('/backend/api/projects', requireRole('admin', 'hr'), (req, res) => {
    const code = String(req.body?.code || '').trim();
    const name = String(req.body?.name || '').trim();
    if (!code || !name) return res.status(400).json({ success: false, message: 'Code and name are required' });
    if (code.length > 20 || name.length > 100) return res.status(400).json({ success: false, message: 'Code or name too long' });
    if (get('SELECT id FROM projects WHERE code = ?', [code])) return res.status(409).json({ success: false, message: 'A project with this code already exists' });
    const result = run('INSERT INTO projects (code, name, is_active, created_at) VALUES (?, ?, 1, ?)', [code, name, new Date().toISOString()]);
    audit(req.session.userId, 'project.created', 'project', result.lastInsertRowid, { code, name });
    res.json({ success: true, message: 'Project created', project: { id: result.lastInsertRowid, code, name, is_active: 1, members: 0 } });
  });

  app.put('/backend/api/projects/:id', requireRole('admin', 'hr'), (req, res) => {
    const project = get('SELECT * FROM projects WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
    const name = req.body?.name !== undefined ? String(req.body.name).trim() : project.name;
    const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : project.is_active;
    if (!name) return res.status(400).json({ success: false, message: 'Name is required' });
    run('UPDATE projects SET name = ?, is_active = ? WHERE id = ?', [name, isActive, project.id]);
    audit(req.session.userId, 'project.updated', 'project', project.id, { before: project, after: { name, is_active: isActive } });
    res.json({ success: true, message: 'Project updated' });
  });

  app.get('/backend/api/projects/:id/members', requireRole('admin', 'hr'), (req, res) => {
    const project = get('SELECT id FROM projects WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
    const members = all(`
      SELECT u.id, u.employee_id, u.name
      FROM project_members m JOIN users u ON m.user_id = u.id
      WHERE m.project_id = ? ORDER BY u.name`, [project.id]);
    res.json({ success: true, members });
  });

  app.put('/backend/api/projects/:id/members', requireRole('admin', 'hr'), (req, res) => {
    const project = get('SELECT id FROM projects WHERE id = ?', [req.params.id]);
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
    const ids = Array.isArray(req.body?.user_ids) ? req.body.user_ids.map(Number).filter((n) => Number.isFinite(n)) : null;
    if (!ids) return res.status(400).json({ success: false, message: 'user_ids must be an array' });
    const now = new Date().toISOString();
    transaction(() => {
      run('DELETE FROM project_members WHERE project_id = ?', [project.id]);
      ids.forEach((userId) => {
        if (get('SELECT id FROM users WHERE id = ?', [userId])) {
          run('INSERT OR IGNORE INTO project_members (project_id, user_id, created_at) VALUES (?, ?, ?)', [project.id, userId, now]);
        }
      });
    });
    audit(req.session.userId, 'project.members_updated', 'project', project.id, { user_ids: ids });
    res.json({ success: true, message: 'Assignments saved', count: ids.length });
  });

  // ---------------- payslip PDF (same access rules as the JSON payslip)
  app.get('/backend/api/payroll/payslip.pdf', requireRole('admin', 'hr', 'manager', 'employee'), (req, res) => {
    const actor = me(req);
    const identifier = req.query.employee_id || actor.id;
    const target = get('SELECT id, employee_id, name, designation, branch_id, manager_id FROM users WHERE id = ? OR employee_id = ?', [identifier, identifier]);
    if (!target) return res.status(404).json({ success: false, message: 'Employee not found' });
    const isSelf = target.id === actor.id;
    const allowed = actor.role === 'admin'
      || isSelf
      || (actor.role === 'hr' && (!actor.branch_id || target.branch_id === actor.branch_id))
      || (actor.role === 'manager' && target.manager_id === actor.id);
    if (!allowed) return res.status(403).json({ success: false, message: 'Forbidden: outside your scope' });
    if (!isSelf && actor.role === 'employee') return res.status(403).json({ success: false, message: 'Forbidden' });

    const row = req.query.month
      ? get('SELECT * FROM payroll WHERE user_id = ? AND month = ?', [target.id, String(req.query.month)])
      : get('SELECT * FROM payroll WHERE user_id = ? ORDER BY month DESC LIMIT 1', [target.id]);
    if (!row) return res.status(404).json({ success: false, message: 'Payslip not generated yet for this employee' });

    const company = get("SELECT value FROM settings WHERE key = 'company_name'")?.value || 'Desk.in';
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="payslip-${target.employee_id}-${row.month}.pdf"`);
    doc.pipe(res);
    const inr = (value) => `INR ${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
    doc.fontSize(18).text(company, { align: 'left' });
    doc.fontSize(11).text(`Payslip for ${row.month}`);
    doc.moveDown();
    doc.fontSize(10).text(`Employee: ${target.name} (${target.employee_id})`);
    doc.text(`Designation: ${target.designation || '-'}`);
    doc.moveDown();
    const line = (label, value) => doc.text(`${label.padEnd(26, ' ')}${value}`);
    doc.font('Courier');
    line('Basic salary', inr(row.basic));
    line('HRA', inr(row.hra));
    line('Allowances', inr(row.allowances));
    line('Gross', inr(row.gross));
    doc.moveDown(0.5);
    line('Provident fund', `- ${inr(row.pf)}`);
    line('Tax', `- ${inr(row.tax)}`);
    line(`Unpaid leave (${row.unpaid_leave_days} d)`, `- ${inr(row.unpaid_deduction)}`);
    doc.moveDown(0.5);
    line('Net pay', inr(row.net_pay));
    doc.font('Helvetica');
    doc.moveDown();
    doc.fontSize(9).fillColor('#555').text(`Status: ${row.status}${row.paid_at ? ` (paid ${row.paid_at.slice(0, 10)})` : ''}`);
    doc.end();
  });

  // ---------------- task attachments
  const upload = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => { fs.mkdirSync(UPLOAD_DIR, { recursive: true }); cb(null, UPLOAD_DIR); },
      filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}${ALLOWED_UPLOADS[file.mimetype] || ''}`),
    }),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, cb) => {
      if (!ALLOWED_UPLOADS[file.mimetype]) return cb(new Error('File type not allowed'));
      cb(null, true);
    },
  });

  const canSeeTask = (actor, task) => {
    if (!task) return false;
    if (actor.role === 'admin') return true;
    if (task.assigned_to === actor.id || task.assigned_by === actor.id) return true;
    const assignee = get('SELECT manager_id, branch_id FROM users WHERE id = ?', [task.assigned_to]);
    if (actor.role === 'hr') return !actor.branch_id || assignee?.branch_id === actor.branch_id;
    if (actor.role === 'manager') return assignee?.manager_id === actor.id;
    return false;
  };

  app.post('/backend/api/tasks/:id/attachments', requireAuth, (req, res, next) => {
    const task = get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    const actor = me(req);
    if (!task || !canSeeTask(actor, task)) return res.status(404).json({ success: false, message: 'Task not found' });
    req.task = task;
    next();
  }, upload.single('file'), (err, req, res, next) => {
    if (err) {
      const message = err.code === 'LIMIT_FILE_SIZE' ? 'File must be 5 MB or smaller' : err.message || 'Upload failed';
      return res.status(400).json({ success: false, message, requestId: req.requestId });
    }
    next();
  }, (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, message: 'Choose a file to upload', requestId: req.requestId });
    const result = run(`INSERT INTO task_attachments (task_id, original_name, stored_name, mime, size, uploaded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`, [req.task.id, req.file.originalname.slice(0, 200), req.file.filename, req.file.mimetype, req.file.size, req.session.userId, new Date().toISOString()]);
    audit(req.session.userId, 'task.attachment_added', 'task', req.task.id, { file: req.file.originalname });
    res.json({ success: true, message: 'File attached', attachment: { id: result.lastInsertRowid, original_name: req.file.originalname, size: req.file.size } });
  });

  app.get('/backend/api/tasks/:id/attachments', requireAuth, (req, res) => {
    const task = get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    if (!task || !canSeeTask(me(req), task)) return res.status(404).json({ success: false, message: 'Task not found' });
    res.json({ success: true, attachments: all('SELECT id, original_name, mime, size, created_at FROM task_attachments WHERE task_id = ? ORDER BY id', [task.id]) });
  });

  app.get('/backend/api/attachments/:id', requireAuth, (req, res) => {
    const row = get('SELECT a.*, t.assigned_to, t.assigned_by FROM task_attachments a JOIN tasks t ON a.task_id = t.id WHERE a.id = ?', [req.params.id]);
    if (!row || !canSeeTask(me(req), { id: row.task_id, assigned_to: row.assigned_to, assigned_by: row.assigned_by })) {
      return res.status(404).json({ success: false, message: 'Attachment not found' });
    }
    const file = path.join(UPLOAD_DIR, path.basename(row.stored_name));
    if (!fs.existsSync(file)) return res.status(404).json({ success: false, message: 'File is missing on the server' });
    res.download(file, row.original_name);
  });

  // ---------------- task comments (threaded on the task, scoped like attachments)
  app.get('/backend/api/tasks/:id/comments', requireAuth, (req, res) => {
    const task = get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    if (!task || !canSeeTask(me(req), task)) return res.status(404).json({ success: false, message: 'Task not found' });
    const comments = all(`
      SELECT c.id, c.body, c.created_at, c.author_id, u.name AS author_name, u.role AS author_role
      FROM task_comments c JOIN users u ON c.author_id = u.id
      WHERE c.task_id = ? ORDER BY c.id`, [task.id]);
    res.json({ success: true, comments });
  });

  app.post('/backend/api/tasks/:id/comments', requireAuth, validate(S.taskComment), (req, res) => {
    const task = get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    if (!task || !canSeeTask(me(req), task)) return res.status(404).json({ success: false, message: 'Task not found' });
    const now = new Date().toISOString();
    const result = run('INSERT INTO task_comments (task_id, author_id, body, created_at) VALUES (?, ?, ?, ?)', [
      task.id, req.session.userId, req.body.body.trim(), now,
    ]);
    const author = get('SELECT name, role FROM users WHERE id = ?', [req.session.userId]);
    if (task.assigned_to !== req.session.userId) {
      notify(task.assigned_to, 'task', 'New task comment', `${author.name} commented on "${task.title}".`, null);
    }
    if (task.assigned_by !== req.session.userId) {
      notify(task.assigned_by, 'task', 'New task comment', `${author.name} commented on "${task.title}".`, null);
    }
    audit(req.session.userId, 'task.commented', 'task', task.id, { comment_id: result.lastInsertRowid });
    res.json({ success: true, comment: { id: result.lastInsertRowid, body: req.body.body.trim(), created_at: now, author_id: req.session.userId, author_name: author.name, author_role: author.role } });
  });

  // ---------------- real-time notifications (server-sent events)
  app.get('/backend/api/notifications/stream', requireAuth, (req, res) => {
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.flushHeaders();
    res.write('retry: 5000\n\n');
    const userId = req.session.userId;
    realtime.subscribe(userId, res);
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => {
      clearInterval(heartbeat);
      realtime.unsubscribe(userId, res);
    });
  });

  // ---------------- personal data export (governance)
  app.get('/backend/api/me/export', requireAuth, (req, res) => {
    const id = req.session.userId;
    const profile = get('SELECT id, employee_id, name, email, phone, role, designation, joining_date, status FROM users WHERE id = ?', [id]);
    res.set('Content-Disposition', `attachment; filename="my-data-${profile.employee_id}.json"`);
    res.json({
      exported_at: new Date().toISOString(),
      profile,
      time_logs: all('SELECT date, clock_in, clock_out, duration_minutes FROM time_logs WHERE user_id = ? ORDER BY id', [id]),
      leave_requests: all('SELECT leave_type, from_date, to_date, days, status, reason FROM leave_requests WHERE employee_id = ? ORDER BY id', [id]),
      regularizations: all('SELECT attendance_date, requested_check_in, requested_check_out, reason, status FROM regularizations WHERE user_id = ? ORDER BY id', [id]),
      payroll: all('SELECT month, gross, net_pay, status FROM payroll WHERE user_id = ? ORDER BY month', [id]),
    });
  });

  // ---------------- chat
  const channelFor = (id, userId) => get(`
    SELECT c.* FROM chat_channels c JOIN chat_members m ON m.channel_id = c.id
    WHERE c.id = ? AND m.user_id = ?`, [id, userId]);

  app.get('/backend/api/chat/contacts', requireAuth, (req, res) => {
    const actor = me(req);
    const people = all('SELECT id, employee_id, name, role, manager_id, branch_id, is_active FROM users WHERE is_active = 1 AND id != ? ORDER BY name', [actor.id]);
    const visible = people.filter((person) => canChat(actor, person)).map((person) => ({ id: person.id, employee_id: person.employee_id, name: person.name, role: person.role }));
    res.json({ success: true, contacts: visible });
  });

  app.get('/backend/api/chat/channels', requireAuth, (req, res) => {
    const userId = req.session.userId;
    const company = get("SELECT id FROM chat_channels WHERE kind = 'org'");
    if (company) run('INSERT OR IGNORE INTO chat_members (channel_id, user_id, joined_at) VALUES (?, ?, ?)', [company.id, userId, new Date().toISOString()]);
    const rows = all(`
      SELECT c.id, c.kind, c.name, c.direct_key, m.last_read_id,
        (SELECT body FROM chat_messages x WHERE x.channel_id = c.id ORDER BY x.id DESC LIMIT 1) AS last_body,
        (SELECT created_at FROM chat_messages x WHERE x.channel_id = c.id ORDER BY x.id DESC LIMIT 1) AS last_at,
        (SELECT COUNT(*) FROM chat_messages x WHERE x.channel_id = c.id AND x.id > m.last_read_id AND x.sender_id != ?) AS unread
      FROM chat_channels c JOIN chat_members m ON m.channel_id = c.id
      WHERE m.user_id = ?
      ORDER BY last_at DESC, c.id DESC`, [userId, userId]);
    const channels = rows.map((row) => {
      let title = row.name;
      if (row.kind === 'direct') {
        const otherId = row.direct_key.split(':').map(Number).find((id) => id !== userId);
        title = get('SELECT name FROM users WHERE id = ?', [otherId])?.name || 'Direct message';
      }
      return { id: row.id, kind: row.kind, title, last_message: row.last_body, last_at: row.last_at, unread: row.unread };
    });
    res.json({ success: true, channels });
  });

  app.post('/backend/api/chat/direct', requireAuth, validate(S.chatDirect), (req, res) => {
    const actor = me(req);
    const target = get('SELECT id, role, manager_id, branch_id, is_active FROM users WHERE id = ?', [req.body.user_id]);
    if (!canChat(actor, target)) return res.status(403).json({ success: false, message: 'You cannot start a conversation with this person' });
    const key = directKey(actor.id, target.id);
    const now = new Date().toISOString();
    run('INSERT OR IGNORE INTO chat_channels (kind, direct_key, created_by, created_at) VALUES (?, ?, ?, ?)', ['direct', key, actor.id, now]);
    const channel = get('SELECT id FROM chat_channels WHERE direct_key = ?', [key]);
    run('INSERT OR IGNORE INTO chat_members (channel_id, user_id, joined_at) VALUES (?, ?, ?)', [channel.id, actor.id, now]);
    run('INSERT OR IGNORE INTO chat_members (channel_id, user_id, joined_at) VALUES (?, ?, ?)', [channel.id, target.id, now]);
    res.json({ success: true, channel_id: channel.id });
  });

  app.post('/backend/api/chat/groups', requireRole('admin', 'hr', 'manager'), validate(S.chatGroup), (req, res) => {
    const actor = me(req);
    const members = [...new Set([actor.id, ...req.body.member_ids.map(Number)])];
    const valid = members.filter((id) => id === actor.id || canChat(actor, get('SELECT id, role, manager_id, branch_id, is_active FROM users WHERE id = ?', [id])));
    const now = new Date().toISOString();
    const result = run("INSERT INTO chat_channels (kind, name, created_by, created_at) VALUES ('group', ?, ?, ?)", [req.body.name.trim(), actor.id, now]);
    valid.forEach((id) => run('INSERT OR IGNORE INTO chat_members (channel_id, user_id, joined_at) VALUES (?, ?, ?)', [result.lastInsertRowid, id, now]));
    audit(actor.id, 'chat.group_created', 'chat_channel', result.lastInsertRowid, { name: req.body.name, members: valid.length });
    res.json({ success: true, channel_id: result.lastInsertRowid, members: valid.length });
  });

  app.get('/backend/api/chat/channels/:id/messages', requireAuth, (req, res) => {
    const channel = channelFor(req.params.id, req.session.userId);
    if (!channel) return res.status(404).json({ success: false, message: 'Conversation not found' });
    const after = Number(req.query.after) || 0;
    const messages = all(`
      SELECT m.id, m.body, m.created_at, m.sender_id, u.name AS sender_name
      FROM chat_messages m JOIN users u ON m.sender_id = u.id
      WHERE m.channel_id = ? AND m.id > ? ORDER BY m.id LIMIT 100`, [channel.id, after]);
    res.json({ success: true, messages });
  });

  app.post('/backend/api/chat/channels/:id/messages', requireAuth, validate(S.chatMessage), (req, res) => {
    const userId = req.session.userId;
    const channel = channelFor(req.params.id, userId);
    if (!channel) return res.status(404).json({ success: false, message: 'Conversation not found' });
    const now = new Date().toISOString();
    const result = run('INSERT INTO chat_messages (channel_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)', [channel.id, userId, req.body.body.trim(), now]);
    run('UPDATE chat_members SET last_read_id = ? WHERE channel_id = ? AND user_id = ?', [result.lastInsertRowid, channel.id, userId]);
    const sender = get('SELECT name FROM users WHERE id = ?', [userId]);
    all('SELECT user_id FROM chat_members WHERE channel_id = ? AND user_id != ?', [channel.id, userId]).forEach((member) => {
      realtime.publish(member.user_id, 'chat', { channel_id: channel.id, from: sender.name });
    });
    res.json({ success: true, message: { id: result.lastInsertRowid, body: req.body.body.trim(), created_at: now, sender_id: userId, sender_name: sender.name } });
  });

  app.post('/backend/api/chat/channels/:id/read', requireAuth, (req, res) => {
    const channel = channelFor(req.params.id, req.session.userId);
    if (!channel) return res.status(404).json({ success: false, message: 'Conversation not found' });
    const latest = get('SELECT COALESCE(MAX(id), 0) AS id FROM chat_messages WHERE channel_id = ?', [channel.id]).id;
    run('UPDATE chat_members SET last_read_id = ? WHERE channel_id = ? AND user_id = ?', [latest, channel.id, req.session.userId]);
    res.json({ success: true });
  });

  // ---------------- recruitment (admin/hr)
  app.get('/backend/api/recruitment/jobs', requireRole('admin', 'hr'), (req, res) => {
    const jobs = all(`
      SELECT j.id, j.title, j.status, j.created_at, d.name AS department,
        (SELECT COUNT(*) FROM candidates c WHERE c.job_id = j.id) AS candidates,
        (SELECT COUNT(*) FROM candidates c WHERE c.job_id = j.id AND c.stage = 'hired') AS hired
      FROM jobs j LEFT JOIN departments d ON j.department_id = d.id ORDER BY j.id DESC`);
    res.json({ success: true, jobs });
  });

  app.post('/backend/api/recruitment/jobs', requireRole('admin', 'hr'), validate(S.job), (req, res) => {
    const result = run('INSERT INTO jobs (title, department_id, status, created_by, created_at) VALUES (?, ?, ?, ?, ?)', [
      req.body.title.trim(), req.body.department_id || null, 'open', req.session.userId, new Date().toISOString(),
    ]);
    audit(req.session.userId, 'job.created', 'job', result.lastInsertRowid, { title: req.body.title });
    res.json({ success: true, message: 'Job opening created', job_id: result.lastInsertRowid });
  });

  app.post('/backend/api/recruitment/jobs/:id/status', requireRole('admin', 'hr'), validate(S.jobStatus), (req, res) => {
    const job = get('SELECT id FROM jobs WHERE id = ?', [req.params.id]);
    if (!job) return res.status(404).json({ success: false, message: 'Job not found' });
    run('UPDATE jobs SET status = ? WHERE id = ?', [req.body.status, job.id]);
    audit(req.session.userId, 'job.status', 'job', job.id, { status: req.body.status });
    res.json({ success: true, message: `Job marked ${req.body.status}` });
  });

  app.get('/backend/api/recruitment/candidates', requireRole('admin', 'hr'), (req, res) => {
    const params = [];
    let where = '1 = 1';
    if (req.query.job_id) { where += ' AND c.job_id = ?'; params.push(req.query.job_id); }
    const candidates = all(`
      SELECT c.id, c.job_id, c.name, c.email, c.stage, c.notes, c.employee_id, c.created_at, j.title AS job_title
      FROM candidates c JOIN jobs j ON c.job_id = j.id WHERE ${where} ORDER BY c.id DESC`, params);
    res.json({ success: true, candidates });
  });

  app.post('/backend/api/recruitment/candidates', requireRole('admin', 'hr'), validate(S.candidate), (req, res) => {
    const job = get('SELECT id, status FROM jobs WHERE id = ?', [req.body.job_id]);
    if (!job) return res.status(400).json({ success: false, message: 'Select an existing job opening' });
    if (job.status !== 'open') return res.status(409).json({ success: false, message: 'This job is no longer open' });
    const now = new Date().toISOString();
    const result = run('INSERT INTO candidates (job_id, name, email, stage, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
      job.id, req.body.name.trim(), req.body.email || null, 'applied', req.body.notes || null, now, now,
    ]);
    res.json({ success: true, candidate_id: result.lastInsertRowid });
  });

  app.post('/backend/api/recruitment/candidates/:id/stage', requireRole('admin', 'hr'), validate(S.candidateStage), (req, res) => {
    const candidate = get('SELECT * FROM candidates WHERE id = ?', [req.params.id]);
    if (!candidate) return res.status(404).json({ success: false, message: 'Candidate not found' });
    if (candidate.stage === 'hired') return res.status(409).json({ success: false, message: 'Hired candidates cannot change stage' });
    if (req.body.stage === 'hired') return res.status(400).json({ success: false, message: 'Use the hire action to convert a candidate into an employee' });
    run('UPDATE candidates SET stage = ?, updated_at = ? WHERE id = ?', [req.body.stage, new Date().toISOString(), candidate.id]);
    audit(req.session.userId, 'candidate.stage', 'candidate', candidate.id, { stage: req.body.stage });
    res.json({ success: true, message: `Moved to ${req.body.stage}` });
  });

  app.post('/backend/api/recruitment/candidates/:id/hire', requireRole('admin', 'hr'), (req, res) => {
    const candidate = get('SELECT c.*, j.department_id, j.title FROM candidates c JOIN jobs j ON c.job_id = j.id WHERE c.id = ?', [req.params.id]);
    if (!candidate) return res.status(404).json({ success: false, message: 'Candidate not found' });
    if (candidate.stage === 'hired') return res.status(409).json({ success: false, message: 'Already hired' });
    if (!candidate.email) return res.status(400).json({ success: false, message: 'Add an email address before hiring' });
    if (get('SELECT id FROM users WHERE email = ? COLLATE NOCASE', [candidate.email])) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists' });
    }
    const actor = me(req);
    const branchId = actor.branch_id || null;
    const employeeCode = ctx.nextEmployeeCode('employee');
    const temporaryPassword = `Temp@${Math.floor(100000 + Math.random() * 900000)}`;
    const now = new Date().toISOString();
    const created = transaction(() => {
      const user = run(`INSERT INTO users (employee_id, name, email, password_hash, role, department_id, designation, branch_id, leave_balance, status, is_active, must_change_password, joining_date)
        VALUES (?, ?, ?, ?, 'employee', ?, ?, ?, 12, 'active', 1, 1, ?)`, [
        employeeCode, candidate.name, candidate.email.toLowerCase(), ctx.bcrypt.hashSync(temporaryPassword, 10),
        candidate.department_id || null, candidate.title, branchId, now.slice(0, 10),
      ]);
      ctx.seedEmployeeDefaults(user.lastInsertRowid);
      run("UPDATE candidates SET stage = 'hired', employee_id = ?, updated_at = ? WHERE id = ?", [user.lastInsertRowid, now, candidate.id]);
      audit(req.session.userId, 'candidate.hired', 'candidate', candidate.id, { employee_id: employeeCode });
      return user.lastInsertRowid;
    });
    ctx.notify(created, 'account', 'Welcome to Desk.in', 'Your account has been created. Sign in with the temporary password from HR and change it.', null);
    res.json({ success: true, message: `${candidate.name} hired as ${employeeCode}`, employee_id: employeeCode, temporary_password: temporaryPassword });
  });

  // ---------------- attendance correction by admin/HR (audited)
  app.post('/backend/api/attendance/edit', requireRole('admin', 'hr'), validate(S.attendanceEdit), (req, res) => {
    const actor = me(req);
    const target = get('SELECT id, employee_id, branch_id FROM users WHERE id = ? OR employee_id = ?', [req.body.employee_id, req.body.employee_id]);
    if (!target) return res.status(404).json({ success: false, message: 'Employee not found' });
    if (actor.role === 'hr' && actor.branch_id && target.branch_id !== actor.branch_id) {
      return res.status(403).json({ success: false, message: 'Forbidden: outside your branch' });
    }
    const before = get('SELECT status, check_in, check_out, hours FROM attendance WHERE employee_id = ? AND date = ?', [target.id, req.body.date]) || null;
    const checkIn = req.body.check_in || null;
    const checkOut = req.body.check_out || null;
    const hours = checkIn && checkOut ? Math.max(0, Math.round(((Number(checkOut.slice(0, 2)) * 60 + Number(checkOut.slice(3, 5))) - (Number(checkIn.slice(0, 2)) * 60 + Number(checkIn.slice(3, 5)))) / 6) / 10) : 0;
    run(`INSERT INTO attendance (employee_id, date, check_in, check_out, status, hours, late_minutes, notes, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
      ON CONFLICT(employee_id, date) DO UPDATE SET check_in = excluded.check_in, check_out = excluded.check_out,
        status = excluded.status, hours = excluded.hours, notes = excluded.notes, updated_at = excluded.updated_at`,
      [target.id, req.body.date, checkIn, checkOut, req.body.status, hours, `Edited: ${req.body.reason}`, new Date().toISOString()]);
    audit(actor.id, 'attendance.edited', 'attendance', `${target.employee_id}:${req.body.date}`, { before, after: { status: req.body.status, check_in: checkIn, check_out: checkOut }, reason: req.body.reason });
    res.json({ success: true, message: 'Attendance corrected and recorded in the audit log' });
  });

  // ---------------- leave type configuration and entitlements (admin/HR)
  app.get('/backend/api/leave/admin/types', requireRole('admin', 'hr'), (req, res) => {
    res.json({ success: true, types: all('SELECT id, name, days_per_year, is_paid FROM leave_types ORDER BY id') });
  });

  app.put('/backend/api/leave/admin/types/:id', requireRole('admin', 'hr'), validate(S.leaveTypeUpdate), (req, res) => {
    const type = get('SELECT * FROM leave_types WHERE id = ?', [req.params.id]);
    if (!type) return res.status(404).json({ success: false, message: 'Leave type not found' });
    run('UPDATE leave_types SET name = ?, days_per_year = ?, is_paid = ? WHERE id = ?', [
      req.body.name.trim(), req.body.days_per_year, req.body.is_paid ? 1 : 0, type.id,
    ]);
    audit(req.session.userId, 'leave_type.updated', 'leave_type', type.id, { before: type, after: req.body });
    res.json({ success: true, message: 'Leave type updated' });
  });

  // Applies an entitlement to every active employee in scope for a year. Used rows are preserved; only `entitled` changes.
  app.post('/backend/api/leave/admin/entitlements', requireRole('admin', 'hr'), validate(S.leaveEntitlement), (req, res) => {
    const actor = me(req);
    const type = get('SELECT * FROM leave_types WHERE id = ?', [req.body.leave_type_id]);
    if (!type) return res.status(404).json({ success: false, message: 'Leave type not found' });
    const scope = req.session.role === 'hr' && actor.branch_id
      ? { sql: 'u.branch_id = ?', params: [actor.branch_id] }
      : { sql: '1 = 1', params: [] };
    const users = all(`SELECT u.id FROM users u WHERE u.is_active = 1 AND ${scope.sql}`, scope.params);
    transaction(() => {
      users.forEach((user) => {
        run(`INSERT INTO leave_balances (user_id, leave_type_id, year, entitled, used) VALUES (?, ?, ?, ?, 0)
             ON CONFLICT(user_id, leave_type_id, year) DO UPDATE SET entitled = excluded.entitled`,
          [user.id, type.id, req.body.year, req.body.days]);
      });
      audit(actor.id, 'leave_entitlement.updated', 'leave_type', type.id, { year: req.body.year, days: req.body.days, employees: users.length });
    });
    res.json({ success: true, message: `Entitlement ${req.body.days} applied to ${users.length} employee${users.length === 1 ? '' : 's'}`, employees: users.length });
  });

  // ---------------- branches and batches (admin)
  app.get('/backend/api/admin/branches', requireRole('admin'), (req, res) => {
    const branches = all(`SELECT b.id, b.name, b.country, b.timezone,
        (SELECT COUNT(*) FROM users u WHERE u.branch_id = b.id AND u.is_active = 1) AS employees
      FROM branches b ORDER BY b.name`);
    const batches = all(`SELECT eb.id, eb.name, eb.start_date, b.name AS branch,
        (SELECT COUNT(*) FROM users u WHERE u.batch_id = eb.id) AS employees
      FROM employee_batches eb LEFT JOIN branches b ON eb.branch_id = b.id ORDER BY eb.name`);
    res.json({ success: true, branches, batches });
  });

  app.post('/backend/api/admin/branches', requireRole('admin'), validate(S.branch), (req, res) => {
    if (get('SELECT id FROM branches WHERE name = ? COLLATE NOCASE', [req.body.name.trim()])) {
      return res.status(409).json({ success: false, message: 'A branch with this name already exists' });
    }
    const result = run('INSERT INTO branches (name, country, timezone) VALUES (?, ?, ?)', [req.body.name.trim(), req.body.country || '', req.body.timezone || '']);
    audit(req.session.userId, 'branch.created', 'branch', result.lastInsertRowid, { name: req.body.name });
    res.json({ success: true, message: 'Branch created' });
  });

  app.post('/backend/api/admin/batches', requireRole('admin'), validate(S.batch), (req, res) => {
    const branch = get('SELECT id FROM branches WHERE id = ?', [req.body.branch_id]);
    if (!branch) return res.status(400).json({ success: false, message: 'Select an existing branch' });
    const result = run('INSERT INTO employee_batches (name, branch_id, manager_id, start_date, description) VALUES (?, ?, ?, ?, ?)', [
      req.body.name.trim(), branch.id, req.body.manager_id || null, req.body.start_date || null, req.body.description || '',
    ]);
    audit(req.session.userId, 'batch.created', 'batch', result.lastInsertRowid, { name: req.body.name });
    res.json({ success: true, message: 'Batch created' });
  });

  app.post('/backend/api/admin/users/:id/organisation', requireRole('admin'), validate(S.userOrganisation), (req, res) => {
    const user = get('SELECT id, employee_id, branch_id, batch_id FROM users WHERE id = ?', [req.params.id]);
    if (!user) return res.status(404).json({ success: false, message: 'Employee not found' });
    if (req.body.branch_id && !get('SELECT id FROM branches WHERE id = ?', [req.body.branch_id])) {
      return res.status(400).json({ success: false, message: 'Branch not found' });
    }
    if (req.body.batch_id && !get('SELECT id FROM employee_batches WHERE id = ?', [req.body.batch_id])) {
      return res.status(400).json({ success: false, message: 'Batch not found' });
    }
    run('UPDATE users SET branch_id = ?, batch_id = ? WHERE id = ?', [req.body.branch_id || null, req.body.batch_id || null, user.id]);
    audit(req.session.userId, 'employee.organisation_changed', 'user', user.id, { before: { branch_id: user.branch_id, batch_id: user.batch_id }, after: req.body });
    res.json({ success: true, message: 'Assignment updated' });
  });

  // ---------------- org options and permission matrix for admin screens
  app.get('/backend/api/org/options', requireRole('admin', 'hr'), (req, res) => {
    res.json({
      success: true,
      branches: all('SELECT id, name FROM branches ORDER BY name'),
      batches: all('SELECT id, name, branch_id FROM employee_batches ORDER BY name'),
      managers: all("SELECT id, name, employee_id FROM users WHERE role IN ('manager','admin') AND is_active = 1 ORDER BY name"),
    });
  });

  app.get('/backend/api/admin/permissions', requireRole('admin'), (req, res) => {
    res.json({ success: true, modules: MODULES });
  });

  // ---------------- privacy: export is GET /me/export; deletion is a recorded request reviewed by an admin.
  app.post('/backend/api/me/delete-request', requireAuth, (req, res) => {
    const actor = me(req);
    const reason = String(req.body?.reason || '').slice(0, 500);
    audit(actor.id, 'privacy.delete_requested', 'user', actor.id, { reason });
    all("SELECT id FROM users WHERE role = 'admin' AND is_active = 1").forEach((admin) => {
      notify(admin.id, 'privacy', 'Account deletion requested', `Employee ${req.session.employeeId} requested account deletion. Review under Audit log.`, null);
    });
    res.json({ success: true, message: 'Deletion request recorded. An administrator will review it.' });
  });

  // ---------------- DB-level guard so callers can't forget the transaction
  return { audit };
}

module.exports = { register, createSchema, migrateLegacyChat, canChat, modulesFor, MODULES, ALLOWED_UPLOADS };
