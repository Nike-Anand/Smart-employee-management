import React, { useCallback, useEffect, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiDownload, FiUpload } from "react-icons/fi";
import { api } from "../../../api";
import { DataTable, ModalShell } from "../../../components/ui";

const TaskFilesModal = ({ show, task, onClose }) => {
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!task?.id) return;
    setLoading(true);
    const result = await api.getTaskAttachments(task.id);
    setAttachments(result.data);
    setError(result.error || "");
    setLoading(false);
  }, [task]);

  useEffect(() => {
    if (show) load();
  }, [show, load]);

  const upload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError("");
    const result = await api.uploadTaskAttachment(task.id, file);
    setBusy(false);
    event.target.value = "";
    if (!result.success) {
      setError(result.error);
      return;
    }
    load();
  };

  const columns = [
    { key: "original_name", header: "File" },
    { key: "size", header: "Size", render: (row) => `${Math.max(1, Math.round(Number(row.size) / 1024))} KB` },
    { key: "created_at", header: "Uploaded", render: (row) => new Date(row.created_at).toLocaleString("en-GB") },
    {
      key: "actions",
      header: "",
      align: "end",
      render: (row) => (
        <Button size="sm" variant="outline-secondary" href={api.attachmentUrl(row.id)} target="_blank" rel="noreferrer">
          <FiDownload className="me-1" /> Download
        </Button>
      ),
    },
  ];

  return (
    <ModalShell show={show} title={`Files — ${task?.title || ""}`} description="PDF, images, text, DOCX or XLSX up to 5 MB." onHide={onClose}>
      {error && <div className="ui-banner ui-banner-danger mb-3">{error}</div>}
      <Form.Group className="mb-3">
        <Form.Label className="ui-label">Upload a file</Form.Label>
        <Form.Control type="file" size="sm" onChange={upload} disabled={busy || !task} accept=".pdf,.png,.jpg,.jpeg,.txt,.docx,.xlsx" />
      </Form.Group>
      <DataTable columns={columns} rows={attachments} rowKey={(row) => row.id} loading={loading} emptyTitle="No files attached" emptyMessage="Upload a file to share it with the assignee." />
    </ModalShell>
  );
};

export default TaskFilesModal;
