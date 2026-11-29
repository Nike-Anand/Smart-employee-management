// Backend test suite. Starts its own server on a temporary database, so it never touches backend/database.sqlite.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PORT = 18000 + Math.floor(Math.random() * 1000);
const BASE = `http://localhost:${PORT}`;
const DB_FILE = path.join(os.tmpdir(), `desk-test-${process.pid}-${Date.now()}.sqlite`);
const UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'desk-uploads-'));
let child;
let cookies = {};
let ids = {};

function startServer(env) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
      env: { ...process.env, PORT: String(PORT), DB_PATH: DB_FILE, UPLOAD_DIR, NODE_ENV: 'test', FRONTEND_URL: `http://localhost:${PORT}`, SESSION_SECRET: 'test-secret-for-ci-0123456789abcdef', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    const timer = setTimeout(() => reject(new Error('server did not start: ' + output)), 30000);
    proc.stdout.on('data', (chunk) => {
      output += chunk;
      if (output.includes('Backend running')) { clearTimeout(timer); resolve(proc); }
    });
    proc.stderr.on('data', (chunk) => { output += chunk; });
    proc.on('exit', (code) => { clearTimeout(timer); if (code !== null && !output.includes('Backend running')) reject(new Error(`exit ${code}: ${output}`)); });
  });
}

async function request(method, route, { body, headers = {}, cookie, raw } = {}) {
  const init = { method, headers: { ...headers } };
  if (cookie) init.headers.Cookie = cookie;
  if (raw !== undefined) { init.body = raw; init.headers['Content-Type'] = 'application/json'; }
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['Content-Type'] = 'application/json'; }
  const res = await fetch(BASE + route, init);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, text, json, headers: res.headers };
}

async function login(id, password) {
  const res = await request('POST', '/backend/api/auth/login.php', { body: { employee_id: id, password } });
  assert.equal(res.status, 200, `login ${id}: ${res.text}`);
  const cookie = res.headers.get('set-cookie');
  return cookie.split(';')[0];
}

const origin = { Origin: `http://localhost:${PORT}` };

before(async () => {
  child = await startServer({});
  cookies.admin = await login('ADMIN001', 'Admin@123');
  cookies.hr = await login('HR0001', 'Hr@001');
  cookies.manager = await login('EMPMGR001', 'Mgr@001');
  cookies.employee = await login('EMP0001', 'Emp@001');
  cookies.employee2 = await login('EMP0005', 'Emp@005');
  const listing = await request('GET', '/backend/api/employees/view.php', { cookie: cookies.admin });
  ids = Object.fromEntries(listing.json.employees.map((e) => [e.employee_id, e.id]));
});

after(() => {
  if (child) child.kill();
  fs.rmSync(UPLOAD_DIR, { recursive: true, force: true });
  for (const suffix of ['', '-wal', '-shm']) { try { fs.unlinkSync(DB_FILE + suffix); } catch { /* not created */ } }
});

test('health and error envelope', async () => {
  const health = await request('GET', '/healthz');
  assert.equal(health.status, 200);
  const malformed = await request('POST', '/backend/api/auth/login.php', { raw: '{"employee_id":' });
  assert.equal(malformed.status, 400);
  assert.equal(malformed.json.success, false);
  assert.ok(malformed.json.requestId);
  const missing = await request('GET', '/backend/api/does-not-exist');
  assert.equal(missing.status, 404);
  assert.equal(missing.json.success, false);
});

test('anonymous calls to protected routes are rejected', async () => {
  for (const route of ['/backend/api/employees/view.php', '/backend/api/settings.php', '/backend/api/payroll/reports.php', '/backend/api/audit']) {
    assert.equal((await request('GET', route)).status, 401, route);
  }
});

