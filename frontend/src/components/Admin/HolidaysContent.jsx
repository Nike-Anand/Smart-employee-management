import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiCalendar, FiEdit2, FiList, FiPlus, FiTrash2 } from "react-icons/fi";
import { api } from "../../api";
import {
  Calendar,
  ConfirmDialog,
  DataTable,
  FormActions,
  FormField,
  FormFieldGrid,
  ModalShell,
  PageHeader,
  SectionCard,
  TabBar,
} from "../ui";
import { holidayEvents } from "../../utils/calendarEvents";

const EMPTY_FORM = { holiday_name: "", date: "", description: "" };

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const HolidaysContent = () => {
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState("");
  const [view, setView] = useState("calendar");
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await api.getHolidays();
    setHolidays(data);
    setError(err);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const calendarEvents = useMemo(() => holidayEvents(holidays), [holidays]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setActionError("");
    setShowModal(true);
  };

  const openEdit = (holiday) => {
    setEditing(holiday);
    setForm({
      holiday_name: holiday.holiday_name || holiday.name || "",
      date: holiday.date || "",
      description: holiday.description || "",
    });
    setActionError("");
    setShowModal(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setActionError("");
    const { success, error: err } = await api.saveHoliday({
      ...form,
      ...(editing ? { id: editing.id } : {}),
    });
    setSaving(false);
    if (!success) {
      setActionError(err || "Holiday could not be saved");
      return;
    }
    setShowModal(false);
    setEditing(null);
    setForm(EMPTY_FORM);
    load();
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    const { success, error: err } = await api.saveHoliday({ id: pendingDelete.id });
    setDeleting(false);
    setPendingDelete(null);
    if (!success) {
      setActionError(err || "Holiday could not be deleted");
      return;
    }
    load();
  };

  const columns = [
    { key: "holiday_name", header: "Holiday", render: (row) => row.holiday_name || row.name || "—" },
    { key: "date", header: "Date", render: (row) => formatDate(row.date) },
    { key: "description", header: "Description", render: (row) => row.description || "—" },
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
            <FiTrash2 className="me-1" />
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Holidays"
        subtitle="Company holidays are excluded from leave counts and absent marking."
        actions={
          <Button size="sm" onClick={openCreate}>
            <FiPlus className="me-1" />
            Add holiday
          </Button>
        }
      />

      <TabBar
        tabs={[
          { id: "calendar", label: "Calendar", icon: <FiCalendar /> },
          { id: "list", label: "List", icon: <FiList /> },
        ]}
        active={view}
        onChange={setView}
      />

      {actionError && (
        <div className="ui-banner ui-banner-danger">
          {actionError}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setActionError("")}>
            Dismiss
          </button>
        </div>
      )}

      {view === "calendar" ? (
        <SectionCard
          title="Holiday calendar"
          description="National, company and optional holidays shown on the month grid."
        >
          <Calendar
            events={calendarEvents}
            legend={[{ label: "Holiday", tone: "purple" }]}
            loading={loading}
            emptyLabel="No holidays this month — add one to get started."
          />
        </SectionCard>
      ) : (
        <SectionCard title="Holiday calendar" description="National, company and optional holidays.">
          <DataTable
            columns={columns}
            rows={holidays}
            loading={loading}
            error={error}
            onRetry={load}
            emptyTitle="No holidays configured"
            emptyMessage="Add the first holiday so leave and attendance calculations can skip it."
          />
        </SectionCard>
      )}

      <ModalShell
        show={showModal}
        title={editing ? "Edit holiday" : "Add holiday"}
        onHide={() => setShowModal(false)}
        footer={
          <>
            <Button variant="outline-secondary" size="sm" onClick={() => setShowModal(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="holiday-form" size="sm" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Create holiday"}
            </Button>
          </>
        }
      >
        <Form id="holiday-form" onSubmit={handleSubmit}>
          <FormFieldGrid>
            <FormField label="Holiday name">
              <Form.Control
                size="sm"
                type="text"
                value={form.holiday_name}
                onChange={(event) => setForm({ ...form, holiday_name: event.target.value })}
                required
              />
            </FormField>
            <FormField label="Date">
              <Form.Control
                size="sm"
                type="date"
                value={form.date}
                onChange={(event) => setForm({ ...form, date: event.target.value })}
                required
              />
            </FormField>
            <FormField label="Description" wide>
              <Form.Control
                as="textarea"
                rows={2}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </FormField>
          </FormFieldGrid>
          <FormActions>
            <span className="ui-value ui-value-muted">Holidays apply to every role.</span>
          </FormActions>
        </Form>
      </ModalShell>

      <ConfirmDialog
        show={Boolean(pendingDelete)}
        title="Delete holiday"
        message={`Remove "${pendingDelete?.holiday_name || pendingDelete?.name || ""}"? Leave and attendance calculations will no longer skip this date.`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};

export default HolidaysContent;
