import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Form, InputGroup } from "react-bootstrap";
import {
  FiUsers, FiClock, FiBriefcase, FiBarChart2, FiDownload, FiSearch,
  FiRefreshCw, FiChevronDown, FiChevronRight, FiCoffee, FiSun,
} from "react-icons/fi";
import * as XLSX from "xlsx";
import { api } from "../../api";
import { EmptyState, LoadingState, PageHeader, SectionCard, StatCard, StatGrid } from "../ui";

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
  String(name || "?").split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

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
    return [localKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)), localKey(new Date(now.getFullYear(), now.getMonth(), 0))];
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
  const [expanded, setExpanded] = useState(() => new Set());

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

  const projectList = report?.projects || [];
  const projectById = useMemo(() => {
    const map = new Map();
    (report?.projects || []).forEach((project) => map.set(String(project.id), project));
    return map;
  }, [report]);

  const rows = useMemo(() => {
    const list = report?.rows || [];
    let result = list;
    if (projectFilter) {
      result = result.filter((row) => row.projects?.[projectFilter]);
    }
    const term = search.trim().toLowerCase();
    if (term) {
      result = result.filter((row) =>
        [row.employee_name, row.employee_id].some((value) => String(value || "").toLowerCase().includes(term))
      );
    }
    return result;
  }, [report, search, projectFilter]);

  const totals = report?.totals || { employees: 0, minutes: 0, activeProjects: 0, avgHours: 0 };

  const toggle = (key) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const projectBreakdown = (row) =>
    Object.entries(row.projects || {})
      .map(([id, bucket]) => ({
        id,
        project: projectById.get(String(id)),
        minutes: Number(bucket?.minutes) || 0,
        break: Number(bucket?.break) || 0,
        lunch: Number(bucket?.lunch) || 0,
      }))
      .filter((entry) => !projectFilter || String(entry.id) === String(projectFilter))
      .sort((a, b) => b.minutes - a.minutes);

  const exportWorkbook = () => {
    if (!report) return;
    const data = [];
    rows.forEach((row) => {
      const breakdown = projectBreakdown(row);
      const base = {
        Employee: row.employee_name,
        ID: row.employee_id,
        Date: formatDate(row.date),
        Lunch: formatMinutes(row.lunch),
        Break: formatMinutes(row.break),
        Total: formatMinutes(row.total),
      };
      if (breakdown.length === 0) {
        data.push({ ...base, Project: "No project", Hours: formatMinutes(row.other || row.total) });
      } else {
        breakdown.forEach((entry) => {
          data.push({
            ...base,
            Project: entry.project ? `${entry.project.code} - ${entry.project.name}` : `Project ${entry.id}`,
            Hours: formatMinutes(entry.minutes),
          });
        });
        if (row.other) data.push({ ...base, Project: "Other", Hours: formatMinutes(row.other) });
      }
    });
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(data.length ? data : [{ note: "no data" }]), "Project hours");
    XLSX.writeFile(book, `Project_report_${from}_${to}.xlsx`);
  };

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
            <Form.Control size="sm" type="date" value={from} onChange={(e) => { setPreset("custom"); setFrom(e.target.value); }} />
          </div>
          <div className="col-md-4">
            <label className="ui-label">To date</label>
            <Form.Control size="sm" type="date" value={to} onChange={(e) => { setPreset("custom"); setTo(e.target.value); }} />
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
        description="Expand a row to see the project breakdown. Works for any number of projects."
        actions={
          <div className="d-flex flex-wrap gap-2">
            <Form.Select
              size="sm"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              style={{ maxWidth: 220 }}
              aria-label="Filter by project"
            >
              <option value="">All projects</option>
              {projectList.map((project) => (
                <option key={project.id} value={project.id}>{project.code} - {project.name}</option>
              ))}
            </Form.Select>
            <InputGroup size="sm" style={{ maxWidth: 220 }}>
              <InputGroup.Text><FiSearch /></InputGroup.Text>
              <Form.Control placeholder="Search employee…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </InputGroup>
          </div>
        }
      >
        {loading ? (
          <LoadingState label="Loading report…" />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No time logged in this range"
            message="Employees need to clock in with a project to appear here."
          />
        ) : (
          <div className="table-responsive">
            <table className="table align-middle ui-table mb-0">
              <thead>
                <tr>
                  <th style={{ width: 36 }} />
                  <th>Employee name</th>
                  <th>Date</th>
                  <th>Projects</th>
                  <th className="text-end"><FiSun className="me-1" />Lunch</th>
                  <th className="text-end"><FiCoffee className="me-1" />Break</th>
                  <th className="text-end">Total time</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const key = `${row.user_id}-${row.date}`;
                  const open = expanded.has(key);
                  const breakdown = projectBreakdown(row);
                  const projectCount = Object.keys(row.projects || {}).length;
                  const selected = projectFilter ? row.projects?.[projectFilter] : null;
                  const displayLunch = projectFilter ? Number(selected?.lunch) || 0 : row.lunch;
                  const displayBreak = projectFilter ? Number(selected?.break) || 0 : row.break;
                  const displayTotal = projectFilter ? Number(selected?.minutes) || 0 : row.total;
                  const selectedProject = projectFilter ? projectById.get(String(projectFilter)) : null;
                  return (
                    <React.Fragment key={key}>
                      <tr
                        role="button"
                        onClick={() => toggle(key)}
                        style={{ cursor: "pointer" }}
                        aria-expanded={open}
                      >
                        <td>{open ? <FiChevronDown /> : <FiChevronRight />}</td>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <span className="ui-avatar d-inline-flex align-items-center justify-content-center fw-semibold" style={{ width: 30, height: 30, borderRadius: "50%", fontSize: "0.66rem" }}>
                              {initials(row.employee_name)}
                            </span>
                            <div>
                              <div className="ui-value">{row.employee_name}</div>
                              <div className="ui-label mb-0" style={{ fontSize: "0.62rem" }}>{row.employee_id}</div>
                            </div>
                          </div>
                        </td>
                        <td>{formatDate(row.date)}</td>
                        <td>
                          {projectFilter ? (
                            <span className="ui-value">{selectedProject ? `${selectedProject.code} · ${selectedProject.name}` : "Selected project"}</span>
                          ) : projectCount === 0 ? (
                            <span className="ui-value ui-value-muted">No project</span>
                          ) : (
                            <span className="ui-value">
                              {projectCount} {projectCount === 1 ? "project" : "projects"}
                              {row.other ? " + other" : ""}
                            </span>
                          )}
                        </td>
                        <td className="text-end">{displayLunch ? formatMinutes(displayLunch) : "–"}</td>
                        <td className="text-end">{displayBreak ? formatMinutes(displayBreak) : "–"}</td>
                        <td className="text-end"><strong>{formatMinutes(displayTotal)}</strong></td>
                      </tr>
                      {open && (
                        <tr>
                          <td />
                          <td colSpan={6} style={{ background: "#fafcfd" }}>
                            {breakdown.length === 0 && !row.other ? (
                              <span className="ui-value ui-value-muted">No project time recorded.</span>
                            ) : (
                              <div className="d-flex flex-column gap-2">
                                {breakdown.map((entry) => (
                                  <div key={entry.id}>
                                    <div className="d-flex justify-content-between" style={{ maxWidth: 520 }}>
                                      <span className="ui-value">
                                        {entry.project ? `${entry.project.code} · ${entry.project.name}` : `Project ${entry.id}`}
                                      </span>
                                      <span className="ui-value ui-value-muted">{formatMinutes(entry.minutes)}</span>
                                    </div>
                                    {(entry.lunch > 0 || entry.break > 0) && (
                                      <div className="d-flex gap-3" style={{ maxWidth: 520 }}>
                                        <span className="ui-label mb-0" style={{ fontSize: "0.62rem" }}><FiSun size={11} className="me-1" />Lunch {formatMinutes(entry.lunch)}</span>
                                        <span className="ui-label mb-0" style={{ fontSize: "0.62rem" }}><FiCoffee size={11} className="me-1" />Break {formatMinutes(entry.break)}</span>
                                      </div>
                                    )}
                                  </div>
                                ))}
                                {row.other > 0 && (
                                  <div>
                                    <div className="d-flex justify-content-between" style={{ maxWidth: 520 }}>
                                      <span className="ui-value">Other (no project)</span>
                                      <span className="ui-value ui-value-muted">{formatMinutes(row.other)}</span>
                                    </div>
                                    {(row.otherLunch > 0 || row.otherBreak > 0) && (
                                      <div className="d-flex gap-3" style={{ maxWidth: 520 }}>
                                        <span className="ui-label mb-0" style={{ fontSize: "0.62rem" }}><FiSun size={11} className="me-1" />Lunch {formatMinutes(row.otherLunch)}</span>
                                        <span className="ui-label mb-0" style={{ fontSize: "0.62rem" }}><FiCoffee size={11} className="me-1" />Break {formatMinutes(row.otherBreak)}</span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Generate Report" description="Select project and period to generate a detailed report.">
        <div className="row g-3 align-items-end">
          <div className="col-md-4">
            <label className="ui-label">Project</label>
            <Form.Select size="sm" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
              <option value="">All Projects</option>
              {projectList.map((project) => (
                <option key={project.id} value={project.id}>{project.code} - {project.name}</option>
              ))}
            </Form.Select>
          </div>
          <div className="col-md-4">
            <label className="ui-label">Period</label>
            <Form.Control size="sm" type="month" value={genMonth} onChange={(e) => setGenMonth(e.target.value)} />
          </div>
          <div className="col-md-4 d-flex gap-2 align-items-center">
            <Button
              size="sm"
              variant="outline-primary"
              className="d-inline-flex align-items-center gap-1"
              onClick={() => {
                if (genMonth) {
                  const [year, month] = genMonth.split("-").map(Number);
                  setFrom(`${genMonth}-01`);
                  setTo(localKey(new Date(year, month, 0)));
                  setPreset("custom");
                }
                load();
              }}
              disabled={loading}
            >
              {loading ? <FiRefreshCw /> : <FiBarChart2 />} Generate Report
            </Button>
          </div>
        </div>
        <div className="mt-3 pt-3 border-top">
          <div className="ui-label">Report includes</div>
          <div className="d-flex flex-wrap gap-3">
            <span className="ui-value ui-value-muted">✓ Employee-wise project hours</span>
            <span className="ui-value ui-value-muted">✓ Total working hours</span>
            <span className="ui-value ui-value-muted">✓ Lunch &amp; break, tracked separately</span>
          </div>
        </div>
      </SectionCard>
    </div>
  );
};

export default ReportsPage;
