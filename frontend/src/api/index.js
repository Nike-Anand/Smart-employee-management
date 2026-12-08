// TEMP DESIGN PHASE: API layer. Set USE_DUMMY_DATA=true to use fallback data.
// Backend routes not yet built for all functions; failures return safe defaults.

import { formatIsoDate } from '../utils/timeHelpers';

// Config
export const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
export const USE_DUMMY_DATA = import.meta.env.VITE_USE_DUMMY_DATA === 'true';

// Field mapper: API field names -> UI field names. Edit here if backend changes.
const mapEmployee = (raw) => ({
  id: raw.id ?? raw.employee_id ?? raw.user_id ?? '',
  name: raw.name ?? raw.full_name ?? raw.employeeName ?? '',
  email: raw.email ?? '',
  phone: raw.phone ?? raw.mobile ?? raw.mobile_number ?? '',
  department: raw.department ?? raw.department_name ?? '',
  role: raw.role ?? '',
  photo: raw.photo ?? raw.photo_url ?? raw.image ?? '',
  joinDate: raw.join_date ?? raw.joining_date ?? raw.created_at ?? '',
});

const mapAttendance = (raw) => ({
  id: raw.id ?? '',
  employeeId: raw.employeeId ?? raw.employee_id ?? raw.user_id ?? '',
  employeeName: raw.employeeName ?? raw.employee_name ?? raw.full_name ?? raw.name ?? '',
  department: raw.department ?? raw.department_name ?? '',
  date: raw.date ?? '',
  checkIn: raw.checkIn ?? raw.check_in ?? '',
  checkOut: raw.checkOut ?? raw.check_out ?? '',
  totalHours: raw.totalHours ?? raw.total_hours ?? raw.hours ?? 0,
  status: raw.status ?? 'Present',
});

export const mapProfile = (raw = {}) => ({
  id: raw.id ?? raw.employee_id ?? raw.user_id ?? '',
  employeeId: raw.employeeId ?? raw.employee_id ?? raw.user_id ?? '',
  fullName: raw.full_name ?? raw.name ?? raw.employeeName ?? '',
  name: raw.name ?? raw.full_name ?? raw.employeeName ?? '',
  email: raw.email ?? '',
  phone: raw.phone ?? raw.mobile ?? raw.mobile_number ?? '',
  photo: raw.photo ?? raw.photo_url ?? raw.image ?? '',
  image: raw.image ?? raw.photo ?? raw.photo_url ?? '',
  designation: raw.designation ?? '',
  department: raw.department ?? raw.department_name ?? '',
  department_name: raw.department_name ?? raw.department ?? '',
  joinDate: raw.join_date ?? raw.joining_date ?? raw.created_at ?? '',
  join_date: raw.join_date ?? raw.joining_date ?? raw.created_at ?? '',
  role: raw.role ?? '',
  status: raw.status ?? '',
  permissions: raw.permissions ?? [],
  roleAssignedBy: raw.roleAssignedBy ?? '',
  roleAssignedOn: raw.roleAssignedOn ?? '',
  username: raw.username ?? '',
  lastLogin: raw.lastLogin ?? { time: '-', ip: '-', device: '-' },
  twoFactorEnabled: raw.twoFactorEnabled ?? false,
  activeSessions: raw.activeSessions ?? [],
  recentActions: raw.recentActions ?? [],
  loginHistory: raw.loginHistory ?? [],
  preferences: raw.preferences ?? { language: 'English', timeZone: 'Asia/Kolkata', notifications: true, theme: 'light' },
  gender: raw.gender ?? '',
  address: raw.address ?? '',
  emergency_name: raw.emergency_name ?? '',
  emergency_phone: raw.emergency_phone ?? '',
  emergency_contact: raw.emergency_contact ?? raw.emergency_phone ?? '',
  branch: raw.branch ?? raw.branch_name ?? '',
  batch: raw.batch ?? raw.batch_name ?? '',
  emergency_relation: raw.emergency_relation ?? '',
  date_of_birth: raw.date_of_birth ?? '',
  blood_group: raw.blood_group ?? '',
  employment_type: raw.employment_type ?? '',
  bank_account_details: raw.bank_account_details ?? '',
  pan_number: raw.pan_number ?? '',
  pf_uan_number: raw.pf_uan_number ?? '',
  assigned_manager_poc: raw.assigned_manager_poc ?? '',
  qualifications: raw.qualifications ?? '',
  skills: raw.skills ?? '',
  photo_url: raw.photo_url ?? raw.photo ?? raw.image ?? '',
  manager_id: raw.manager_id ?? null,
  leave_balance: raw.leave_balance ?? 0,
  is_active: raw.is_active ?? 1,
  created_at: raw.created_at ?? '',
  work_location: raw.work_location ?? '',
  permanent_address: raw.permanent_address ?? '',
  dob: raw.dob ?? '',
});

