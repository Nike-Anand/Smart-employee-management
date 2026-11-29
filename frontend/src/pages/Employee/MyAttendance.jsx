import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiCalendar, FiClock, FiCoffee, FiFileText, FiList, FiPlus } from "react-icons/fi";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api";
import {
  Calendar,
  DataTable,
  FormActions,
  FormField,
  FormFieldGrid,
  ModalShell,
  PageHeader,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
  TabBar,
} from "../../components/ui";
import ClockWidget from "../../components/attendance/ClockWidget";
import { formatIsoDate, formatMonthKey } from "../../utils/timeHelpers";
import { attendanceEvents } from "../../utils/calendarEvents";

const EMPTY_FORM = { attendance_date: formatIsoDate(), check_in: "", check_out: "", reason: "" };

const countByStatus = (rows, status) => rows.filter((row) => String(row.status || "").toLowerCase() === status).length;

const MyAttendance = () => {
  const { user } = useAuth();
  const [month, setMonth] = useState(formatMonthKey());
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [view, setView] = useState("calendar");
  const [requests, setRequests] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  const employeeId = user?.employee_id || user?.id || "";

  const load = useCallback(async () => {
    setLoading(true);
    const [attendanceResult, requestsResult] = await Promise.all([
      api.getEmployeeAttendance(employeeId, month),
      api.getRegularizations(),
    ]);
    setRecords(attendanceResult.data || []);
    setRequests(requestsResult.data || []);
    setError(attendanceResult.error || requestsResult.error || null);
    setLoading(false);
  }, [employeeId, month]);

  useEffect(() => {
    load();
  }, [load]);

  const present = countByStatus(records, "present");
  const late = countByStatus(records, "late");
  const absent = countByStatus(records, "absent");
  const halfDay = countByStatus(records, "half_day");

  const openRegularization = () => {
    setForm({ ...EMPTY_FORM, attendance_date: formatIsoDate() });
    setActionError("");
    setShowModal(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setActionError("");
    const result = await api.createRegularization(form);
    setSaving(false);
    if (!result.success) {
      setActionError(result.error || "Request could not be submitted");
      return;
    }
    setShowModal(false);
    setNotice(result.message || "Regularization request submitted");
    load();
  };

  const attendanceColumns = [
    { key: "date", header: "Date" },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={String(row.status || "").replace("_", " ")} /> },
    { key: "checkIn", header: "Check in", render: (row) => row.checkIn || "—" },
    { key: "checkOut", header: "Check out", render: (row) => row.checkOut || "—" },
    { key: "totalHours", header: "Hours" },
    { key: "late_minutes", header: "Late (min)", render: (row) => row.late_minutes || 0 },
  ];

  const requestColumns = [
    { key: "attendance_date", header: "Date" },
    {
      key: "requested",
      header: "Requested",
      render: (row) => `${row.requested_check_in || "—"} → ${row.requested_check_out || "—"}`,
    },
    { key: "reason", header: "Reason", render: (row) => row.reason || "—" },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    { key: "remarks", header: "Approver note", render: (row) => row.remarks || "—" },
  ];

  const pendingCount = useMemo(() => requests.filter((request) => request.status === "pending").length, [requests]);

  const calendarEvents = useMemo(() => attendanceEvents(records), [records]);

  return (
    <div className="ui-page">
      <PageHeader
        title="My Attendance"
        subtitle="Clock in/out and review your daily attendance. Request a correction when a record is wrong."
        actions={
          <Button size="sm" variant="outline-primary" onClick={openRegularization}>
            <FiPlus className="me-1" />
            Regularize
          </Button>
        }
      />

      <ClockWidget />

      {notice && (
        <div className="ui-banner ui-banner-success">
          {notice}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </div>
      )}

      <SectionCard
        title="Monthly attendance"
        actions={
          <Form.Control
            size="sm"
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            style={{ maxWidth: 170 }}
          />
        }
      >
        <StatGrid>
          <StatCard label="Present" value={present} icon={<FiCalendar />} tone="success" />
          <StatCard label="Late" value={late} icon={<FiClock />} tone="warning" />
          <StatCard label="Half day" value={halfDay} icon={<FiFileText />} tone="warning" />
          <StatCard label="Absent" value={absent} icon={<FiCoffee />} tone="danger" />
        </StatGrid>

        <div className="mt-4 mb-3">
          <TabBar
            tabs={[
              { id: "calendar", label: "Calendar", icon: <FiCalendar /> },
              { id: "list", label: "Records", icon: <FiList /> },
            ]}
            active={view}
            onChange={setView}
          />
        </div>

        {view === "calendar" ? (
          <Calendar
            events={calendarEvents}
            month={`${month}-01`}
            loading={loading}
            legend={[
              { label: "Present", tone: "success" },
              { label: "Late", tone: "warning" },
              { label: "Half day", tone: "info" },
              { label: "Absent", tone: "danger" },
            ]}
            emptyLabel="No attendance recorded this month."
          />
        ) : (
          <DataTable
            columns={attendanceColumns}
            rows={records}
            rowKey={(row) => `${row.date}-${row.id}`}
            loading={loading}
            error={error}
            onRetry={load}
            emptyTitle="No attendance records"
            emptyMessage="Clock in to start recording attendance for this month."
          />
        )}
      </SectionCard>

      <SectionCard
        title="My correction requests"
        description={`${pendingCount} pending request${pendingCount === 1 ? "" : "s"}.`}
      >
        <DataTable
          columns={requestColumns}
          rows={requests}
          rowKey={(row) => row.id}
          emptyTitle="No correction requests"
          emptyMessage="Submit a regularization when your attendance record needs fixing."
        />
      </SectionCard>

      <ModalShell
        show={showModal}
        title="Request attendance correction"
        onHide={() => setShowModal(false)}
        footer={
          <>
            <Button variant="outline-secondary" size="sm" onClick={() => setShowModal(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="regularization-form" size="sm" disabled={saving}>
              {saving ? "Submitting…" : "Submit request"}
            </Button>
          </>
        }
      >
        <Form id="regularization-form" onSubmit={submit}>
          <FormFieldGrid>
            <FormField label="Date">
              <Form.Control
                size="sm"
                type="date"
                max={formatIsoDate()}
                value={form.attendance_date}
                onChange={(event) => setForm({ ...form, attendance_date: event.target.value })}
                required
              />
            </FormField>
            <FormField label="Correct check-in">
              <Form.Control
                size="sm"
                type="time"
                value={form.check_in}
                onChange={(event) => setForm({ ...form, check_in: event.target.value })}
              />
            </FormField>
            <FormField label="Correct check-out">
              <Form.Control
                size="sm"
                type="time"
                value={form.check_out}
                onChange={(event) => setForm({ ...form, check_out: event.target.value })}
              />
            </FormField>
            <FormField label="Reason" wide hint="Explain what needs correcting.">
              <Form.Control
                as="textarea"
                rows={2}
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
                required
              />
            </FormField>
          </FormFieldGrid>
          <FormActions>
            <span className="ui-value ui-value-muted">
              {actionError || "Your reporting manager (or an admin) will review this request."}
            </span>
          </FormActions>
        </Form>
      </ModalShell>
    </div>
  );
};

export default MyAttendance;
