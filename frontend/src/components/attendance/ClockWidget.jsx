import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiClock, FiLogIn, FiLogOut, FiSun, FiCoffee, FiSquare } from "react-icons/fi";
import { api } from "../../api";
import { SectionCard, StatusBadge } from "../ui";

const pad = (value) => String(value).padStart(2, "0");

const formatTimer = (totalSeconds) => {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
};

const formatMinutes = (minutes) => {
  const safe = Math.max(0, Math.floor(minutes || 0));
  return `${Math.floor(safe / 60)}h ${pad(safe % 60)}m`;
};

const ClockWidget = () => {
  const [status, setStatus] = useState(null);
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const fetchedAt = useRef(Date.now());

  const applyStatus = (data) => {
    setStatus(data);
    fetchedAt.current = Date.now();
    if (data?.open && data?.project?.id) {
      setSelectedProject(String(data.project.id));
    }
  };

  const load = useCallback(async () => {
    const { data, error: err } = await api.getTimeStatus();
    applyStatus(data || null);
    setError(err || "");
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    api.getProjects().then((result) => {
      setProjects(result.data || []);
      setSelectedProject((current) => current || (result.data?.[0] ? String(result.data[0].id) : ""));
    });
  }, [load]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const open = status?.open;
  const onBreak = Boolean(status?.on_break);
  const sinceFetch = Math.max(0, Math.floor((now - fetchedAt.current) / 1000));
  const runningSeconds = open && !onBreak ? Number(status?.running_seconds || 0) + sinceFetch : Number(status?.running_seconds || 0);
  const breakSeconds = onBreak ? Number(status?.break_elapsed_seconds || 0) + sinceFetch : 0;
  const workedMinutes = Number(status?.total_minutes || 0) + (open && !onBreak ? Math.floor(sinceFetch / 60) : 0);
  const breakMinutes = Number(status?.break_minutes || 0);

  const run = async (action) => {
    setBusy(true);
    setError("");
    const result = await action();
    setBusy(false);
    if (!result.success) {
      setError(result.error || "Could not update the clock");
      return;
    }
    load();
  };

  const handleClock = () => {
    if (open) return run(() => api.clockOut());
    return run(() => api.clockIn(selectedProject ? Number(selectedProject) : undefined));
  };

  const handleProjectChange = async (event) => {
    const value = event.target.value;
    setSelectedProject(value);
    if (open) {
      await run(() => api.setSessionProject(value ? Number(value) : null));
    }
  };

  const currentProject = projects.find((project) => String(project.id) === String(status?.project?.id || selectedProject));

  return (
    <SectionCard
      title="Time clock"
      description={status?.date ? `Today, ${status.date}` : "Server-recorded attendance"}
    >
      {error && (
        <div className="ui-banner ui-banner-danger mb-3 d-flex justify-content-between align-items-center">
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}

      <div className="d-flex flex-wrap align-items-center gap-4 mb-3">
        <Button
          size="lg"
          variant={open ? "outline-danger" : "primary"}
          onClick={handleClock}
          disabled={busy || loading}
          className="d-inline-flex align-items-center gap-2"
        >
          {open ? <FiLogOut /> : <FiLogIn />}
          {busy ? "Working…" : open ? "Clock out" : "Clock in"}
        </Button>

        <div>
          <div className="ui-label mb-0">{open ? (onBreak ? "On break" : "Current session") : "No open session"}</div>
          <div className="fs-4 fw-semibold">
            {open ? formatTimer(onBreak ? runningSeconds : runningSeconds) : "--:--:--"}
          </div>
        </div>

        <div>
          <div className="ui-label mb-0">Worked today</div>
          <div className="fs-5 fw-semibold d-flex align-items-center gap-2">
            <FiClock />
            {formatMinutes(workedMinutes)}
          </div>
        </div>

        <div>
          <div className="ui-label mb-0">Break time</div>
          <div className="fs-5 fw-semibold d-flex align-items-center gap-2">
            <FiCoffee />
            {formatMinutes(breakMinutes + Math.floor(breakSeconds / 60))}
          </div>
        </div>

        <div>
          <div className="ui-label mb-0">Attendance</div>
          <StatusBadge status={status?.attendance?.status} fallback="Not marked yet" />
        </div>
      </div>

      <div className="d-flex flex-wrap align-items-center gap-3 border-top pt-3">
        <div style={{ minWidth: 260 }}>
          <div className="ui-label mb-1">Select Project</div>
          <Form.Select
            size="sm"
            value={selectedProject}
            onChange={handleProjectChange}
            disabled={busy || loading || projects.length === 0}
          >
            <option value="">No project</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.code} - {project.name}
              </option>
            ))}
          </Form.Select>
        </div>

        <div>
          <div className="ui-label mb-0">Project Tracker</div>
          <div className="fw-semibold" style={{ fontSize: "0.95rem" }}>
            {currentProject ? `${currentProject.code} - ${currentProject.name}` : "Not selected"}
          </div>
        </div>

        <div>
          <div className="ui-label mb-0">Project time</div>
          <div className="fs-5 fw-semibold d-flex align-items-center gap-2">
            <FiClock />
            {formatMinutes(status?.project_minutes || 0)}
          </div>
        </div>

        <div className="d-flex gap-2 ms-auto">
          {onBreak ? (
            <Button size="sm" variant="success" onClick={() => run(() => api.endBreak())} disabled={busy}>
              <FiSquare className="me-1" />
              End {status?.break_type === "lunch" ? "lunch" : "break"} · {formatTimer(breakSeconds)}
            </Button>
          ) : (
            <>
              <Button
                size="sm"
                variant="outline-secondary"
                onClick={() => run(() => api.startBreak("lunch"))}
                disabled={busy || !open}
                title={open ? "Start lunch" : "Clock in first"}
              >
                <FiSun className="me-1" /> Lunch
              </Button>
              <Button
                size="sm"
                variant="outline-secondary"
                onClick={() => run(() => api.startBreak("break"))}
                disabled={busy || !open}
                title={open ? "Start break" : "Clock in first"}
              >
                <FiCoffee className="me-1" /> Break
              </Button>
            </>
          )}
        </div>
      </div>
    </SectionCard>
  );
};

export default ClockWidget;
