// Maps domain records (leave requests, holidays, attendance) into the
// event shape consumed by <Calendar>. Keeps pages free of formatting logic.

export const LEAVE_TONES = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  cancelled: "neutral",
  canceled: "neutral",
};

const pad = (value) => String(value).padStart(2, "0");

export const toDateKey = (value) => {
  if (!value) return "";
  if (value instanceof Date) {
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  return String(value).slice(0, 10);
};

const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "";

/** Leave requests -> calendar events. `showEmployee` adds the employee name. */
export const leaveEvents = (requests = [], { showEmployee = false } = {}) =>
  requests
    .filter((request) => request && (request.fromDate || request.from_date || request.start_date || request.date))
    .map((request) => {
      const start = toDateKey(request.fromDate || request.from_date || request.start_date || request.date);
      const end = toDateKey(request.toDate || request.to_date || request.end_date) || start;
      const tone = LEAVE_TONES[String(request.status || "pending").toLowerCase()] || "info";
      const type = request.leaveType || request.leave_type || "Leave";
      const who = firstName(request.employeeName || request.employee_name);
      const days = request.days ?? request.total_days;
      return {
        id: `leave-${request.id}`,
        start,
        end,
        title: showEmployee && who ? `${who} · ${type}` : type,
        subtitle: `${type}${days ? ` · ${days}d` : ""} · ${request.status || "pending"}`,
        tone,
        request,
      };
    });

/** Holidays -> calendar events. */
export const holidayEvents = (holidays = []) =>
  holidays
    .filter((holiday) => holiday && holiday.date)
    .map((holiday) => ({
      id: `holiday-${holiday.id ?? holiday.date}`,
      start: toDateKey(holiday.date),
      end: toDateKey(holiday.date),
      title: holiday.holiday_name || holiday.name || "Holiday",
      subtitle: holiday.description || "Public holiday",
      tone: "purple",
      holiday,
    }));

/** Attendance records -> calendar events by status. */
const ATTENDANCE_TONES = {
  present: "success",
  late: "warning",
  absent: "danger",
  half_day: "info",
  halfday: "info",
  "half-day": "info",
  "half day": "info",
  on_leave: "neutral",
  "on leave": "neutral",
};

export const attendanceEvents = (records = []) =>
  records
    .filter((record) => record && record.date)
    .map((record) => {
      const status = String(record.status || "").toLowerCase();
      const employee = record.employeeName || record.employee_name;
      const checkIn = record.checkIn || record.check_in;
      const checkOut = record.checkOut || record.check_out;
      const who = firstName(employee);
      return {
        id: `attendance-${record.id ?? record.date}-${record.employeeId || record.employee_id || ""}`,
        start: toDateKey(record.date),
        end: toDateKey(record.date),
        title: who ? `${who} · ${record.status || ""}`.trim() : record.status || "Attendance",
        subtitle: checkIn ? `${checkIn} → ${checkOut || "—"}` : "",
        tone: ATTENDANCE_TONES[status] || "neutral",
        record,
      };
    });

export const LEAVE_LEGEND = [
  { label: "Approved", tone: "success" },
  { label: "Pending", tone: "warning" },
  { label: "Rejected", tone: "danger" },
  { label: "Holiday", tone: "purple" },
];
