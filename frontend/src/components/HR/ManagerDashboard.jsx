import React, { useCallback, useEffect, useState } from "react";
import { apiCall } from '../../api';
import { useNavigate } from "react-router-dom";
import {
  FiCalendar,
  FiCheckSquare,
  FiFileText,
  FiUserX,
  FiUsers,
} from "react-icons/fi";
import { useAuth } from "../../context/AuthContext";
import { API_BASE_URL } from "../../api";
import PageErrorBoundary from "../../components/common/ErrorBoundary";
import {
  EmptyState,
  LoadingState,
  PageHeader,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
} from "../ui";
import { formatClock, formatLongDate } from "../../utils/timeHelpers";
import ClockWidget from "../attendance/ClockWidget";
import DashboardFeeds from "../dashboard/DashboardFeeds";
import { leaveStatusLabel } from "../../utils/leaveStatus";

const ManagerDashboard = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { user } = useAuth();
  const navigate = useNavigate();

  const fetchDashboardStats = useCallback(async () => {
    try {
      const { status, data } = await apiCall("GET", "/manager/dashboard_stats");
      if (status === 401) throw new Error("Session expired. Please log in again.");
      if (status === 403) throw new Error("You do not have access to this dashboard.");
      if (status === 0 || status >= 500) throw new Error(`Failed to load stats (${status || "offline"})`);
      if (!data.success) throw new Error(data.message || "Failed to load stats");
      setError(null);
      setStats(data.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardStats();
    const interval = setInterval(fetchDashboardStats, 30000);
    return () => clearInterval(interval);
  }, [fetchDashboardStats]);

  const cards = [
    { key: "team", label: "Team members", value: stats?.total_team_members, icon: <FiUsers />, tone: "info", path: "/manager/employees" },
    { key: "pending", label: "Pending leaves", value: stats?.pending_leaves, icon: <FiFileText />, tone: "warning", path: "/manager/leaves" },
    { key: "present", label: "Present today", value: stats?.present_today, icon: <FiCheckSquare />, tone: "success", path: "/manager/attendance" },
    { key: "absent", label: "Absent today", value: stats?.absent_today, icon: <FiUserX />, tone: "danger", path: "/manager/attendance" },
    { key: "leave", label: "On leave today", value: stats?.on_leave_today, icon: <FiCalendar />, tone: "neutral", path: "/manager/attendance" },
  ];

  const leaves = stats?.recent_leaves || [];
  const activity = stats?.recent_activity || [];
  const hasActivity = leaves.length > 0 || activity.length > 0;

  return (
    <PageErrorBoundary>
      <div className="ui-page">
        <PageHeader
          title={`Welcome, ${user?.name || "Manager"}`}
          subtitle={`${formatLongDate()} · ${formatClock()}`}
        />

        <ClockWidget />

        <DashboardFeeds />

        {error && (
          <div className="ui-banner ui-banner-warning">
            Unable to load dashboard stats: {error}
            <button type="button" className="btn btn-sm btn-outline-primary ms-3" onClick={fetchDashboardStats}>
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <LoadingState label="Loading dashboard…" />
        ) : (
          <StatGrid>
            {cards.map((card) => (
              <StatCard
                key={card.key}
                label={card.label}
                value={card.value ?? 0}
                icon={card.icon}
                tone={card.tone}
                onClick={() => navigate(card.path)}
              />
            ))}
          </StatGrid>
        )}

        <SectionCard title="Recent activity" description="Latest leave requests and attendance for your team.">
          {!hasActivity ? (
            <EmptyState
              title="No recent activity"
              message="Leave requests and attendance changes from your team will appear here."
            />
          ) : (
            <div className="d-flex flex-column">
              {leaves.map((leave) => (
                <div
                  key={`leave-${leave.id}`}
                  className="d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 border-bottom"
                >
                  <div>
                    <div className="ui-value">{leave.employee_name}</div>
                    <div className="ui-label mb-0">{leave.leave_type}</div>
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    <span className="ui-value ui-value-muted">
                      {leave.from_date} → {leave.to_date}
                    </span>
                    <StatusBadge status={leaveStatusLabel(leave)} />
                  </div>
                </div>
              ))}
              {activity.map((row) => (
                <div
                  key={`activity-${row.id}`}
                  className="d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 border-bottom"
                >
                  <div>
                    <div className="ui-value">{row.employee_name}</div>
                    <div className="ui-label mb-0">{row.date}</div>
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    <span className="ui-value ui-value-muted">
                      {row.check_in || "—"} → {row.check_out || "—"}
                    </span>
                    <StatusBadge status={row.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </PageErrorBoundary>
  );
};

export default ManagerDashboard;
