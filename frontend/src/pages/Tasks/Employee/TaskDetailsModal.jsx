import React, { useCallback, useEffect, useRef, useState } from "react";
import { Form } from "react-bootstrap";
import { FiSend } from "react-icons/fi";
import { api } from "../../../api";
import { ModalShell, StatusBadge } from "../../../components/ui";

const initialsOf = (name) =>
  String(name || "?")
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const TaskDetailsModal = ({ show, handleClose, task }) => {
  const [comments, setComments] = useState([]);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);

  const load = useCallback(async () => {
    if (!task?.id) return;
    setLoading(true);
    const result = await api.getTaskComments(task.id);
    setComments(result.data);
    setError(result.error || "");
    setLoading(false);
  }, [task]);

  useEffect(() => {
    if (show) load();
  }, [show, load]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [comments]);

  const submit = async (event) => {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;
    setBusy(true);
    const result = await api.addTaskComment(task.id, text);
    setBusy(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    setComments((current) => [...current, result.comment]);
    setBody("");
  };

  if (!task) return null;

  return (
    <ModalShell
      show={show}
      title={task.title}
      description={`Group: ${task.group_name || "—"} · Assigned ${task.assigned_at || "—"}`}
      onHide={handleClose}
    >
      <div className="d-flex flex-column gap-3">
        <div>
          <p className="ui-label mb-1">Description</p>
          <p className="mb-2" style={{ whiteSpace: "pre-wrap" }}>{task.note || task.description || "—"}</p>
          <div className="d-flex flex-wrap gap-3">
            <span className="ui-label mb-0">Deadline: <strong>{task.deadline || "—"}</strong></span>
            <span className="ui-label mb-0">Progress: <strong>{Number(task.progress) || 0}%</strong></span>
            <StatusBadge status={Number(task.progress) >= 100 ? "Completed" : "In progress"} />
          </div>
        </div>

        <hr className="my-1" />

        <div>
          <p className="ui-label mb-2">Discussion</p>
          <div
            ref={listRef}
            className="d-flex flex-column gap-2 mb-3 pe-1"
            style={{ maxHeight: 260, overflowY: "auto" }}
          >
            {loading ? (
              <p className="ui-value ui-value-muted mb-0">Loading comments…</p>
            ) : comments.length === 0 ? (
              <p className="ui-value ui-value-muted mb-0">
                No comments yet. Start the discussion — updates notify the assignee and the assigner.
              </p>
            ) : (
              comments.map((comment) => (
                <div key={comment.id} className="d-flex gap-2">
                  <span className="ui-avatar d-inline-flex align-items-center justify-content-center fw-semibold" style={{ width: 32, height: 32, borderRadius: "50%", color: "#fff", fontSize: "0.72rem", flexShrink: 0 }}>
                    {initialsOf(comment.author_name)}
                  </span>
                  <div className="flex-grow-1">
                    <div className="d-flex align-items-baseline gap-2">
                      <strong style={{ fontSize: "0.82rem" }}>{comment.author_name}</strong>
                      <span className="ui-label mb-0" style={{ fontSize: "0.68rem" }}>
                        {new Date(comment.created_at).toLocaleString("en-GB")}
                      </span>
                    </div>
                    <p className="mb-0" style={{ fontSize: "0.86rem", whiteSpace: "pre-wrap" }}>{comment.body}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          {error && <div className="ui-banner ui-banner-danger mb-2">{error}</div>}

          <Form onSubmit={submit} className="d-flex gap-2">
            <Form.Control
              size="sm"
              placeholder="Write a comment…"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              maxLength={2000}
            />
            <Button
              as="button"
              type="submit"
              size="sm"
              variant="primary"
              className="d-inline-flex align-items-center gap-1 flex-shrink-0"
              disabled={busy || !body.trim()}
            >
              <FiSend /> Send
            </Button>
          </Form>
        </div>
      </div>
    </ModalShell>
  );
};

export default TaskDetailsModal;
