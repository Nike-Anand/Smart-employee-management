import React, { useCallback, useEffect, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiRefreshCw } from "react-icons/fi";
import { api } from "../../api";
import {
  DataTable,
  PageHeader,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
} from "../ui";
import RegularizationQueue from "../attendance/RegularizationQueue";
import { formatIsoDate } from "../../utils/timeHelpers";

const formatDuration = (minutes) => {
  const value = Number(minutes) || 0;
  return `${Math.floor(value / 60)}h ${String(value % 60).padStart(2, "0")}m`;
};

const HrTimeTracking = () => {
  const [date, setDate] = useState(formatIsoDate());
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [recomputing, setRecomputing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await api.getTimeLogs({ date });
    setLogs(data);
    setError(err);
    setLoading(false);
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  const recompute = async () => {
    setRecomputing(true);
    setActionError("");
    setNotice("");
    const result = await api.recomputeAttendance({ month: date.slice(0, 7) });
    setRecomputing(false);
    if (!result.success) {
      setActionError(result.error || "Attendance could not be recomputed");
      return;
    }
    const counts = result.counts || {};
    setNotice(
      `Attendance recomputed: ${counts.present || 0} present, ${counts.late || 0} late, ${counts.half_day || 0} half-day, ${counts.absent || 0} absent, ${counts.on_leave || 0} on leave.`
    );
    load();
  };

  const closedLogs = logs.filter((log) => log.clock_out);
  const totalMinutes = closedLogs.reduce((sum, log) => sum + Number(log.duration_minutes || 0), 0);
  const openSessions = logs.filter((log) => !log.clock_out).length;

  const columns = [
    { key: "employee_name", header: "Employee" },
    { key: "employee_id", header: "Employee ID" },
    { key: "date", header: "Date" },
    {
      key: "clock_in",
      header: "Clock in",
      render: (row) => (row.clock_in ? new Date(row.clock_in).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "—"),
    },
    {
      key: "clock_out",
      header: "Clock out",
      render: (row) => (row.clock_out ? new Date(row.clock_out).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "Running…"),
    },
    { key: "duration_minutes", header: "Duration", render: (row) => formatDuration(row.duration_minutes) },
    {
      key: "status",
      header: "Status",
      render: (row) => <StatusBadge status={row.clock_out ? "Completed" : "Running"} />,
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Time Tracking"
        subtitle="Clock-in/out sessions for every employee, plus attendance corrections."
        actions={
          <div className="d-flex flex-wrap gap-2">
            <Form.Control
              size="sm"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              style={{ maxWidth: 180 }}
            />
            <Button size="sm" variant="outline-primary" onClick={recompute} disabled={recomputing}>
              <FiRefreshCw className="me-1" />
              {recomputing ? "Recomputing…" : "Recompute month"}
            </Button>
          </div>
        }
      />

      {notice && (
        <div className="ui-banner ui-banner-success">
          {notice}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </div>
      )}
      {actionError && (
        <div className="ui-banner ui-banner-danger">
          {actionError}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setActionError("")}>
            Dismiss
          </button>
        </div>
      )}

      <StatGrid>
        <StatCard label="Sessions today" value={logs.length} tone="info" />
        <StatCard label="Closed sessions" value={closedLogs.length} tone="success" />
        <StatCard label="Running now" value={openSessions} tone="warning" />
        <StatCard label="Total logged" value={formatDuration(totalMinutes)} tone="neutral" />
      </StatGrid>

      <SectionCard title={`Time logs — ${date}`} description="Each clock-in/out pair is one session.">
        <DataTable
          columns={columns}
          rows={logs}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={load}
          emptyTitle="No sessions on this date"
          emptyMessage="Employees who clock in will appear here."
        />
      </SectionCard>

      <RegularizationQueue />
    </div>
  );
};

export default HrTimeTracking;
