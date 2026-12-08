import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Form, InputGroup } from "react-bootstrap";
import { FiUsers, FiClock, FiBriefcase, FiBarChart2, FiDownload, FiSearch, FiFileText, FiRefreshCw } from "react-icons/fi";
import * as XLSX from "xlsx";
import { api } from "../../api";
import { DataTable, PageHeader, SectionCard, StatCard, StatGrid } from "../ui";

const pad = (value) => String(value).padStart(2, "0");
const localKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const todayKey = () => localKey(new Date());

const monthStart = () => `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}-01`;

const formatMinutes = (minutes) => {
  const safe = Math.max(0, Math.round(Number(minutes) || 0));
  return `${Math.floor(safe / 60)}h ${pad(safe % 60)}m`;
};

const formatDate = (value) => {
  if (!value) return "—";
  const [y, m, d] = String(value).slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};

const initials = (name) =>
  String(name || "?")
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const presets = {
  today: () => [todayKey(), todayKey()],
  week: () => {
    const now = new Date();
    const start = new Date(now);
    start.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    return [localKey(start), todayKey()];
  },
  thisMonth: () => [monthStart(), todayKey()],
  lastMonth: () => {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    return [localKey(first), localKey(last)];
  },
  last30: () => {
    const now = new Date();
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    return [localKey(start), localKey(now)];
  },
};

