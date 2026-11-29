import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiCalendar, FiFileText, FiList, FiPlus, FiX } from "react-icons/fi";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api";
import {
  Badge,
  Calendar,
  ConfirmDialog,
  DataTable,
  FormActions,
  FormField,
  FormFieldGrid,
  ModalShell,
  PageHeader,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
  TabBar,
} from "../../components/ui";
import { leaveStatusLabel } from "../../utils/leaveStatus";
import { leaveEvents, holidayEvents, LEAVE_LEGEND } from "../../utils/calendarEvents";

const EMPTY_FORM = { leave_type_id: "", start_date: "", end_date: "", reason: "", half_day: false };

const MyLeave = () => {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [balances, setBalances] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [view, setView] = useState("calendar");
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancelRequest, setCancelRequest] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const employeeId = user?.employee_id || user?.id || "";

  const load = useCallback(async () => {
    setLoading(true);
    const [requestResult, typeResult, profileResult, balanceResult, holidayResult] = await Promise.all([
      api.getLeaveRequests(),
      api.getLeaveTypes(),
      employeeId ? api.getProfile(employeeId) : Promise.resolve({ data: null, error: null }),
      employeeId ? api.getLeaveBalances({ employeeId }) : Promise.resolve({ data: [], error: null }),
      api.getHolidays(),
    ]);
    setRequests(requestResult.data);
    setLeaveTypes(typeResult.data);
    setBalances(balanceResult.data || []);
    setHolidays(holidayResult.data || []);
    setProfile(profileResult.data);
    setError(requestResult.error || typeResult.error || profileResult.error || null);
    setLoading(false);
  }, [employeeId]);

  useEffect(() => {
    load();
  }, [load]);

  const pending = useMemo(() => requests.filter((request) => request.status === "pending"), [requests]);
  const approved = useMemo(() => requests.filter((request) => request.status === "approved"), [requests]);
  const calendarEvents = useMemo(
    () => [...holidayEvents(holidays), ...leaveEvents(requests)],
    [holidays, requests]
  );
  const selectedBalance = balances.find((balance) => String(balance.leave_type_id) === String(form.leave_type_id));
  const canHalfDay = Boolean(form.start_date) && (!form.end_date || form.end_date === form.start_date);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setActionError("");
    setShowModal(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (form.end_date && form.end_date < form.start_date) {
      setActionError("End date cannot be before the start date");
      return;
    }
    setSaving(true);
    setActionError("");
    const { success, message, error: err } = await api.submitLeaveRequest({
      employee_id: employeeId,
      leave_type_id: form.leave_type_id,
      start_date: form.start_date,
      end_date: form.end_date || form.start_date,
      reason: form.reason,
      half_day: Boolean(form.half_day),
    });
    setSaving(false);
    if (!success) {
      setActionError(err || "Leave request could not be submitted");
      return;
    }
    setShowModal(false);
    setNotice(message || "Leave request submitted");
    load();
  };

  const handleCancel = async () => {
    if (!cancelRequest) return;
    setCancelling(true);
    setActionError("");
    const { success, message, error: err } = await api.submitLeaveRequest({ action: "cancel", id: cancelRequest.id });
    setCancelling(false);
    setCancelRequest(null);
    if (!success) {
      setActionError(err || "Leave request could not be cancelled");
      return;
    }
    setNotice(message || "Leave request cancelled");
    load();
  };

  const columns = [
    { key: "leaveType", header: "Type" },
    { key: "fromDate", header: "From" },
    { key: "toDate", header: "To" },
    { key: "days", header: "Days" },
    {
      key: "reason",
      header: "Reason",
      render: (row) => row.reason || "—",
    },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={leaveStatusLabel(row)} /> },
    {
      key: "actions",
      header: "Actions",
      align: "end",
      render: (row) =>
        row.status === "pending" ? (
          <Button size="sm" variant="outline-danger" onClick={() => setCancelRequest(row)}>
            <FiX className="me-1" />
            Cancel
          </Button>
        ) : (
          <span className="ui-value ui-value-muted">—</span>
        ),
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Leave"
        subtitle="Apply for leave and track your requests. Your manager is notified automatically."
        actions={
          <Button size="sm" onClick={openCreate}>
            <FiPlus className="me-1" />
            Apply for leave
          </Button>
        }
      />

      <TabBar
        tabs={[
          { id: "calendar", label: "Calendar", icon: <FiCalendar /> },
          { id: "requests", label: "Requests", icon: <FiList /> },
        ]}
        active={view}
        onChange={setView}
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

      <StatGrid>
        <StatCard
          label="Leave balance"
          value={profile?.leave_balance ?? 0}
          icon={<FiFileText />}
          tone="info"
        />
        <StatCard label="Pending requests" value={pending.length} icon={<FiCalendar />} tone="warning" />
        <StatCard label="Approved requests" value={approved.length} icon={<FiCalendar />} tone="success" />
      </StatGrid>

      <SectionCard title="Leave balances" description="Entitlement and usage for the current year.">
        {balances.length === 0 ? (
          <p className="ui-value ui-value-muted mb-0">No leave balances configured yet.</p>
        ) : (
          <div className="ui-profile-badges">
            {balances.map((balance) => (
              <Badge key={balance.id} tone={balance.remaining > 0 ? "info" : "neutral"}>
                {balance.leave_type}: {balance.remaining}/{balance.entitled}
              </Badge>
            ))}
          </div>
        )}
      </SectionCard>

      {view === "calendar" ? (
        <SectionCard
          title="Leave calendar"
          description="Your approved and pending leave alongside company holidays."
        >
          <Calendar events={calendarEvents} legend={LEAVE_LEGEND} loading={loading} />
        </SectionCard>
      ) : (
        <SectionCard title="My leave requests" description={`${requests.length} request${requests.length === 1 ? "" : "s"} in total.`}>
          <DataTable
            columns={columns}
            rows={requests}
            rowKey={(row) => row.id}
            loading={loading}
            error={error}
            onRetry={load}
            emptyTitle="No leave requests"
            emptyMessage="Apply for leave and it will be sent to your manager."
          />
        </SectionCard>
      )}

      <ModalShell
        show={showModal}
        title="Apply for leave"
        onHide={() => setShowModal(false)}
        footer={
          <>
            <Button variant="outline-secondary" size="sm" onClick={() => setShowModal(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="leave-apply-form" size="sm" disabled={saving}>
              {saving ? "Submitting…" : "Submit request"}
            </Button>
          </>
        }
      >
        <Form id="leave-apply-form" onSubmit={handleSubmit}>
          <FormFieldGrid>
            <FormField label="Leave type">
              <Form.Select
                size="sm"
                value={form.leave_type_id}
                onChange={(event) => setForm({ ...form, leave_type_id: event.target.value })}
                required
              >
                <option value="">Select leave type</option>
                {leaveTypes.map((type) => (
                  <option key={type.id} value={type.id}>{type.name}</option>
                ))}
              </Form.Select>
              {selectedBalance && (
                <Form.Text>
                  {selectedBalance.remaining} of {selectedBalance.entitled} days left for {selectedBalance.leave_type}
                </Form.Text>
              )}
            </FormField>
            <FormField label="Reason" hint="Optional, but helps your manager decide.">
              <Form.Control
                size="sm"
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
                placeholder="Family event, medical appointment…"
              />
            </FormField>
            <FormField label="Start date">
              <Form.Control
                size="sm"
                type="date"
                value={form.start_date}
                onChange={(event) => setForm({ ...form, start_date: event.target.value })}
                required
              />
            </FormField>
            <FormField label="End date">
              <Form.Control
                size="sm"
                type="date"
                value={form.end_date}
                min={form.start_date || undefined}
                onChange={(event) => setForm({ ...form, end_date: event.target.value })}
              />
            </FormField>
            {canHalfDay && (
              <FormField label="Half day" wide hint="Use this when taking only half of a single day.">
                <Form.Check
                  type="checkbox"
                  id="leave-half-day"
                  label="Half day (0.5 day)"
                  checked={Boolean(form.half_day)}
                  onChange={(event) => setForm({ ...form, half_day: event.target.checked })}
                />
              </FormField>
            )}
          </FormFieldGrid>
          <FormActions>
            <span className="ui-value ui-value-muted">
              <Badge tone="warning">Pending</Badge> until your manager decides.
            </span>
          </FormActions>
        </Form>
      </ModalShell>

      <ConfirmDialog
        show={Boolean(cancelRequest)}
        title="Cancel leave request"
        message={`Cancel your ${cancelRequest?.leaveType || "leave"} request (${cancelRequest?.fromDate || ""} → ${cancelRequest?.toDate || ""})?`}
        confirmLabel="Cancel request"
        cancelLabel="Keep it"
        busy={cancelling}
        onConfirm={handleCancel}
        onCancel={() => setCancelRequest(null)}
      />
    </div>
  );
};

export default MyLeave;