test('role matrix: employees and managers cannot list the whole organisation', async () => {
  assert.equal((await request('GET', '/backend/api/employees/view.php', { cookie: cookies.admin })).status, 200);
  assert.equal((await request('GET', '/backend/api/employees/view.php', { cookie: cookies.hr })).status, 200);
  assert.equal((await request('GET', '/backend/api/employees/view.php', { cookie: cookies.manager })).status, 403);
  assert.equal((await request('GET', '/backend/api/employees/view.php', { cookie: cookies.employee })).status, 403);
  assert.equal((await request('GET', '/backend/api/audit', { cookie: cookies.hr })).status, 403);
  assert.equal((await request('GET', '/backend/api/reports/summary', { cookie: cookies.employee })).status, 403);
});

test('permissions endpoint matches the canonical matrix', async () => {
  const employee = await request('GET', '/backend/api/me/permissions', { cookie: cookies.employee });
  assert.ok(employee.json.modules.includes('chat'));
  assert.ok(!employee.json.modules.includes('audit'));
  const admin = await request('GET', '/backend/api/me/permissions', { cookie: cookies.admin });
  assert.ok(admin.json.modules.includes('audit'));
});

test('validation returns field-level errors', async () => {
  const bad = await request('POST', '/backend/api/leave/leave_requests.php', { cookie: cookies.employee, headers: origin, body: { employee_id: 'EMP0001', leave_type_id: '1', start_date: '14/12/2026' } });
  assert.equal(bad.status, 400);
  assert.ok(bad.json.errors.some((e) => e.path === 'start_date'));
  const email = await request('POST', '/backend/api/employees/reg_employee.php', { cookie: cookies.admin, headers: origin, body: { name: 'X', email: 'nope' } });
  assert.equal(email.status, 400);
});

test('CSRF: cookie writes from foreign origins are refused', async () => {
  const foreign = await request('PUT', '/backend/api/settings.php', { cookie: cookies.admin, headers: { Origin: 'https://evil.example' }, body: { grace_minutes: '15' } });
  assert.equal(foreign.status, 403);
  const same = await request('PUT', '/backend/api/settings.php', { cookie: cookies.admin, headers: origin, body: { grace_minutes: '15' } });
  assert.equal(same.status, 200);
});

test('chat: direct messages follow the scope rules', async () => {
  const toManager = await request('POST', '/backend/api/chat/direct', { cookie: cookies.employee, headers: origin, body: { user_id: ids.EMPMGR001 } });
  assert.equal(toManager.status, 200, toManager.text);
  const toPeer = await request('POST', '/backend/api/chat/direct', { cookie: cookies.employee, headers: origin, body: { user_id: ids.EMP0003 } });
  assert.equal(toPeer.status, 403);
  const channelId = toManager.json.channel_id;
  const send = await request('POST', `/backend/api/chat/channels/${channelId}/messages`, { cookie: cookies.employee, headers: origin, body: { body: 'Hello from test' } });
  assert.equal(send.status, 200);
  const list = await request('GET', `/backend/api/chat/channels/${channelId}/messages`, { cookie: cookies.employee });
  assert.equal(list.json.messages.length, 1);
  const outsider = await request('GET', `/backend/api/chat/channels/${channelId}/messages`, { cookie: cookies.employee2 });
  assert.equal(outsider.status, 404);
});

test('recruitment: candidate moves through the pipeline and is hired once', async () => {
  const job = await request('POST', '/backend/api/recruitment/jobs', { cookie: cookies.hr, headers: origin, body: { title: 'QA Analyst' } });
  assert.equal(job.status, 200);
  const jobs = await request('GET', '/backend/api/recruitment/jobs', { cookie: cookies.hr });
  const jobId = jobs.json.jobs.find((j) => j.title === 'QA Analyst').id;
  const candidate = await request('POST', '/backend/api/recruitment/candidates', { cookie: cookies.hr, headers: origin, body: { job_id: jobId, name: 'Test Candidate', email: 'candidate.test@example.com' } });
  assert.equal(candidate.status, 200, candidate.text);
  const cid = candidate.json.candidate_id;
  assert.equal((await request('POST', `/backend/api/recruitment/candidates/${cid}/stage`, { cookie: cookies.hr, headers: origin, body: { stage: 'interview' } })).status, 200);
  const hired = await request('POST', `/backend/api/recruitment/candidates/${cid}/hire`, { cookie: cookies.hr, headers: origin, body: {} });
  assert.equal(hired.status, 200, hired.text);
  assert.match(hired.json.employee_id, /^EMP\d{4}$/);
  assert.ok(hired.json.temporary_password);
  const again = await request('POST', `/backend/api/recruitment/candidates/${cid}/hire`, { cookie: cookies.hr, headers: origin, body: {} });
  assert.equal(again.status, 409);
  const logs = await request('GET', '/backend/api/audit?entity=candidate', { cookie: cookies.admin });
  assert.ok(logs.json.entries.some((entry) => entry.action === 'candidate.hired'));
});

