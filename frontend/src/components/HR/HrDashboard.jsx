import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiCalendar,
  FiCheckSquare,
  FiDollarSign,
  FiFileText,
  FiFolder,
  FiUserCheck,
  FiUsers,
} from "react-icons/fi";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api";
import { LoadingState, PageHeader, SectionCard, StatCard, StatGrid } from "../ui";
import ClockWidget from "../attendance/ClockWidget";
import DashboardFeeds from "../dashboard/DashboardFeeds";
import { formatClock, formatLongDate } from "../../utils/timeHelpers";

const HrDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await api.getStats();
    setStats(data);
    setError(err);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const displayName =
    user?.name ||
    (user?.email
      ? user.email
          .split("@")[0]
          .split(/[._-]/)
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
          .join(" ")
      : "HR");

  const cards = [
    { key: "employees", label: "Total employees", value: stats?.totalEmployees, icon: <FiUsers />, tone: "info", path: "/hr/employees" },
    { key: "active", label: "Active employees", value: stats?.activeEmployees, icon: <FiUserCheck />, tone: "success", path: "/hr/employees" },
    { key: "pending", label: "Pending leave", value: stats?.pendingLeaves, icon: <FiFileText />, tone: "warning", path: "/hr/leave-requests" },
    { key: "present", label: "Present today", value: stats?.presentToday, icon: <FiCalendar />, tone: "success", path: "/hr/attendance" },
    { key: "departments", label: "Departments", value: stats?.totalDepartments, icon: <FiFolder />, tone: "neutral", path: "/hr/departments" },
    { key: "tasks", label: "Tasks", value: stats?.tasks, icon: <FiCheckSquare />, tone: "info", path: "/hr/tasks" },
    { key: "payroll", label: "Payroll reports", value: stats?.payrollReports, icon: <FiDollarSign />, tone: "danger", path: "/hr/payroll" },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title={`Hello, ${displayName}`}
        subtitle={`${formatLongDate()} · ${formatClock()}`}
      />

      <ClockWidget />

      <DashboardFeeds />

      {error && (
        <div className="ui-banner ui-banner-warning">
          Some dashboard figures could not be loaded ({error}).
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

      <SectionCard title="Shortcuts" description="Frequently used HR tools.">
        <div className="d-flex flex-wrap gap-2">
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => navigate("/hr/employees")}>
            Employee directory
          </button>
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => navigate("/hr/attendance")}>
            Attendance
          </button>
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => navigate("/hr/time-tracking")}>
            Time tracking
          </button>
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => navigate("/hr/leave-requests")}>
            Leave approvals
          </button>
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => navigate("/hr/payroll")}>
            Payroll
          </button>
        </div>
      </SectionCard>
    </div>
  );
};

export default HrDashboard;
