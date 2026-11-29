import React, { useCallback, useEffect, useState } from "react";
import { Button } from "react-bootstrap";
import {
  FiCalendar,
  FiCheckSquare,
  FiDollarSign,
  FiFolder,
  FiLayers,
  FiPlusCircle,
  FiUserPlus,
  FiUsers,
} from "react-icons/fi";
import { api } from "../../api";
import { LoadingState, PageHeader, SectionCard, StatCard, StatGrid } from "../ui";
import ClockWidget from "../attendance/ClockWidget";
import DashboardFeeds from "../dashboard/DashboardFeeds";
import { formatLongDate } from "../../utils/timeHelpers";

const DashboardContent = ({ setShowEmployeeModal, setShowGroupModal, setActiveTab }) => {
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

  const cards = [
    { key: "employees", label: "Total employees", value: stats?.totalEmployees, icon: <FiUsers />, tone: "info", tab: "employees" },
    { key: "departments", label: "Departments", value: stats?.totalDepartments, icon: <FiLayers />, tone: "success", tab: "departments" },
    { key: "groups", label: "Groups", value: stats?.totalGroups, icon: <FiFolder />, tone: "warning", tab: "groups" },
    { key: "attendance", label: "Attendance records", value: stats?.attendanceRecords, icon: <FiCalendar />, tone: "info", tab: "attendance" },
    { key: "tasks", label: "Tasks", value: stats?.tasks, icon: <FiCheckSquare />, tone: "neutral", tab: "tasks" },
    { key: "payroll", label: "Payroll reports", value: stats?.payrollReports, icon: <FiDollarSign />, tone: "danger", tab: "payroll" },
  ];

  return (
    <div className="ui-page">
      <PageHeader title="Admin Dashboard" subtitle={formatLongDate()} />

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
              onClick={() => setActiveTab?.(card.tab)}
            />
          ))}
        </StatGrid>
      )}

      <SectionCard
        title="Quick actions"
        description="Jump straight into the most common admin tasks."
      >
        <div className="d-flex flex-wrap gap-2">
          <Button onClick={() => setShowEmployeeModal(true)}>
            <FiUserPlus className="me-2" />
            Register employee
          </Button>
          <Button variant="success" onClick={() => setShowGroupModal(true)}>
            <FiPlusCircle className="me-2" />
            Create group
          </Button>
          <Button variant="outline-primary" onClick={() => setActiveTab?.("attendance")}>
            <FiCalendar className="me-2" />
            Attendance
          </Button>
          <Button variant="outline-primary" onClick={() => setActiveTab?.("leave")}>
            <FiCheckSquare className="me-2" />
            Leave requests
          </Button>
        </div>
      </SectionCard>
    </div>
  );
};

export default DashboardContent;