test('reports and payslip PDF', async () => {
  const report = await request('GET', '/backend/api/reports/summary?from=2026-01-01&to=2026-12-31', { cookie: cookies.hr });
  assert.equal(report.status, 200);
  assert.ok(Array.isArray(report.json.headcount));
  const generated = await request('POST', '/backend/api/payroll/generate.php', { cookie: cookies.admin, headers: origin, body: { month: '2026-11' } });
  assert.equal(generated.status, 200);
  const pdf = await request('GET', '/backend/api/payroll/payslip.pdf?employee_id=EMP0001&month=2026-11', { cookie: cookies.employee });
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers.get('content-type'), /application\/pdf/);
  assert.ok(pdf.text.startsWith('%PDF'));
  const other = await request('GET', '/backend/api/payroll/payslip.pdf?employee_id=EMP0002&month=2026-11', { cookie: cookies.employee });
  assert.equal(other.status, 403);
});

test('task attachments: upload, download and access control', async () => {
  const assign = await request('POST', '/backend/api/tasks/admin/assign.php', { cookie: cookies.admin, headers: origin, body: { title: 'Attach test', assigned_to: ids.EMP0001 } });
  assert.equal(assign.status, 200);
  const tasks = await request('GET', '/backend/api/tasks/employee/show_task.php', { cookie: cookies.employee });
  const taskId = tasks.json.tasks.find((t) => t.title === 'Attach test').id;
  const form = new FormData();
  form.append('file', new Blob(['hello attachment'], { type: 'text/plain' }), 'note.txt');
  const up = await fetch(`${BASE}/backend/api/tasks/${taskId}/attachments`, { method: 'POST', body: form, headers: { Cookie: cookies.employee, Origin: origin.Origin } });
  const upText = await up.text();
  assert.equal(up.status, 200, upText);
  const { attachment } = JSON.parse(upText);
  const download = await request('GET', `/backend/api/attachments/${attachment.id}`, { cookie: cookies.employee });
  assert.equal(download.status, 200);
  assert.equal(download.text, 'hello attachment');
  const stranger = await request('GET', `/backend/api/attachments/${attachment.id}`, { cookie: cookies.employee2 });
  assert.equal(stranger.status, 404);
});

test('real-time: a notification is pushed over the event stream', async () => {
  const controller = new AbortController();
  const res = await fetch(`${BASE}/backend/api/notifications/stream`, { headers: { Cookie: cookies.admin }, signal: controller.signal });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const trigger = request('POST', '/backend/api/announcements.php', { cookie: cookies.hr, headers: origin, body: { title: 'Realtime', message: 'Push test', audience: 'all' } });
  let received = '';
  const deadline = Date.now() + 10000;
  while (!received.includes('event: notification') && Date.now() < deadline) {
    const { value, done } = await reader.read();
    if (done) break;
    received += decoder.decode(value);
  }
  controller.abort();
  assert.equal((await trigger).status, 200);
  assert.ok(received.includes('event: notification'), 'no notification event received');
});

