import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../api";
import {
  Badge,
  DataTable,
  LoadingState,
  PageHeader,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
} from "../ui";

const HrTasks = () => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await api.getAdminTasks();
    setTasks(data);
    setError(err);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const completed = tasks.filter((task) => task.status === "completed").length;
  const inProgress = tasks.filter((task) => task.status === "in_progress").length;
  const pending = tasks.filter((task) => task.status === "pending").length;

  const columns = [
    { key: "title", header: "Task" },
    { key: "assignee_name", header: "Assignee", render: (row) => row.assignee_name || "—" },
    {
      key: "priority",
      header: "Priority",
      render: (row) => (
        <Badge tone={row.priority === "high" ? "danger" : row.priority === "low" ? "neutral" : "warning"}>
          {String(row.priority || "medium").toUpperCase()}
        </Badge>
      ),
    },
    { key: "deadline", header: "Due", render: (row) => row.deadline || "—" },
    {
      key: "progress",
      header: "Progress",
      render: (row) => <span className="ui-value">{Number(row.progress) || 0}%</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <StatusBadge status={String(row.status || "pending").replace("_", " ")} />,
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Tasks"
        subtitle="Tasks assigned across the organisation. Create and assign from the Admin task screen."
      />

      {loading ? (
        <LoadingState label="Loading tasks…" />
      ) : (
        <StatGrid>
          <StatCard label="Total tasks" value={tasks.length} tone="info" />
          <StatCard label="Completed" value={completed} tone="success" />
          <StatCard label="In progress" value={inProgress} tone="warning" />
          <StatCard label="Not started" value={pending} tone="neutral" />
        </StatGrid>
      )}

      <SectionCard title="All tasks" description="Live task progress from employees.">
        <DataTable
          columns={columns}
          rows={tasks}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={load}
          emptyTitle="No tasks yet"
          emptyMessage="Tasks assigned by an admin will appear here."
        />
      </SectionCard>
    </div>
  );
};

export default HrTasks;