// Safe fetch wrapper: returns { data, error }
async function safeFetch(rawUrl, options = {}) {
  try {
    let url = rawUrl;
    if (url.startsWith('//')) {
      url = url.replace(/^\/+/, '/');
    } else if (url.startsWith('http://backend')) {
      url = url.replace(/^http:\/\/backend/, '');
    }
    const res = await fetch(url, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options,
    });
    if (!res.ok) {
      let message = `Request failed (HTTP ${res.status})`;
      try {
        const body = await res.json();
        if (body && body.message) message = body.message;
      } catch {
        // Non-JSON error body: keep the generic message.
      }
      return { data: null, error: message };
    }
    const json = await res.json();
    return { data: json, error: null };
  } catch (err) {
    return { data: null, error: err.message };
  }
}

// Shared request helper for pages that need the full response (status code and body).
// Always returns { ok, status, data }, where data is the parsed JSON or an error envelope.
export async function apiCall(method, path, { body, query } = {}) {
  const qs = query && Object.keys(query).length ? `?${new URLSearchParams(query).toString()}` : '';
  try {
    const res = await fetch(`${API_BASE_URL}/backend/api${path}${qs}`, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (!data || typeof data !== 'object') {
      data = { success: res.ok, message: res.ok ? '' : `Request failed (HTTP ${res.status})` };
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { success: false, message: 'Cannot reach the server. Check your connection.' } };
  }
}

// Dummy fallback data
const dummyEmployees = [
  { id: 'EMP0001', name: 'Ravi Kumar', email: 'ravi.kumar@company.com', phone: '9876543210', department: 'Engineering', role: 'employee', photo: '', joinDate: '2018-03-01' },
  { id: 'EMP0002', name: 'Anita Patel', email: 'anita.patel@company.com', phone: '9876543211', department: 'HR', role: 'employee', photo: '', joinDate: '2019-05-15' },
  { id: 'EMP0003', name: 'Rohan Mehta', email: 'rohan.mehta@company.com', phone: '9876543212', department: 'Sales', role: 'employee', photo: '', joinDate: '2020-01-10' },
  { id: 'EMP0004', name: 'Priya Sharma', email: 'priya.sharma@company.com', phone: '9876543213', department: 'Finance', role: 'employee', photo: '', joinDate: '2020-08-20' },
  { id: 'EMP0005', name: 'Kiran Das', email: 'kiran.das@company.com', phone: '9876543214', department: 'Engineering', role: 'employee', photo: '', joinDate: '2021-02-05' },
  { id: 'EMPMGR001', name: 'Rahul Manager', email: 'rahul.manager@company.com', phone: '9876543201', department: 'Engineering', role: 'manager', photo: '', joinDate: '2017-01-20' },
  { id: 'HR0001', name: 'Priya HR', email: 'priya.hr@company.com', phone: '9876543215', department: 'HR', role: 'hr', photo: '', joinDate: '2019-06-15' },
  { id: 'ADMIN001', name: 'John Admin', email: 'john.admin@company.com', phone: '9876543200', department: 'Engineering', role: 'admin', photo: '', joinDate: '2015-04-01' },
];

const dummyAttendance = [
  { id: 1, employeeId: 'EMP0001', employeeName: 'Ravi Kumar', department: 'Engineering', date: '2026-10-20', checkIn: '09:00 AM', checkOut: '06:30 PM', totalHours: 9.5, status: 'Present' },
  { id: 2, employeeId: 'EMP0002', employeeName: 'Anita Patel', department: 'HR', date: '2026-10-20', checkIn: '09:15 AM', checkOut: '06:00 PM', totalHours: 8.75, status: 'Late' },
  { id: 3, employeeId: 'EMP0003', employeeName: 'Rohan Mehta', department: 'Sales', date: '2026-10-20', checkIn: '--', checkOut: '--', totalHours: 0, status: 'Absent' },
  { id: 4, employeeId: 'EMP0004', employeeName: 'Priya Sharma', department: 'Finance', date: '2026-10-20', checkIn: '09:00 AM', checkOut: '01:00 PM', totalHours: 4, status: 'Half-day' },
  { id: 5, employeeId: 'EMP0005', employeeName: 'Kiran Das', department: 'Engineering', date: '2026-10-20', checkIn: '08:45 AM', checkOut: '05:45 PM', totalHours: 9, status: 'Present' },
  { id: 6, employeeId: 'EMP0001', employeeName: 'Ravi Kumar', department: 'Engineering', date: '2026-10-21', checkIn: '09:10 AM', checkOut: '06:45 PM', totalHours: 9.25, status: 'Late' },
  { id: 7, employeeId: 'EMP0002', employeeName: 'Anita Patel', department: 'HR', date: '2026-10-21', checkIn: '09:00 AM', checkOut: '06:00 PM', totalHours: 9, status: 'Present' },
  { id: 8, employeeId: 'EMP0003', employeeName: 'Rohan Mehta', department: 'Sales', date: '2026-10-21', checkIn: '--', checkOut: '--', totalHours: 0, status: 'On Leave' },
  { id: 9, employeeId: 'EMP0004', employeeName: 'Priya Sharma', department: 'Finance', date: '2026-10-21', checkIn: '09:30 AM', checkOut: '02:00 PM', totalHours: 4.5, status: 'Half-day' },
  { id: 10, employeeId: 'EMP0005', employeeName: 'Kiran Das', department: 'Engineering', date: '2026-10-21', checkIn: '09:00 AM', checkOut: '05:30 PM', totalHours: 8.5, status: 'Present' },
];

// API functions
export const api = {
  // Employees
  getEmployees: async () => {
    if (USE_DUMMY_DATA) return { data: dummyEmployees.map(mapEmployee), error: null };
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/manager/employees`);
    if (error || !data) return { data: [], error };
    const list = Array.isArray(data) ? data : data.employees || data.data || [];
    return { data: list.map(mapEmployee), error: null };
  },

  getEmployee: async (id) => {
    if (USE_DUMMY_DATA) {
      const found = dummyEmployees.find(e => e.id === id || e.employeeId === id);
      return { data: found ? mapEmployee(found) : null, error: null };
    }
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/manager/profile?id=${id}`);
    if (error || !data) return { data: null, error };
    return { data: mapEmployee(data), error: null };
  },

  // Attendance
  getAttendance: async ({ date, month, department, status, search, page } = {}) => {
    if (USE_DUMMY_DATA) {
      let filtered = dummyAttendance;
      if (department) filtered = filtered.filter(a => a.department === department);
      if (status) filtered = filtered.filter(a => a.status === status);
      if (search) {
        const s = search.toLowerCase();
        filtered = filtered.filter(a => a.employeeName.toLowerCase().includes(s) || a.employeeId.toLowerCase().includes(s));
      }
      if (date) filtered = filtered.filter(a => a.date === date);
      return { data: filtered.map(mapAttendance), error: null, total: filtered.length };
    }
    const qs = new URLSearchParams();
    if (date) qs.set('date', date);
    if (month) qs.set('month', month);
    if (department) qs.set('department', department);
    if (status) qs.set('status', status);
    if (search) qs.set('search', search);
    if (page) qs.set('page', page);
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/manager/attendance?${qs.toString()}`);
    if (error || !data) return { data: [], error, total: 0 };
    const list = Array.isArray(data) ? data : data.attendance || data.data || [];
    return { data: list.map(mapAttendance), error: null, total: list.length };
  },

  getEmployeeAttendance: async (id, month) => {
    if (USE_DUMMY_DATA) {
      const filtered = dummyAttendance.filter(a => a.employeeId === id);
      return { data: filtered.map(mapAttendance), error: null };
    }
    const qs = new URLSearchParams();
    if (month) qs.set('month', month);
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/manager/attendance?employee_id=${id}&${qs.toString()}`);
    if (error || !data) return { data: [], error };
    const list = Array.isArray(data) ? data : data.attendance || data.data || [];
    return { data: list.map(mapAttendance), error: null };
  },
  getAllEmployees: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/employees/view.php`);
    if (error || !data) return { data: [], error };
    const list = (data.employees || []).map((employee) => ({
      ...employee,
      employeeId: employee.employee_id,
      joinDate: employee.joining_date,
      photo: employee.photo_url || employee.image || '',
    }));
    return { data: list, error: null };
  },

  getAllAttendance: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/attendence/reports.php`);
    if (error || !data) return { data: [], error };
    return { data: (data.reports || []).map(mapAttendance), error: null };
  },

  getDepartments: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/department/fetctDepartment.php`);
    if (error || !data) return { data: [], error };
    return { data: data.departments || [], error: null };
  },

  getGroups: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/groups/view.php`);
    if (error || !data) return { data: [], error };
    return { data: data.groups || [], error: null };
  },

  deleteDepartment: async (id) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/department/delete.php`, {
      method: 'POST',
      body: JSON.stringify({ id }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Delete failed' };
    return { success: true, error: null };
  },

  getHolidays: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/common/holidays.php`);
    if (error || !data) return { data: [], error };
    return { data: data.holidays || [], error: null };
  },

  saveHoliday: async (holiday) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/common/holidays.php`, {
      method: 'POST',
      body: JSON.stringify(holiday),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Holiday could not be saved' };
    return { success: true, error: null };
  },

  deleteGroup: async (groupId) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/groups/delete.php`, {
      method: 'POST',
      body: JSON.stringify({ group_id: groupId }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Delete failed' };
    return { success: true, error: null };
  },

  deleteEmployee: async (id) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/employees/delete.php`, {
      method: 'POST',
      body: JSON.stringify({ id }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Delete failed' };
    return { success: true, error: null };
  },

  getLeaveTypes: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/leave/leave_types.php`);
    if (error || !data) return { data: [], error };
    return { data: data.leave_types || [], error: null };
  },

  getLeaveRequests: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/leave/leave_requests.php`);
    if (error || !data) return { data: [], error };
    const list = (data.requests || []).map((row) => ({
      id: row.id,
      employeeId: row.employee_id,
      employeeName: row.employee_name || row.name || '',
      leaveType: row.leave_type || row.leave_type_name || 'General',
      fromDate: row.from_date || row.start_date || '',
      toDate: row.to_date || row.end_date || '',
      days: row.days ?? '',
      reason: row.reason || '',
      status: row.status || 'pending',
      managerApprovedAt: row.manager_approved_at || null,
      hrApprovedAt: row.hr_approved_at || null,
      isHalfDay: Boolean(row.is_half_day),
      createdAt: row.created_at || '',
    }));
    return { data: list, error: null };
  },

  submitLeaveRequest: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/leave/leave_requests.php`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (error) return { success: false, message: null, error };
    if (!data || !data.success) return { success: false, message: data?.message || null, error: data?.message || 'Request failed' };
    return { success: true, message: data.message || 'Request processed', error: null };
  },

  getSettings: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/settings.php`);
    if (error || !data) return { data: null, error };
    return { data: data.settings || data.data || {}, error: null };
  },

  saveSettings: async (patch) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/settings.php`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    if (error) return { success: false, data: null, error };
    if (!data || !data.success) return { success: false, data: null, error: data?.message || 'Settings could not be saved' };
    return { success: true, data: data.settings || {}, error: null };
  },

  forgotPassword: async (identifier) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/auth/forgot_password`, {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    });
    if (error) return { success: false, message: null, resetLink: null, error };
    if (!data || !data.success) return { success: false, message: data?.message || null, resetLink: null, error: data?.message || 'Request failed' };
    return { success: true, message: data.message, resetLink: data.reset_link || null, error: null };
  },

  validateResetToken: async (token) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/auth/validate_reset_token`, {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    if (error || !data) return { valid: false, error };
    return { valid: Boolean(data.success), error: null };
  },

  resetPassword: async ({ token, newPassword }) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/auth/reset_password`, {
      method: 'POST',
      body: JSON.stringify({ token, new_password: newPassword }),
    });
    if (error) return { success: false, message: null, error };
    if (!data || !data.success) return { success: false, message: data?.message || null, error: data?.message || 'Password reset failed' };
    return { success: true, message: data.message, error: null };
  },

  changePassword: async ({ currentPassword, newPassword }) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/auth/change_password`, {
      method: 'POST',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    });
    if (error) return { success: false, message: null, error };
    if (!data || !data.success) return { success: false, message: data?.message || null, error: data?.message || 'Password change failed' };
    return { success: true, message: data.message || 'Password changed', error: null };
  },

  resetUserPassword: async ({ employeeId, newPassword }) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/users/reset_password`, {
      method: 'POST',
      body: JSON.stringify({ employee_id: employeeId, new_password: newPassword || undefined }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Password reset failed' };
    return { success: true, temporaryPassword: data.temporary_password || newPassword || null, error: null };
  },

  getNotifications: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/notifications`);
    if (error || !data) return { data: { notifications: [], unread: 0 }, error };
    return { data: { notifications: data.notifications || [], unread: data.unread || 0 }, error: null };
  },

  markNotificationsRead: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/notifications/read`, {
      method: 'POST',
      body: JSON.stringify({ all: true }),
    });
    if (error) return { success: false, error };
    return { success: Boolean(data?.success), error: null };
  },

  getTeamEmployees: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/manager/employees`);
    if (error || !data) return { data: [], error };
    return { data: data.employees || [], error: null };
  },

  createEmployee: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/employees/reg_employee.php`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (error) return { success: false, employee: null, temporaryPassword: null, error };
    if (!data || !data.success) return { success: false, employee: null, temporaryPassword: null, error: data?.message || 'Registration failed' };
    return { success: true, employee: data.employee, temporaryPassword: data.temporary_password, error: null };
  },

  updateEmployee: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/employees/update.php`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (error) return { success: false, employee: null, error };
    if (!data || !data.success) return { success: false, employee: null, error: data?.message || 'Update failed' };
    return { success: true, employee: data.employee, error: null };
  },

  createDepartment: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/department/create.php`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Create failed' };
    return { success: true, error: null };
  },

  updateDepartment: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/department/edit.php`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Update failed' };
    return { success: true, error: null };
  },

  createGroup: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/groups/create.php`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (error) return { success: false, group: null, error };
    if (!data || !data.success) return { success: false, group: null, error: data?.message || 'Create failed' };
    return { success: true, group: data.group, error: null };
  },

  updateGroup: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/groups/edit.php`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (error) return { success: false, group: null, error };
    if (!data || !data.success) return { success: false, group: null, error: data?.message || 'Update failed' };
    return { success: true, group: data.group, error: null };
  },

  getGroupEmployees: async (groupId) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/employees/fetchGroupEmployees.php?group_id=${groupId}`);
    if (error || !data) return { data: [], error };
    return { data: data.employees || [], error: null };
  },

  assignTask: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/tasks/admin/assign.php`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Task could not be assigned' };
    return { success: true, count: (data.task_ids || []).length, task_ids: data.task_ids || [], error: null };
  },

  getAdminTasks: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/tasks/admin/list.php`);
    if (error || !data) return { data: [], error };
    return { data: (data.tasks || []).map((task) => ({ ...task, files: task.files || [] })), error: null };
  },

  updateTaskProgress: async ({ taskId, progress, remarks }) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/tasks/employee/update_progress.php`, {
      method: 'POST',
      body: JSON.stringify({ task_id: taskId, progress, remarks }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Progress could not be updated' };
    return { success: true, status: data.status, error: null };
  },

  getAnnouncements: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/announcements.php`);
    if (error || !data) return { data: [], error };
    return { data: data.announcements || [], error: null };
  },

  saveAnnouncement: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/announcements.php`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Announcement could not be saved' };
    return { success: true, error: null };
  },

  generatePayroll: async ({ month }) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/payroll/generate.php`, {
      method: 'POST',
      body: JSON.stringify({ month }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Payroll generation failed' };
    return { success: true, message: data.message, summary: data.summary, generated: data.generated, error: null };
  },

  getPayrollReports: async ({ month } = {}) => {
    const query = month ? `?month=${encodeURIComponent(month)}` : '';
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/payroll/reports.php${query}`);
    if (error || !data) return { data: [], summary: null, month: month || null, error };
    return { data: data.reports || [], summary: data.summary || null, month: data.month, error: null };
  },

  markPayrollPaid: async (id) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/payroll/mark_paid.php`, {
      method: 'POST',
      body: JSON.stringify({ id }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Could not mark as paid' };
    return { success: true, error: null };
  },

  getSalarySlip: async ({ employeeId, month } = {}) => {
    const params = new URLSearchParams();
    if (employeeId) params.set('employee_id', employeeId);
    if (month) params.set('month', month);
    const query = params.toString() ? `?${params.toString()}` : '';
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/payroll/salary_slip.php${query}`);
    if (error || !data) return { data: null, error };
    return { data: data.data || null, error: null };
  },

  getTimeStatus: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/time/status`);
    if (error || !data) return { data: null, error };
    return { data, error: null };
  },

  clockIn: async (projectId) => {
    const body = projectId ? JSON.stringify({ project_id: projectId }) : '{}';
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/time/clock_in`, { method: 'POST', body });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Clock in failed' };
    return { success: true, data, error: null };
  },

  clockOut: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/time/clock_out`, { method: 'POST', body: '{}' });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Clock out failed' };
    return { success: true, data, error: null };
  },

  getProjects: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/time/projects`);
    if (error || !data) return { data: [], error };
    return { data: data.projects || [], error: null };
  },

  getProjectsAdmin: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/projects`);
    if (error || !data) return { data: [], error };
    return { data: data.projects || [], error: null };
  },

  createProject: async ({ code, name }) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/projects`, {
      method: 'POST',
      body: JSON.stringify({ code, name }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Could not create project' };
    return { success: true, project: data.project, error: null };
  },

  updateProject: async (id, patch) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Could not update project' };
    return { success: true, error: null };
  },

  getProjectMembers: async (id) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/projects/${id}/members`);
    if (error || !data) return { data: [], error };
    return { data: data.members || [], error: null };
  },

  setProjectMembers: async (id, userIds) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/projects/${id}/members`, {
      method: 'PUT',
      body: JSON.stringify({ user_ids: userIds }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Could not save assignments' };
    return { success: true, error: null };
  },

  setSessionProject: async (projectId) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/time/session/project`, {
      method: 'POST',
      body: JSON.stringify({ project_id: projectId || null }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Could not set project' };
    return { success: true, error: null };
  },

  startBreak: async (type) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/time/break/start`, {
      method: 'POST',
      body: JSON.stringify({ type }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Could not start break' };
    return { success: true, data, error: null };
  },

  endBreak: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/time/break/end`, { method: 'POST', body: '{}' });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Could not end break' };
    return { success: true, data, error: null };
  },

  getTimeLogs: async ({ date, month, employeeId } = {}) => {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    if (month) params.set('month', month);
    if (employeeId) params.set('employee_id', employeeId);
    const query = params.toString() ? `?${params.toString()}` : '';
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/time/logs${query}`);
    if (error || !data) return { data: [], error };
    return { data: data.logs || [], error: null };
  },

  recomputeAttendance: async ({ month } = {}) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/attendance/recompute`, {
      method: 'POST',
      body: JSON.stringify({ month }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Recompute failed' };
    return { success: true, message: data.message, counts: data.counts, error: null };
  },

  createRegularization: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/time/regularization`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Request failed' };
    return { success: true, message: data.message, error: null };
  },

  getRegularizations: async ({ status } = {}) => {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/time/regularizations${query}`);
    if (error || !data) return { data: [], error };
    return { data: data.regularizations || [], error: null };
  },

  decideRegularization: async ({ id, action, remarks }) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/time/regularization/decide`, {
      method: 'POST',
      body: JSON.stringify({ id, action, remarks }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Request failed' };
    return { success: true, message: data.message, error: null };
  },

  getLeaveBalances: async ({ employeeId, year } = {}) => {
    const params = new URLSearchParams();
    if (employeeId) params.set('employee_id', employeeId);
    if (year) params.set('year', year);
    const query = params.toString() ? `?${params.toString()}` : '';
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/leave/leave_balances.php${query}`);
    if (error || !data) return { data: [], year: year || null, error };
    return { data: data.balances || [], year: data.year, error: null };
  },

  getChatChannels: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/chat/channels`);
    if (error || !data) return { data: [], error };
    return { data: data.channels || [], error: null };
  },

  getChatMessages: async (channelId, after = 0) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/chat/channels/${channelId}/messages?after=${after}`);
    if (error || !data) return { data: [], error };
    return { data: data.messages || [], error: null };
  },

  sendChatMessage: async (channelId, body) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/chat/channels/${channelId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Message not sent' };
    return { success: true, message: data.message, error: null };
  },

  markChatRead: async (channelId) => {
    await safeFetch(`${API_BASE_URL}/backend/api/chat/channels/${channelId}/read`, { method: 'POST', body: '{}' });
  },

  getChatContacts: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/chat/contacts`);
    if (error || !data) return { data: [], error };
    return { data: data.contacts || [], error: null };
  },

  openDirectChat: async (userId) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/chat/direct`, {
      method: 'POST',
      body: JSON.stringify({ user_id: userId }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Conversation not available' };
    return { success: true, channelId: data.channel_id, error: null };
  },

  createGroupChat: async ({ name, memberIds }) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/chat/groups`, {
      method: 'POST',
      body: JSON.stringify({ name, member_ids: memberIds }),
    });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Group not created' };
    return { success: true, channelId: data.channel_id, error: null };
  },

  getRecruitmentJobs: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/recruitment/jobs`);
    if (error || !data) return { data: [], error };
    return { data: data.jobs || [], error: null };
  },

  createJob: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/recruitment/jobs`, { method: 'POST', body: JSON.stringify(payload) });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Job not created' };
    return { success: true, error: null };
  },

  setJobStatus: async (id, status) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/recruitment/jobs/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Status not saved' };
    return { success: true, error: null };
  },

  getCandidates: async (jobId) => {
    const query = jobId ? `?job_id=${jobId}` : '';
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/recruitment/candidates${query}`);
    if (error || !data) return { data: [], error };
    return { data: data.candidates || [], error: null };
  },

  createCandidate: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/recruitment/candidates`, { method: 'POST', body: JSON.stringify(payload) });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Candidate not added' };
    return { success: true, error: null };
  },

  moveCandidate: async (id, stage) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/recruitment/candidates/${id}/stage`, { method: 'POST', body: JSON.stringify({ stage }) });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Stage not saved' };
    return { success: true, error: null };
  },

  hireCandidate: async (id) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/recruitment/candidates/${id}/hire`, { method: 'POST', body: '{}' });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Hire failed' };
    return { success: true, message: data.message, temporaryPassword: data.temporary_password, error: null };
  },

  getReportSummary: async ({ from, to }) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/reports/summary?from=${from}&to=${to}`);
    if (error || !data) return { data: null, error };
    return { data, error: null };
  },

  getProjectReport: async ({ from, to }) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/reports/projects?from=${from}&to=${to}`);
    if (error || !data) return { data: null, error };
    return { data, error: null };
  },

  getAuditLog: async ({ limit = 50, offset = 0 } = {}) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/audit?limit=${limit}&offset=${offset}`);
    if (error || !data) return { data: { total: 0, entries: [] }, error };
    return { data, error: null };
  },

  getPermissions: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/me/permissions`);
    if (error || !data) return { data: { role: null, modules: [] }, error };
    return { data, error: null };
  },

  getLeaveAdminTypes: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/leave/admin/types`);
    if (error || !data) return { data: [], error };
    return { data: data.types || [], error: null };
  },

  updateLeaveType: async (id, payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/leave/admin/types/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Update failed' };
    return { success: true, error: null };
  },

  setLeaveEntitlement: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/leave/admin/entitlements`, { method: 'POST', body: JSON.stringify(payload) });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Update failed' };
    return { success: true, message: data.message, employeeCount: data.employees, error: null };
  },

  editAttendance: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/attendance/edit`, { method: 'POST', body: JSON.stringify(payload) });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Correction failed' };
    return { success: true, message: data.message, error: null };
  },

  getOrganisation: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/admin/branches`);
    if (error || !data) return { data: { branches: [], batches: [] }, error };
    return { data, error: null };
  },

  createBranch: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/admin/branches`, { method: 'POST', body: JSON.stringify(payload) });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Branch not created' };
    return { success: true, error: null };
  },

  createBatch: async (payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/admin/batches`, { method: 'POST', body: JSON.stringify(payload) });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Batch not created' };
    return { success: true, error: null };
  },

  assignOrganisation: async (userId, payload) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/admin/users/${userId}/organisation`, { method: 'POST', body: JSON.stringify(payload) });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Assignment failed' };
    return { success: true, error: null };
  },

  getTaskAttachments: async (taskId) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/tasks/${taskId}/attachments`);
    if (error || !data) return { data: [], error };
    return { data: data.attachments || [], error: null };
  },

  uploadTaskAttachment: async (taskId, file) => {
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch(`${API_BASE_URL}/backend/api/tasks/${taskId}/attachments`, { method: 'POST', credentials: 'include', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) return { success: false, error: data.message || `Upload failed (HTTP ${res.status})` };
      return { success: true, attachment: data.attachment, error: null };
    } catch {
      return { success: false, error: 'Cannot reach the server' };
    }
  },

  attachmentUrl: (attachmentId) => `${API_BASE_URL}/backend/api/attachments/${attachmentId}`,

  getTaskComments: async (taskId) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/tasks/${taskId}/comments`);
    if (error || !data) return { data: [], error };
    return { data: data.comments || [], error: null };
  },

  addTaskComment: async (taskId, body) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/tasks/${taskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
    if (error || !data?.success) return { success: false, error: error || data?.message || 'Could not post the comment', comment: null };
    return { success: true, comment: data.comment, error: null };
  },

  getMyPayroll: async (employeeId) => {
    const query = employeeId ? `?employee_id=${encodeURIComponent(employeeId)}` : '';
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/payroll/fetch_employee_payroll.php${query}`);
    if (error || !data) return { data: [], error };
    return { data: data.payroll || data.reports || [], error: null };
  },

  getBatches: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/admin/branches`);
    if (error || !data) return { data: [], error };
    return { data: data.batches || [], error: null };
  },

  getAdminTasksFull: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/tasks/admin/list.php`);
    if (error || !data) return { data: [], error };
    return { data: data.tasks || [], error: null };
  },


  getOrgOptions: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/org/options`);
    if (error || !data) return { data: { branches: [], batches: [], managers: [] }, error };
    return { data, error: null };
  },

  getPermissionMatrix: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/admin/permissions`);
    if (error || !data) return { data: {}, error };
    return { data: data.modules || {}, error: null };
  },

  requestAccountDeletion: async (reason) => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/me/delete-request`, { method: 'POST', body: JSON.stringify({ reason }) });
    if (error) return { success: false, error };
    if (!data || !data.success) return { success: false, error: data?.message || 'Request failed' };
    return { success: true, message: data.message, error: null };
  },

  getManagerTasks: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/tasks/manager/list`);
    if (error || !data) return { data: [], error };
    return { data: data.tasks || [], error: null };
  },

  getMyTasks: async () => {
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/tasks/employee/show_task.php`);
    if (error || !data) return { data: [], error };
    const list = Array.isArray(data) ? data : data.data || data.tasks || [];
    return { data: list, error: null };
  },

  // Profile
  getProfile: async (id) => {
    if (USE_DUMMY_DATA) {
      const found = dummyEmployees.find(e => e.id === id || e.employeeId === id || e.user_id === id);
      return { data: found ? mapProfile(found) : null, error: null };
    }
    const { data, error } = await safeFetch(`${API_BASE_URL}/backend/api/profile/profile.php?id=${id}`);
    if (error || !data) return { data: null, error };
    const raw = data.profile || data;
    return { data: mapProfile(raw), error: null };
  },

  // Dashboard aggregates. Counts come from the read endpoints; empty collections report 0.
  getStats: async () => {
    const [employees, departments, groups, attendance, leave, tasks, payroll] = await Promise.all([
      safeFetch(`${API_BASE_URL}/backend/api/employees/view.php`),
      safeFetch(`${API_BASE_URL}/backend/api/department/fetctDepartment.php`),
      safeFetch(`${API_BASE_URL}/backend/api/groups/view.php`),
      safeFetch(`${API_BASE_URL}/backend/api/attendence/reports.php`),
      safeFetch(`${API_BASE_URL}/backend/api/leave/leave_requests.php`),
      safeFetch(`${API_BASE_URL}/backend/api/tasks/admin/list.php`),
      safeFetch(`${API_BASE_URL}/backend/api/payroll/reports.php`),
    ]);

    const pickList = (result, ...keys) => {
      if (result?.error || !result?.data) return [];
      if (Array.isArray(result.data)) return result.data;
      for (const key of keys) {
        if (Array.isArray(result.data[key])) return result.data[key];
      }
      return [];
    };

    const employeeList = pickList(employees, 'employees');
    const attendanceList = pickList(attendance, 'reports', 'attendance');
    const leaveList = pickList(leave, 'requests', 'leaves');
    const today = formatIsoDate();
    const isActive = (employee) =>
      employee.is_active === 1 || employee.status === 'active' || employee.status === 'Active';

    return {
      data: {
        totalEmployees: employeeList.length,
        activeEmployees: employeeList.filter(isActive).length,
        totalDepartments: pickList(departments, 'departments').length,
        totalGroups: pickList(groups, 'groups').length,
        attendanceRecords: attendanceList.length,
        presentToday: attendanceList.filter(
          (row) => String(row.date || '').slice(0, 10) === today && String(row.status || '').toLowerCase() === 'present'
        ).length,
        pendingLeaves: leaveList.filter((row) => String(row.status || '').toLowerCase() === 'pending').length,
        totalLeaves: leaveList.length,
        tasks: pickList(tasks, 'tasks').length,
        payrollReports: pickList(payroll, 'reports', 'payroll').length,
      },
      error: employees.error || attendance.error || leave.error || null,
    };
  },
};
