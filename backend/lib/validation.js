const crypto = require('crypto');
const { z } = require('zod');

// Shared request validation and the API error envelope.
// Every error response has the shape { success: false, message, errors?, requestId }.

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the YYYY-MM-DD date format');
const MONTH = z.string().regex(/^\d{4}-\d{2}$/, 'Use the YYYY-MM month format');
const TIME = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use the HH:MM time format');
const ID = z.union([z.string().trim().min(1, 'Required'), z.number().int().positive()]);
const OPTIONAL_ID = z.union([ID, z.literal(''), z.null()]).optional();
const OPTIONAL_DATE = z.union([DATE, z.literal(''), z.null()]).optional();
const OPTIONAL_TIME = z.union([TIME, z.literal(''), z.null()]).optional();
const OPTIONAL_TEXT = z.union([z.string().max(2000), z.null()]).optional();
const PASSWORD = z.string().min(8, 'Password must be at least 8 characters');
const EMAIL = z.string().trim().email('Enter a valid email address');
const ROLE = z.enum(['admin', 'hr', 'manager', 'employee']);

const schemas = {
  login: z.looseObject({
    employee_id: z.string().optional(),
    identifier: z.string().optional(),
    email: z.string().optional(),
    password: z.string().min(1, 'Password is required'),
  }),

  forgotPassword: z.looseObject({
    identifier: z.string().optional(),
    employee_id: z.string().optional(),
    email: z.string().optional(),
  }),

  resetPassword: z.looseObject({
    token: z.string().min(1, 'Token is required'),
    new_password: PASSWORD,
  }),

  changePassword: z.looseObject({
    current_password: z.string().min(1, 'Current password is required'),
    new_password: PASSWORD,
  }),

  adminResetPassword: z.looseObject({
    user_id: OPTIONAL_ID,
    employee_id: OPTIONAL_ID,
    id: OPTIONAL_ID,
    new_password: z.union([PASSWORD, z.literal(''), z.null()]).optional(),
  }),

  leaveRequest: z.looseObject({
    action: z.enum(['approve', 'reject', 'cancel']).optional(),
    id: OPTIONAL_ID,
    employee_id: OPTIONAL_ID,
    leave_type_id: z.union([ID, z.literal(''), z.null()]).optional(),
    start_date: OPTIONAL_DATE,
    end_date: OPTIONAL_DATE,
    reason: z.union([z.string().max(500), z.null()]).optional(),
    half_day: z.boolean().optional(),
  }),

  managerLeaveDecision: z.looseObject({
    id: ID,
    action: z.enum(['approve', 'reject']),
    remarks: z.string().max(500).optional(),
  }),

  regularization: z.looseObject({
    attendance_date: DATE,
    check_in: OPTIONAL_TIME,
    check_out: OPTIONAL_TIME,
    reason: z.string().trim().min(3, 'A reason is required').max(500),
  }),

  regularizationDecision: z.looseObject({
    id: ID,
    action: z.enum(['approve', 'reject']),
    remarks: z.string().max(500).optional(),
  }),

  payrollGenerate: z.looseObject({
    month: MONTH.optional(),
  }),

  payrollMarkPaid: z.looseObject({
    id: ID,
  }),

  createEmployee: z.looseObject({
    name: z.string().trim().min(1, 'Name is required').max(120).optional(),
    first_name: z.string().optional(),
    last_name: z.string().optional(),
    email: EMAIL,
    role: ROLE.optional(),
    department_id: OPTIONAL_ID,
    manager_id: OPTIONAL_ID,
    branch_id: OPTIONAL_ID,
    batch_id: OPTIONAL_ID,
    password: z.union([PASSWORD, z.literal(''), z.null()]).optional(),
    joining_date: OPTIONAL_DATE,
    leave_balance: z.union([z.number().min(0).max(365), z.string(), z.null()]).optional(),
    phone: z.string().max(30).optional(),
  }),

  updateEmployee: z.looseObject({
    id: OPTIONAL_ID,
    user_id: OPTIONAL_ID,
    employee_id: OPTIONAL_ID,
    email: z.union([EMAIL, z.literal(''), z.null()]).optional(),
    role: ROLE.optional(),
    status: z.enum(['active', 'inactive']).optional(),
    department_id: OPTIONAL_ID,
    manager_id: OPTIONAL_ID,
    joining_date: OPTIONAL_DATE,
  }),

  employeeTarget: z.looseObject({
    id: OPTIONAL_ID,
    user_id: OPTIONAL_ID,
    employee_id: OPTIONAL_ID,
  }),

  department: z.looseObject({
    id: OPTIONAL_ID,
    name: z.string().trim().min(1, 'Department name is required').max(100),
    description: OPTIONAL_TEXT,
    head_id: OPTIONAL_ID,
  }),

  departmentTarget: z.looseObject({
    id: ID,
  }),

  group: z.looseObject({
    group_id: OPTIONAL_ID,
    id: OPTIONAL_ID,
    group_name: z.string().trim().min(1).max(100).optional(),
    name: z.string().trim().min(1).max(100).optional(),
    description: OPTIONAL_TEXT,
    department_id: OPTIONAL_ID,
    member_ids: z.array(ID).optional(),
    employee_ids: z.array(ID).optional(),
    employees: z.array(ID).optional(),
  }),

  groupTarget: z.looseObject({
    group_id: OPTIONAL_ID,
    id: OPTIONAL_ID,
  }),

  holiday: z.looseObject({
    id: OPTIONAL_ID,
    holiday_name: z.string().trim().max(120).optional(),
    name: z.string().trim().max(120).optional(),
    date: OPTIONAL_DATE,
    type: z.enum(['national', 'company', 'optional']).optional(),
    description: OPTIONAL_TEXT,
  }),

  announcement: z.looseObject({
    id: OPTIONAL_ID,
    title: z.string().trim().max(200).optional(),
    message: z.string().trim().max(5000).optional(),
    audience: z.enum(['all', 'department', 'role']).optional(),
  }),

  taskAssign: z.looseObject({
    title: z.string().trim().min(1, 'Task title is required').max(200),
    description: OPTIONAL_TEXT,
    assigned_to: OPTIONAL_ID,
    group_id: OPTIONAL_ID,
    priority: z.enum(['low', 'medium', 'high']).optional(),
    due_date: OPTIONAL_DATE,
  }),

  taskProgress: z.looseObject({
    task_id: ID,
    progress: z.union([z.number(), z.string()]).optional(),
    remarks: OPTIONAL_TEXT,
  }),

  taskComment: z.looseObject({
    body: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
  }),

  settingsPatch: z.looseObject({}).refine(
    (body) => Object.values(body).every((value) => ['string', 'number', 'boolean'].includes(typeof value) || value === null),
    { message: 'Setting values must be text, numbers or booleans' },
  ),

  chatDirect: z.looseObject({ user_id: ID }),
  chatGroup: z.looseObject({
    name: z.string().trim().min(1, 'Group name is required').max(80),
    member_ids: z.array(ID).min(1, 'Choose at least one member').max(200),
  }),
  chatMessage: z.looseObject({
    body: z.string().trim().min(1, 'Message cannot be empty').max(4000),
  }),
  job: z.looseObject({
    title: z.string().trim().min(2, 'Job title is required').max(120),
    department_id: OPTIONAL_ID,
  }),
  jobStatus: z.looseObject({ status: z.enum(['open', 'filled']) }),
  candidate: z.looseObject({
    job_id: ID,
    name: z.string().trim().min(2, 'Candidate name is required').max(120),
    email: z.union([EMAIL, z.literal(''), z.null()]).optional(),
    notes: OPTIONAL_TEXT,
  }),
  candidateStage: z.looseObject({
    stage: z.enum(['applied', 'screening', 'interview', 'offer', 'hired', 'rejected']),
  }),

  attendanceEdit: z.looseObject({
    employee_id: ID,
    date: DATE,
    status: z.enum(['present', 'absent', 'late', 'half_day', 'on_leave']),
    check_in: OPTIONAL_TIME,
    check_out: OPTIONAL_TIME,
    reason: z.string().trim().min(5, 'Give a reason for the change').max(500),
  }),

  leaveTypeUpdate: z.looseObject({
    name: z.string().trim().min(2, 'Leave type name is required').max(80),
    days_per_year: z.coerce.number().min(0).max(365),
    is_paid: z.boolean().optional(),
  }),
  leaveEntitlement: z.looseObject({
    leave_type_id: ID,
    year: z.coerce.number().int().min(2000).max(2100),
    days: z.coerce.number().min(0).max(365),
  }),
  branch: z.looseObject({
    name: z.string().trim().min(2, 'Branch name is required').max(80),
    country: z.string().max(80).optional(),
    timezone: z.string().max(60).optional(),
  }),
  batch: z.looseObject({
    name: z.string().trim().min(2, 'Batch name is required').max(120),
    branch_id: ID,
    manager_id: OPTIONAL_ID,
    start_date: OPTIONAL_DATE,
    description: OPTIONAL_TEXT,
  }),
  userOrganisation: z.looseObject({
    branch_id: OPTIONAL_ID,
    batch_id: OPTIONAL_ID,
  }),

  notificationsRead: z.looseObject({
    ids: z.array(ID).max(200).optional(),
  }),

  managerProfile: z.looseObject({
    name: z.string().trim().min(1).max(120).optional(),
    email: z.union([EMAIL, z.literal('')]).optional(),
    phone: z.string().max(30).optional(),
    dob: OPTIONAL_DATE,
    gender: z.union([z.enum(['Male', 'Female', 'Other']), z.literal('')]).optional(),
    address: OPTIONAL_TEXT,
    permanent_address: OPTIONAL_TEXT,
    emergency_contact: z.string().max(30).optional(),
    work_location: z.string().max(120).optional(),
    qualifications: OPTIONAL_TEXT,
    skills: OPTIONAL_TEXT,
    photo_url: z.string().max(500000).optional(),
  }),
};

