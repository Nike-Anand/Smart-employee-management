import React, { useCallback, useEffect, useState } from "react";
import { Button } from "react-bootstrap";
import { FiClock, FiLogIn, FiLogOut } from "react-icons/fi";
import { api } from "../../api";
import { SectionCard, StatusBadge } from "../ui";

const pad = (value) => String(value).padStart(2, "0");

const formatTimer = (totalSeconds) => {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
};

const formatMinutes = (minutes) => `${Math.floor(minutes / 60)}h ${pad(minutes % 60)}m`;

const ClockWidget = () => {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    const { data, error: err } = await api.getTimeStatus();
    setStatus(data);
    setError(err || "");
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleClock = async () => {
    setBusy(true);
    setError("");
    const result = status?.open ? await api.clockOut() : await api.clockIn();
    setBusy(false);
    if (!result.success) {
      setError(result.error || "Could not update the clock");
      return;
    }
    load();
  };

  const open = status?.open;
  const runningSeconds = open ? Math.max(0, Math.floor((now - new Date(open.clock_in).getTime()) / 1000)) : 0;
  const closedMinutes = Number(status?.closed_minutes || 0);
  const totalMinutes = closedMinutes + Math.floor(runningSeconds / 60);

  return (
    <SectionCard
      title="Time clock"
      description={status?.date ? `Today, ${status.date}` : "Server-recorded attendance"}
    >
      {error && (
        <div className="ui-banner ui-banner-danger mb-3">
          {error}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}

      <div className="d-flex flex-wrap align-items-center gap-4">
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
          <div className="ui-label mb-0">{open ? "Current session" : "No open session"}</div>
          <div className="fs-4 fw-semibold">{open ? formatTimer(runningSeconds) : "--:--:--"}</div>
        </div>

        <div>
          <div className="ui-label mb-0">Worked today</div>
          <div className="fs-5 fw-semibold d-flex align-items-center gap-2">
            <FiClock />
            {formatMinutes(Number.isFinite(totalMinutes) ? totalMinutes : 0)}
          </div>
        </div>

        <div>
          <div className="ui-label mb-0">Attendance</div>
          <StatusBadge status={status?.attendance?.status} fallback="Not marked yet" />
        </div>
      </div>
    </SectionCard>
  );
};

export default ClockWidget;
