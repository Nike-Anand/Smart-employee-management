import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import { FiCalendar, FiDownload, FiList } from "react-icons/fi";
import * as XLSX from "xlsx";
import { api } from "../../api";
import {
  Calendar,
  DataTable,
  FormField,
  FormFieldGrid,
  ModalShell,
  PageHeader,
  SectionCard,
  StatusBadge,
  TabBar,
} from "../ui";
import { formatMonthKey } from "../../utils/timeHelpers";
import { attendanceEvents } from "../../utils/calendarEvents";
import RegularizationQueue from "../attendance/RegularizationQueue";

const formatTime = (value) => {
  if (!value) return "—";
  return String(value).slice(0, 5);
};

const AttendanceContent = () => {
  const [records, setRecords] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(formatMonthKey());
  const [view, setView] = useState("calendar");

  const load = useCallback(async () => {
    setLoading(true);
    const [attendanceResult, employeeResult] = await Promise.all([
      api.getAllAttendance(),
      api.getAllEmployees(),
    ]);
    setRecords(attendanceResult.data);
    setEmployees(employeeResult.data);
    setError(attendanceResult.error || employeeResult.error || null);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      records.filter((record) => {
        if (selectedEmployee && record.employeeName !== selectedEmployee) return false;
        if (selectedMonth && !String(record.date || "").startsWith(selectedMonth)) return false;
        return true;
      }),
    [records, selectedEmployee, selectedMonth]
  );

  const calendarEvents = useMemo(() => attendanceEvents(filtered), [filtered]);

  const downloadExcel = () => {
    const rows = [
      ["Employee attendance"],
      [`Month: ${selectedMonth || "All"}`],
      [],
      ["Employee", "Employee ID", "Date", "Status", "Check in", "Check out", "Hours"],
      ...filtered.map((row) => [
        row.employeeName,
        row.employeeId,
        row.date,
        row.status,
        row.checkIn || "",
        row.checkOut || "",
        row.totalHours,
      ]),
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Attendance");
    XLSX.writeFile(workbook, `Attendance_${selectedMonth || "all"}.xlsx`);
  };

  const [correction, setCorrection] = useState(null);
  const [correctionBusy, setCorrectionBusy] = useState(false);
  const [correctionNotice, setCorrectionNotice] = useState(null);

  const submitCorrection = async (event) => {
    event.preventDefault();
    setCorrectionBusy(true);
    const result = await api.editAttendance({
      employee_id: correction.employee_id,
      date: correction.date,
      status: correction.status,
      check_in: correction.check_in || null,
      check_out: correction.check_out || null,
      reason: correction.reason,
    });
    setCorrectionBusy(false);
    if (!result.success) {
      setCorrectionNotice({ type: "danger", text: result.error });
      return;
    }
    setCorrectionNotice({ type: "success", text: result.message });
    setCorrection(null);
    load();
  };

  const columns = [    { key: "employeeName", header: "Employee", render: (row) => row.employeeName || "—" },
    { key: "employeeId", header: "Employee ID" },
    { key: "date", header: "Date" },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    { key: "checkIn", header: "Check in", render: (row) => formatTime(row.checkIn) },
    { key: "checkOut", header: "Check out", render: (row) => formatTime(row.checkOut) },
    {
      key: "actions",
      header: "",
      align: "end",
      render: (row) => (
        <Button
          size="sm"
          variant="outline-secondary"
          onClick={() => {
            setCorrectionNotice(null);
            setCorrection({
              employee_id: row.employeeId,
              employee_name: row.employeeName,
              date: row.date,
              status: row.status,
              check_in: row.checkIn || "",
              check_out: row.checkOut || "",
              reason: "",
            });
          }}
        >
          Correct
        </Button>
      ),
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Attendance"
        subtitle="Daily attendance records for the whole organisation."
        actions={
          <Button
            size="sm"
            variant="outline-primary"
            onClick={downloadExcel}
            disabled={filtered.length === 0}
          >
            <FiDownload className="me-1" />
            Export Excel
          </Button>
        }
      />

      <SectionCard title="Filters" description="Narrow the records by employee or month.">
        <FormFieldGrid>
          <FormField label="Employee">
            <Form.Select
              size="sm"
              value={selectedEmployee}
              onChange={(event) => setSelectedEmployee(event.target.value)}
            >
              <option value="">All employees</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.name}>
                  {employee.name} ({employee.employee_id})
                </option>
              ))}
            </Form.Select>
          </FormField>
          <FormField label="Month">
            <Form.Control
              size="sm"
              type="month"
              value={selectedMonth}
              onChange={(event) => setSelectedMonth(event.target.value)}
            />
          </FormField>
        </FormFieldGrid>
      </SectionCard>

      <TabBar
        tabs={[
          { id: "calendar", label: "Calendar", icon: <FiCalendar /> },
          { id: "list", label: "Records", icon: <FiList /> },
        ]}
        active={view}
        onChange={setView}
      />

      {view === "calendar" ? (
        <SectionCard
          title="Attendance calendar"
          description="Daily attendance across the organisation, by status."
        >
          <Calendar
            events={calendarEvents}
            month={selectedMonth ? `${selectedMonth}-01` : undefined}
            loading={loading}
            legend={[
              { label: "Present", tone: "success" },
              { label: "Late", tone: "warning" },
              { label: "Half day", tone: "info" },
              { label: "Absent", tone: "danger" },
            ]}
            emptyLabel="No attendance recorded for this month."
          />
        </SectionCard>
      ) : (
        <SectionCard
          title="Attendance records"
          description={`${filtered.length} record${filtered.length === 1 ? "" : "s"} shown.`}
        >
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(row) => `${row.employeeId}-${row.date}-${row.id}`}
            loading={loading}
            error={error}
            onRetry={load}
            emptyTitle="No attendance records"
            emptyMessage="Try a different month or employee filter."
          />
        </SectionCard>
      )}

      {correctionNotice && (
        <Alert variant={correctionNotice.type} dismissible onClose={() => setCorrectionNotice(null)} className="py-2">
          {correctionNotice.text}
        </Alert>
      )}

      <RegularizationQueue />

      <ModalShell
        show={Boolean(correction)}
        title={`Correct attendance — ${correction?.employee_name || ""}`}
        description="Corrections are recorded in the audit log with the reason."
        onHide={() => setCorrection(null)}
        footer={
          <>
            <Button variant="outline-secondary" size="sm" onClick={() => setCorrection(null)} disabled={correctionBusy}>Cancel</Button>
            <Button type="submit" form="attendance-correction" size="sm" disabled={correctionBusy}>
              {correctionBusy ? "Saving…" : "Save correction"}
            </Button>
          </>
        }
      >
        {correction && (
          <Form id="attendance-correction" onSubmit={submitCorrection}>
            <FormFieldGrid>
              <FormField label="Date"><Form.Control size="sm" value={correction.date} readOnly /></FormField>
              <FormField label="Status">
                <Form.Select size="sm" value={correction.status} onChange={(e) => setCorrection({ ...correction, status: e.target.value })}>
                  {["present", "late", "half_day", "absent", "on_leave"].map((status) => <option key={status} value={status}>{status}</option>)}
                </Form.Select>
              </FormField>
              <FormField label="Check in"><Form.Control size="sm" type="time" value={correction.check_in} onChange={(e) => setCorrection({ ...correction, check_in: e.target.value })} /></FormField>
              <FormField label="Check out"><Form.Control size="sm" type="time" value={correction.check_out} onChange={(e) => setCorrection({ ...correction, check_out: e.target.value })} /></FormField>
              <FormField label="Reason" wide hint="At least 5 characters; stored with the audit entry.">
                <Form.Control as="textarea" rows={2} value={correction.reason} onChange={(e) => setCorrection({ ...correction, reason: e.target.value })} required />
              </FormField>
            </FormFieldGrid>
          </Form>
        )}
      </ModalShell>
    </div>
  );
};

export default AttendanceContent;
