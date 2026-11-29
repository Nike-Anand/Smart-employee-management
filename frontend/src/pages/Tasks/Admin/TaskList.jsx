import React, { useEffect, useMemo, useState } from "react";
import { Form } from "react-bootstrap";
import { FiMessageSquare, FiPaperclip } from "react-icons/fi";
import { apiCall } from "../../../api";
import { DataTable, StatusBadge } from "../../../components/ui";
import TaskFilesModal from "../Employee/TaskFilesModal";
import TaskDetailsModal from "../Employee/TaskDetailsModal";

const TaskList = ({ endpoint = "/tasks/admin/list.php" }) => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [group, setGroup] = useState("");
  const [filesTask, setFilesTask] = useState(null);
  const [commentsTask, setCommentsTask] = useState(null);

  useEffect(() => {
    setLoading(true);
    apiCall("GET", endpoint).then((res) => {
      if (res.data && res.data.success) {
        setTasks(res.data.tasks || []);
        setError(null);
      } else {
        setError((res.data && res.data.message) || "Could not load tasks");
      }
    }).finally(() => setLoading(false));
  }, [endpoint]);

  const groups = useMemo(
    () => [...new Set(tasks.map((task) => task.group_name).filter(Boolean))],
    [tasks]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return tasks.filter((task) => {
      if (status && task.status !== status) return false;
      if (priority && String(task.priority || "medium") !== priority) return false;
      if (group && (task.group_name || "") !== group) return false;
      if (!term) return true;
      return [task.title, task.assignee_name, task.assigner_name, task.group_name]
        .some((value) => String(value || "").toLowerCase().includes(term));
    });
  }, [tasks, search, status, priority, group]);

  const columns = [
    { key: "title", header: "Task" },
    { key: "assignee_name", header: "Assignee", render: (row) => row.assignee_name || "—" },
    { key: "group_name", header: "Group", render: (row) => row.group_name || "—" },
    { key: "priority", header: "Priority", render: (row) => String(row.priority || "medium") },
    { key: "deadline", header: "Due", render: (row) => row.deadline || "—" },
    { key: "progress", header: "Progress", render: (row) => `${Number(row.progress) || 0}%` },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={String(row.status || "pending").replace("_", " ")} /> },
    {
      key: "actions",
      header: "",
      align: "end",
      render: (row) => (
        <div className="d-flex gap-1 justify-content-end">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            title="Comments"
            onClick={() => setCommentsTask(row)}
          >
            <FiMessageSquare className="me-1" /> Comments
          </button>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setFilesTask(row)}>
            <FiPaperclip className="me-1" /> Files
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="row g-2 mb-3">
        <div className="col-md-5">
          <Form.Control size="sm" type="search" placeholder="Search by task, assignee or group" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="col-md-3">
          <Form.Select size="sm" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="pending">Not started</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
          </Form.Select>
        </div>
        <div className="col-md-2">
          <Form.Select size="sm" value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Filter by priority">
            <option value="">All priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Form.Select>
        </div>
        <div className="col-md-2">
          <Form.Select size="sm" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Filter by group">
            <option value="">All groups</option>
            {groups.map((name) => <option key={name} value={name}>{name}</option>)}
          </Form.Select>
        </div>
      </div>
      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        emptyTitle="No tasks found"
        emptyMessage="Assign a task or change the filters."
      />
      {filesTask && <TaskFilesModal show task={filesTask} onClose={() => setFilesTask(null)} />}
      {commentsTask && (
        <TaskDetailsModal
          show
          task={{ ...commentsTask, note: commentsTask.description }}
          handleClose={() => setCommentsTask(null)}
        />
      )}
    </>
  );
};

export default TaskList;