const ReportsPage = () => {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(todayKey());
  const [preset, setPreset] = useState("thisMonth");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [genMonth, setGenMonth] = useState(monthStart().slice(0, 7));

  const load = useCallback(async () => {
    setLoading(true);
    const result = await api.getProjectReport({ from, to });
    setReport(result.data);
    setError(result.error);
    setLoading(false);
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const applyPreset = (value) => {
    setPreset(value);
    const range = presets[value]?.();
    if (range) {
      setFrom(range[0]);
      setTo(range[1]);
    }
  };

  const changeFrom = (value) => {
    setPreset("custom");
    setFrom(value);
  };
  const changeTo = (value) => {
    setPreset("custom");
    setTo(value);
  };

  const generate = () => {
    if (genMonth) {
      const [year, month] = genMonth.split("-").map(Number);
      const last = new Date(year, month, 0);
      setFrom(`${genMonth}-01`);
      setTo(localKey(last));
      setPreset("custom");
    }
    load();
  };

  const projectColumns = useMemo(() => {
    const projects = report?.projects || [];
    return projectFilter ? projects.filter((project) => String(project.id) === String(projectFilter)) : projects;
  }, [report, projectFilter]);

  const rows = useMemo(() => {
    const list = report?.rows || [];
    const term = search.trim().toLowerCase();
    if (!term) return list;
    return list.filter((row) =>
      [row.employee_name, row.employee_id].some((value) => String(value || "").toLowerCase().includes(term))
    );
  }, [report, search]);

  const columns = useMemo(() => {
    const base = [
      {
        key: "employee",
        header: "Employee name",
        render: (row) => (
          <div className="d-flex align-items-center gap-2">
            <span className="ui-avatar d-inline-flex align-items-center justify-content-center fw-semibold" style={{ width: 30, height: 30, borderRadius: "50%", fontSize: "0.66rem" }}>
              {initials(row.employee_name)}
            </span>
            <div>
              <div className="ui-value">{row.employee_name}</div>
              <div className="ui-label mb-0" style={{ fontSize: "0.62rem" }}>{row.employee_id}</div>
            </div>
          </div>
        ),
      },
      { key: "date", header: "Date", render: (row) => formatDate(row.date) },
    ];

    const projectHeaders = projectColumns.map((project) => ({
      key: `p-${project.id}`,
      header: (
        <span>
          {project.code}
          <br />
          <span className="text-muted" style={{ textTransform: "none", fontWeight: 500, fontSize: "0.66rem" }}>({project.name})</span>
        </span>
      ),
      render: (row) => {
        const minutes = row.projects?.[project.id] || 0;
        return minutes ? formatMinutes(minutes) : "–";
      },
    }));

    return [
      ...base,
      ...projectHeaders,
      { key: "other", header: "Other", render: (row) => (row.other ? formatMinutes(row.other) : "–") },
      { key: "total", header: "Total time", render: (row) => <strong>{formatMinutes(row.total)}</strong> },
    ];
  }, [projectColumns]);

  const exportWorkbook = () => {
    if (!report) return;
    const data = rows.map((row) => {
      const record = { Employee: row.employee_name, ID: row.employee_id, Date: formatDate(row.date) };
      projectColumns.forEach((project) => {
        record[`${project.code} (${project.name})`] = row.projects?.[project.id] ? formatMinutes(row.projects[project.id]) : "";
      });
      record.Other = row.other ? formatMinutes(row.other) : "";
      record.Total = formatMinutes(row.total);
      record["Break / Lunch"] = formatMinutes(row.break);
      return record;
    });
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(data.length ? data : [{ note: "no data" }]), "Project hours");
    XLSX.writeFile(book, `Project_report_${from}_${to}.xlsx`);
  };

  const totals = report?.totals || { employees: 0, hours: 0, activeProjects: 0, avgHours: 0, minutes: 0 };

  return (
    <div className="ui-page">
      <PageHeader
        title="Reports"
        subtitle="Track employee attendance, hours and project-wise work details."
        actions={
          <Button size="sm" variant="outline-primary" onClick={exportWorkbook} disabled={!report || rows.length === 0}>
            <FiDownload className="me-1" /> Export Excel
          </Button>
        }
      />

      <SectionCard title="Range" description="Pick a period or jump to a preset.">
        <div className="row g-3 align-items-end">
          <div className="col-md-4">
            <label className="ui-label">From date</label>
            <Form.Control size="sm" type="date" value={from} onChange={(e) => changeFrom(e.target.value)} />
          </div>
          <div className="col-md-4">
            <label className="ui-label">To date</label>
            <Form.Control size="sm" type="date" value={to} onChange={(e) => changeTo(e.target.value)} />
          </div>
          <div className="col-md-4">
            <label className="ui-label">Preset</label>
            <Form.Select size="sm" value={preset} onChange={(e) => applyPreset(e.target.value)}>
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="thisMonth">This Month</option>
              <option value="lastMonth">Last Month</option>
              <option value="last30">Last 30 Days</option>
              <option value="custom">Custom</option>
            </Form.Select>
          </div>
        </div>
      </SectionCard>

      {error && <div className="ui-banner ui-banner-danger">{error}</div>}

      <StatGrid>
        <StatCard label="Total Employees" value={totals.employees} icon={<FiUsers />} tone="info" />
        <StatCard label="Total Hours Worked" value={formatMinutes(totals.minutes)} icon={<FiClock />} tone="success" />
        <StatCard label="Active Projects" value={totals.activeProjects} icon={<FiBriefcase />} tone="warning" />
        <StatCard label="Avg. Work per Employee" value={`${totals.avgHours}h`} icon={<FiBarChart2 />} tone="purple" />
      </StatGrid>

      <SectionCard
        title="Employee Project-wise Summary"
        description="Hours per employee, day and project for the selected range."
        actions={
          <InputGroup size="sm" style={{ maxWidth: 260 }}>
            <InputGroup.Text><FiSearch /></InputGroup.Text>
            <Form.Control placeholder="Search employee…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </InputGroup>
        }
      >
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(row) => `${row.user_id}-${row.date}`}
          loading={loading}
          error={error}
          onRetry={load}
          emptyTitle="No time logged in this range"
          emptyMessage="Employees need to clock in with a project to appear here."
        />
      </SectionCard>

      <SectionCard title="Generate Report" description="Select project and period to generate a detailed report.">
        <div className="row g-3 align-items-end">
          <div className="col-md-4">
            <label className="ui-label">Project</label>
            <Form.Select size="sm" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
              <option value="">All Projects</option>
              {(report?.projects || []).map((project) => (
                <option key={project.id} value={project.id}>{project.code} - {project.name}</option>
              ))}
            </Form.Select>
          </div>
          <div className="col-md-4">
            <label className="ui-label">Period</label>
            <Form.Control size="sm" type="month" value={genMonth} onChange={(e) => setGenMonth(e.target.value)} />
          </div>
          <div className="col-md-4 d-flex gap-2 align-items-center">
            <Button size="sm" variant="outline-primary" className="d-inline-flex align-items-center gap-1" onClick={generate} disabled={loading}>
              {loading ? <FiRefreshCw /> : <FiBarChart2 />} Generate Report
            </Button>
          </div>
        </div>
        <div className="mt-3 pt-3 border-top">
          <div className="ui-label">Report includes</div>
          <div className="d-flex flex-wrap gap-3">
            <span className="ui-value ui-value-muted">✓ Employee-wise project hours</span>
            <span className="ui-value ui-value-muted">✓ Total working hours</span>
            <span className="ui-value ui-value-muted">✓ Break &amp; lunch details</span>
          </div>
          <span className="ui-value ui-value-muted d-inline-flex align-items-center gap-1 mt-1">
            <FiFileText /> Export to Excel from the top-right button.
          </span>
        </div>
      </SectionCard>
    </div>
  );
};

export default ReportsPage;
