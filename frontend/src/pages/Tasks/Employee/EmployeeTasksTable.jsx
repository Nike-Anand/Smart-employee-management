import React, { useCallback, useEffect, useState } from "react";
import { Button, Table } from "react-bootstrap";
import { API_BASE_URL, api } from "../../../api";
import { FiPaperclip } from "react-icons/fi";
import TaskFilesModal from "./TaskFilesModal";
import { EmptyState, ErrorState, LoadingState, StatusBadge } from "../../../components/ui";
import TaskDetailsModal from "./TaskDetailsModal";
import TaskProgressModal from "./TaskProgressModal";

const TaskFiles = ({ files }) => {
  const list = Array.isArray(files) ? files : [];
  if (!list.length) return <span className="ui-value ui-value-muted">None</span>;
  return (
    <div className="d-flex flex-column gap-1">
      {list.map((file, index) => (
        <a
          key={file || index}
          href={`${API_BASE_URL}/backend/api/assets/uploads/tasks/${file}`}
          target="_blank"
          rel="noreferrer"
          download
        >
          File {index + 1}
        </a>
      ))}
    </div>
  );
};

const EmployeeTasksTable = () => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [progressTask, setProgressTask] = useState(null);
  const [detailsTask, setDetailsTask] = useState(null);
  const [filesTask, setFilesTask] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await api.getMyTasks();
    setTasks(data || []);
    setError(err);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingState label="Loading tasks…" />;
  if (error) return <ErrorState title="Could not load tasks" message={error} onRetry={load} />;
  if (!tasks.length) {
    return <EmptyState title="No tasks assigned" message="Tasks assigned to you will appear here." />;
  }

  return (
    <>
      <div className="table-responsive">
        <Table hover className="align-middle mb-0">
          <thead>
            <tr>
              <th>#</th>
              <th>Title</th>
              <th>Deadline</th>
              <th>Assigned</th>
              <th>Progress</th>
              <th>Files</th>
              <th className="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task, index) => {
              const progress = Number(task.progress) || 0;
              return (
                <tr key={task.task_id || task.id || index}>
                  <td>{index + 1}</td>
                  <td className="ui-value">{task.title || "—"}</td>
                  <td>{task.deadline || "—"}</td>
                  <td>{task.assigned_at || "—"}</td>
                  <td>
                    <div className="d-flex align-items-center gap-2">
                      <StatusBadge status={progress >= 100 ? "Completed" : "In Progress"} />
                      <span className="ui-value">{progress}%</span>
                    </div>
                  </td>
                  <td><TaskFiles files={task.files} /></td>
                  <td className="text-end">
                    <Button
                      size="sm"
                      variant="outline-secondary"
                      className="me-2"
                      onClick={() => setDetailsTask(task)}
                    >
                      Details
                    </Button>
                    <Button size="sm" variant="outline-secondary" className="me-2" onClick={() => setFilesTask(task)}>
                      <FiPaperclip className="me-1" /> Files
                    </Button>
                    <Button size="sm" variant="outline-primary" onClick={() => setProgressTask(task)}>
                      Update progress
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </div>

      {progressTask && (
        <TaskProgressModal
          show
          handleClose={() => {
            setProgressTask(null);
            load();
          }}
          task={progressTask}
        />
      )}
      {filesTask && <TaskFilesModal show task={filesTask} onClose={() => setFilesTask(null)} />}
      {detailsTask && (
        <TaskDetailsModal
          show
          handleClose={() => setDetailsTask(null)}
          task={detailsTask}
          BASE_URL={API_BASE_URL}
        />
      )}
    </>
  );
};

export default EmployeeTasksTable;
