import React, { useCallback, useEffect, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";
import { api } from "../../api";
import {
  Badge,
  ConfirmDialog,
  DataTable,
  FormActions,
  FormField,
  FormFieldGrid,
  ModalShell,
  PageHeader,
  SectionCard,
} from "../ui";

const EMPTY_FORM = { title: "", message: "", audience: "all" };

const AnnouncementsContent = () => {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await api.getAnnouncements();
    setAnnouncements(data);
    setError(err);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setActionError("");
    setShowModal(true);
  };

  const openEdit = (announcement) => {
    setEditing(announcement);
    setForm({
      title: announcement.title || "",
      message: announcement.message || "",
      audience: announcement.audience || "all",
    });
    setActionError("");
    setShowModal(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setActionError("");
    const { success, error: err } = await api.saveAnnouncement({
      ...form,
      ...(editing ? { id: editing.id } : {}),
    });
    setSaving(false);
    if (!success) {
      setActionError(err || "Announcement could not be saved");
      return;
    }
    setShowModal(false);
    setEditing(null);
    setForm(EMPTY_FORM);
    setNotice(editing ? "Announcement updated" : "Announcement published");
    load();
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    const { success, error: err } = await api.saveAnnouncement({ id: pendingDelete.id });
    setDeleting(false);
    setPendingDelete(null);
    if (!success) {
      setActionError(err || "Announcement could not be deleted");
      return;
    }
    setNotice("Announcement deleted");
    load();
  };

  const columns = [
    { key: "title", header: "Title" },
    {
      key: "message",
      header: "Message",
      render: (row) => (
        <span className="ui-value ui-value-muted" title={row.message}>
          {String(row.message || "").slice(0, 90)}
          {String(row.message || "").length > 90 ? "…" : ""}
        </span>
      ),
    },
    {
      key: "audience",
      header: "Audience",
      render: (row) => <Badge tone="info">{String(row.audience || "all").toUpperCase()}</Badge>,
    },
    { key: "created_by_name", header: "Published by", render: (row) => row.created_by_name || "—" },
    {
      key: "created_at",
      header: "Published",
      render: (row) => (row.created_at ? new Date(row.created_at).toLocaleDateString("en-GB") : "—"),
    },
    {
      key: "actions",
      header: "Actions",
      align: "end",
      render: (row) => (
        <div className="d-flex justify-content-end gap-2">
          <Button size="sm" variant="outline-secondary" onClick={() => openEdit(row)}>
            <FiEdit2 className="me-1" />
            Edit
          </Button>
          <Button size="sm" variant="outline-danger" onClick={() => setPendingDelete(row)}>
            <FiTrash2 />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Announcements"
        subtitle="Company notices shown to everyone, a department or a role."
        actions={
          <Button size="sm" onClick={openCreate}>
            <FiPlus className="me-1" />
            New announcement
          </Button>
        }
      />

      {notice && (
        <div className="ui-banner ui-banner-success">
          {notice}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </div>
      )}
      {actionError && (
        <div className="ui-banner ui-banner-danger">
          {actionError}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setActionError("")}>
            Dismiss
          </button>
        </div>
      )}

      <SectionCard title="Published announcements" description={`${announcements.length} announcement${announcements.length === 1 ? "" : "s"}.`}>
        <DataTable
          columns={columns}
          rows={announcements}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={load}
          emptyTitle="No announcements yet"
          emptyMessage="Publish a notice to inform employees."
        />
      </SectionCard>

      <ModalShell
        show={showModal}
        title={editing ? "Edit announcement" : "New announcement"}
        onHide={() => setShowModal(false)}
        footer={
          <>
            <Button variant="outline-secondary" size="sm" onClick={() => setShowModal(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="announcement-form" size="sm" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Publish"}
            </Button>
          </>
        }
      >
        <Form id="announcement-form" onSubmit={handleSubmit}>
          <FormFieldGrid>
            <FormField label="Title" wide>
              <Form.Control
                size="sm"
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                required
              />
            </FormField>
            <FormField label="Message" wide>
              <Form.Control
                as="textarea"
                rows={4}
                value={form.message}
                onChange={(event) => setForm({ ...form, message: event.target.value })}
                required
              />
            </FormField>
            <FormField label="Audience">
              <Form.Select
                size="sm"
                value={form.audience}
                onChange={(event) => setForm({ ...form, audience: event.target.value })}
              >
                <option value="all">Everyone</option>
                <option value="department">Department</option>
                <option value="role">Role</option>
              </Form.Select>
            </FormField>
          </FormFieldGrid>
          <FormActions>
            <span className="ui-value ui-value-muted">Publishing also sends an in-app notification.</span>
          </FormActions>
        </Form>
      </ModalShell>

      <ConfirmDialog
        show={Boolean(pendingDelete)}
        title="Delete announcement"
        message={`Delete "${pendingDelete?.title || ""}"?`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};

export default AnnouncementsContent;
