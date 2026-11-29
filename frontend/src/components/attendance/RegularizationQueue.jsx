import React, { useCallback, useEffect, useState } from "react";
import { Button } from "react-bootstrap";
import { FiCheck, FiX } from "react-icons/fi";
import { api } from "../../api";
import {
  ConfirmDialog,
  DataTable,
  SectionCard,
  StatusBadge,
} from "../ui";

const RegularizationQueue = ({ title = "Attendance corrections" }) => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await api.getRegularizations({ status: "pending" });
    setRequests(data);
    setError(err);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async () => {
    if (!action) return;
    setBusy(true);
    setActionError("");
    const result = await api.decideRegularization({ id: action.request.id, action: action.type });
    setBusy(false);
    setAction(null);
    if (!result.success) {
      setActionError(result.error || "Decision could not be saved");
      return;
    }
    setNotice(result.message || "Request updated");
    load();
  };

  const columns = [
    { key: "employee_name", header: "Employee" },
    { key: "attendance_date", header: "Date" },
    {
      key: "requested",
      header: "Requested",
      render: (row) => `${row.requested_check_in || "—"} → ${row.requested_check_out || "—"}`,
    },
    { key: "reason", header: "Reason", render: (row) => row.reason || "—" },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "Actions",
      align: "end",
      render: (row) => (
        <div className="d-flex justify-content-end gap-2">
          <Button size="sm" variant="outline-success" onClick={() => setAction({ type: "approve", request: row })}>
            <FiCheck className="me-1" />
            Approve
          </Button>
          <Button size="sm" variant="outline-danger" onClick={() => setAction({ type: "reject", request: row })}>
            <FiX className="me-1" />
            Reject
          </Button>
        </div>
      ),
    },
  ];

  return (
    <SectionCard title={title} description="Requests to correct a missing or wrong attendance record.">
      {notice && (
        <div className="ui-banner ui-banner-success mb-3">
          {notice}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </div>
      )}
      {actionError && (
        <div className="ui-banner ui-banner-danger mb-3">
          {actionError}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setActionError("")}>
            Dismiss
          </button>
        </div>
      )}

      <DataTable
        columns={columns}
        rows={requests}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        onRetry={load}
        emptyTitle="No pending corrections"
        emptyMessage="Employee regularization requests will appear here."
      />

      <ConfirmDialog
        show={Boolean(action)}
        title={action?.type === "approve" ? "Approve correction" : "Reject correction"}
        message={`${action?.type === "approve" ? "Approve" : "Reject"} ${action?.request?.employee_name || "this employee"}'s correction for ${action?.request?.attendance_date || ""}?`}
        confirmLabel={action?.type === "approve" ? "Approve" : "Reject"}
        variant={action?.type === "approve" ? "success" : "danger"}
        busy={busy}
        onConfirm={decide}
        onCancel={() => setAction(null)}
      />
    </SectionCard>
  );
};

export default RegularizationQueue;
