import React, { useCallback, useEffect, useState } from "react";
import { FiCalendar, FiClock, FiCoffee, FiFileText } from "react-icons/fi";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api";
import {
  LoadingState,
  PageHeader,
  SectionCard,
  StatCard,
  StatGrid,
} from "../ui";
import { formatClock, formatLongDate, formatMonthKey } from "../../utils/timeHelpers";
import EmployeeTasksTable from "../../pages/Tasks/Employee/EmployeeTasksTable";
import ClockWidget from "../attendance/ClockWidget";
import DashboardFeeds from "../dashboard/DashboardFeeds";

const countByStatus = (rows, status) =>
  rows.filter((row) => String(row.status || "").toLowerCase() === status).length;

const EmployeeDashboard = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [loading, setLoading] = useState(true);

  const employeeId = user?.employee_id || user?.id || "";

  const load = useCallback(async () => {
    if (!employeeId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [profileResult, attendanceResult] = await Promise.all([
      api.getProfile(employeeId),
      api.getEmployeeAttendance(employeeId, formatMonthKey()),
    ]);
    setProfile(profileResult.data);
    setAttendance(attendanceResult.data || []);
    setLoading(false);
  }, [employeeId]);

  useEffect(() => {
    load();
  }, [load]);

  const displayName = profile?.name || user?.name || "there";
  const present = countByStatus(attendance, "present");
  const late = countByStatus(attendance, "late");
  const absent = countByStatus(attendance, "absent");

  return (
    <div className="ui-page">
      <PageHeader
        title={`Hello, ${displayName}`}
        subtitle={`${formatLongDate()} · ${formatClock()}`}
      />

      <ClockWidget />

      <DashboardFeeds />

      {loading ? (
        <LoadingState label="Loading your overview…" />
      ) : (
        <StatGrid>
          <StatCard
            label="Leave balance"
            value={profile?.leave_balance ?? 0}
            icon={<FiFileText />}
            tone="info"
          />
          <StatCard label="Present this month" value={present} icon={<FiCalendar />} tone="success" />
          <StatCard label="Late arrivals" value={late} icon={<FiClock />} tone="warning" />
          <StatCard label="Absent days" value={absent} icon={<FiCoffee />} tone="danger" />
        </StatGrid>
      )}

      <SectionCard
        title="My tasks"
        description="Tasks assigned to you with their current progress."
      >
        <EmployeeTasksTable />
      </SectionCard>
    </div>
  );
};

export default EmployeeDashboard;