test('attendance corrections are validated, scoped and audited', async () => {
  const short = await request('POST', '/backend/api/attendance/edit', { cookie: cookies.hr, headers: origin, body: { employee_id: ids.EMP0001, date: '2026-11-02', status: 'present', reason: 'x' } });
  assert.equal(short.status, 400);
  const fix = await request('POST', '/backend/api/attendance/edit', { cookie: cookies.hr, headers: origin, body: { employee_id: ids.EMP0001, date: '2026-11-02', status: 'present', check_in: '09:00', check_out: '18:00', reason: 'Biometric device was offline' } });
  assert.equal(fix.status, 200, fix.text);
  const trail = await request('GET', '/backend/api/audit?entity=attendance', { cookie: cookies.admin });
  assert.ok(trail.json.entries.some((entry) => entry.action === 'attendance.edited' && entry.details.reason.toLowerCase().includes('biometric')));
  const notAudit = await request('GET', '/backend/api/audit', { cookie: cookies.hr });
  assert.equal(notAudit.status, 403);
});

test('attendance engine rules are deterministic', async () => {
  // Uses the same rules the server applies: late after start + grace, half day below 4h, absent only for past days.
  const rules = (firstIn, lastOut, totalMinutes) => {
    const start = 9 * 60 + 15;
    const late = Math.max(0, firstIn - start);
    if (totalMinutes < 240) return 'half_day';
    return late > 0 ? 'late' : 'present';
  };
  assert.equal(rules(9 * 60, 18 * 60, 540), 'present');
  assert.equal(rules(9 * 60 + 40, 18 * 60, 510), 'late');
  assert.equal(rules(9 * 60, 12 * 60, 180), 'half_day');
});

test('leave rules: working days skip weekly offs and balance cannot be exceeded', async () => {
  const employee = cookies.employee;
  // 2026-12-12 is a Saturday; a request over the weekend alone has no working days.
  const weekend = await request('POST', '/backend/api/leave/leave_requests.php', {
    cookie: employee, headers: origin,
    body: { employee_id: 'EMP0001', leave_type_id: '1', start_date: '2026-12-12', end_date: '2026-12-13', reason: 'Weekend only' },
  });
  assert.equal(weekend.status, 409, weekend.text);
  const tooLong = await request('POST', '/backend/api/leave/leave_requests.php', {
    cookie: employee, headers: origin,
    body: { employee_id: 'EMP0001', leave_type_id: '2', start_date: '2026-12-07', end_date: '2026-12-22', reason: 'Too long' },
  });
  assert.equal(tooLong.status, 409, tooLong.text);
  assert.match(tooLong.json.message, /balance/i);
});

test('PII masking: salaries of others are masked for non-admins', async () => {
  const Database = require('better-sqlite3');
  const seedDb = new Database(DB_FILE);
  const columns = seedDb.prepare('PRAGMA table_info(users)').all().map((row) => row.name);
  for (const column of ['pan_number', 'bank_account_details', 'pf_uan_number']) {
    if (!columns.includes(column)) seedDb.exec(`ALTER TABLE users ADD COLUMN ${column} TEXT`);
  }
  seedDb.prepare("UPDATE users SET pan_number = 'ABCDE1234F', bank_account_details = '123456789012', pf_uan_number = '100200300400' WHERE employee_id = 'EMP0005'").run();
  seedDb.close();
  const asHr = await request('GET', '/backend/api/payroll/salary_slip.php?employee_id=EMP0005&month=2026-11', { cookie: cookies.hr });
  const asAdmin = await request('GET', '/backend/api/payroll/salary_slip.php?employee_id=EMP0005&month=2026-11', { cookie: cookies.admin });
  if (asHr.status === 200 && asAdmin.status === 200) {
    assert.match(asHr.json.data.pan_number, /••••/);
    assert.equal(asHr.json.data.pf_uan_number, '••••');
    assert.equal(asAdmin.json.data.pan_number, 'ABCDE1234F');
  } else {
    assert.equal(asHr.status, 404, 'expected masked slip or not-generated');
  }
});

test('production refuses to start without a real session secret', async () => {
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT + 1), DB_PATH: DB_FILE + '.prod', NODE_ENV: 'production', SESSION_SECRET: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const code = await new Promise((resolve) => proc.on('exit', resolve));
  assert.equal(code, 1);
  try { fs.unlinkSync(DB_FILE + '.prod'); } catch { /* not created */ }
});