// Turns a zod error into the API envelope.
function formatIssues(error) {
  return error.issues.map((issue) => {
    const path = issue.path.join('.') || '(body)';
    const label = path.charAt(0).toUpperCase() + path.slice(1);
    const missing = issue.code === 'invalid_type' && issue.input === undefined;
    return { path, message: missing ? `${label} is required` : issue.message };
  });
}

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const errors = formatIssues(result.error);
      return res.status(400).json({
        success: false,
        message: errors[0].message,
        errors,
        requestId: req.requestId,
      });
    }
    req.body = result.data;
    next();
  };
}

// Attaches a request id to every request and echoes it back for support tickets.
function requestId(req, res, next) {
  const incoming = req.get('X-Request-Id');
  req.requestId = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.set('X-Request-Id', req.requestId);
  next();
}

// Logs write requests and every error response; reads stay quiet.
function requestLog(req, res, next) {
  const started = Date.now();
  res.on('finish', () => {
    const isWrite = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    if (res.statusCode >= 400 || isWrite) {
      const level = res.statusCode >= 500 ? 'ERROR' : res.statusCode >= 400 ? 'WARN' : 'INFO';
      console.log(`${new Date().toISOString()} ${level} ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - started}ms rid=${req.requestId}`);
    }
  });
  next();
}

// JSON 404 for unknown API routes (Express would otherwise return HTML).
function apiNotFound(req, res, next) {
  if (req.path.startsWith('/backend/api/')) {
    return res.status(404).json({ success: false, message: 'Not found', requestId: req.requestId });
  }
  next();
}

// Final error handler: malformed JSON, oversized bodies, and unexpected failures all return the envelope.
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Request body is not valid JSON', requestId: req.requestId });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request body is too large', requestId: req.requestId });
  }
  console.error(`${new Date().toISOString()} ERROR rid=${req.requestId}`, err);
  return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.', requestId: req.requestId });
}

module.exports = { schemas, validate, requestId, requestLog, apiNotFound, errorHandler };
