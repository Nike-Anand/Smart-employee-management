import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiCalendar, FiCheck, FiList, FiPlus, FiX } from "react-icons/fi";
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
  StatusBadge,
  TabBar,
} from "../ui";
import { leaveStatusLabel } from "../../utils/leaveStatus";
import { leaveEvents, holidayEvents, LEAVE_LEGEND } from "../../utils/calendarEvents";

const EMPTY_FORM = {
  employee_id: "",
  leave_type_id: "",
  start_date: "",
  end_date: "",
  reason: "",
};

const LeaveManagement = () => {
  const [requests, setRequests] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [view, setView] = useState("calendar");
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [requestResult, employeeResult, typeResult, holidayResult] = await Promise.all([
      api.getLeaveRequests(),
      api.getAllEmployees(),
      api.getLeaveTypes(),
      api.getHolidays(),
    ]);
    setRequests(requestResult.data);
    setEmployees(employeeResult.data);
    setLeaveTypes(typeResult.data);
    setHolidays(holidayResult.data || []);
    setError(requestResult.error || employeeResult.error || typeResult.error || null);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () => requests.filter((request) => !statusFilter || request.status === statusFilter),
    [requests, statusFilter]
  );

  const calendarEvents = useMemo(
    () => [...holidayEvents(holidays), ...leaveEvents(requests, { showEmployee: true })],
    [holidays, requests]
  );

  const pendingCount = requests.filter((request) => request.status === "pending").length;
  const awaitingHrCount = requests.filter((request) => request.status === "pending" && request.managerApprovedAt).length;

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setActionError("");
    setShowModal(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setActionError("");
    const { success, message, error: err } = await api.submitLeaveRequest(form);
    setSaving(false);
    if (!success) {
      setActionError(err || "Leave request could not be saved");
      return;
    }
    setShowModal(false);
    setNotice(message || "Leave request submitted");
    load();
  };

  const runAction = async () => {
    if (!pendingAction) return;
    setWorking(true);
    setActionError("");
    const { success, message, error: err } = await api.submitLeaveRequest({
      action: pendingAction.type,
      id: pendingAction.request.id,
    });
    setWorking(false);
    setPendingAction(null);
    if (!success) {
      setActionError(err || "Leave request could not be updated");
      return;
    }
    setNotice(message || `Leave request ${pendingAction.type === "approve" ? "approved" : "rejected"}`);
    load();
  };

  const columns = [
    {
      key: "employee",
      header: "Employee",
      render: (request) => (
        <div>
          <div className="ui-value">{request.employeeName || "—"}</div>
          <div className="ui-label mb-0">{request.employeeId || "—"}</div>
        </div>
      ),
    },
    { key: "leaveType", header: "Type" },
    { key: "fromDate", header: "From" },
    { key: "toDate", header: "To" },
    { key: "days", header: "Days" },
    {
      key: "reason",
      header: "Reason",
      render: (request) => (
        <span className="ui-value ui-value-muted" title={request.reason || ""}>
          {request.reason ? `${request.reason.slice(0, 60)}${request.reason.length > 60 ? "…" : ""}` : "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (request) => <StatusBadge status={leaveStatusLabel(request)} />,
    },
    {
      key: "actions",
      header: "Actions",
      align: "end",
      render: (request) =>
        request.status === "pending" ? (
          <div className="d-flex justify-content-end gap-2">
            <Button
              size="sm"
              variant="outline-success"
              onClick={() => setPendingAction({ type: "approve", request })}
            >
              <FiCheck className="me-1" />
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline-danger"
              onClick={() => setPendingAction({ type: "reject", request })}
            >
              <FiX className="me-1" />
              Reject
            </Button>
          </div>
        ) : (
          <span className="ui-value ui-value-muted">—</span>
        ),
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Leave requests"
        subtitle="Approve or reject leave across the organisation."
        actions={
          <Button size="sm" onClick={openCreate}>
            <FiPlus className="me-1" />
            New request
          </Button>
        }
      />

      <TabBar
        tabs={[
          { id: "calendar", label: "Calendar", icon: <FiCalendar /> },
          { id: "list", label: "Requests", icon: <FiList /> },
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

      {view === "calendar" ? (
        <SectionCard
          title="Team leave calendar"
          description="Approved, pending and rejected leave across the organisation with company holidays."
        >
          <Calendar events={calendarEvents} legend={LEAVE_LEGEND} loading={loading} />
        </SectionCard>
      ) : (
        <>
      <SectionCard title="Filters" description={`${pendingCount} request${pendingCount === 1 ? "" : "s"} awaiting a decision.`}>
        <FormFieldGrid>
          <FormField label="Status">
            <Form.Select
              size="sm"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </Form.Select>
          </FormField>
          <FormField label="Summary">
            <div className="ui-profile-badges">
              <Badge tone="warning">{pendingCount} pending</Badge>
              <Badge tone="info">{awaitingHrCount} awaiting HR</Badge>
              <Badge tone="success">{requests.filter((r) => r.status === "approved").length} approved</Badge>
              <Badge tone="danger">{requests.filter((r) => r.status === "rejected").length} rejected</Badge>
            </div>
          </FormField>
        </FormFieldGrid>
      </SectionCard>

      <SectionCard
        title="Leave requests"
        description={`${filtered.length} request${filtered.length === 1 ? "" : "s"} shown.`}
      >
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(request) => request.id}
          loading={loading}
          error={error}
          onRetry={load}
          emptyTitle="No leave requests"
          emptyMessage="Requests submitted by employees will appear here."
        />
      </SectionCard>
        </>
      )}

      <ModalShell
        show={showModal}
        title="New leave request"
        onHide={() => setShowModal(false)}
        footer={
          <>
            <Button variant="outline-secondary" size="sm" onClick={() => setShowModal(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="leave-form" size="sm" disabled={saving}>
              {saving ? "Submitting…" : "Submit request"}
            </Button>
          </>
        }
      >
        <Form id="leave-form" onSubmit={handleSubmit}>
          <FormFieldGrid>
            <FormField label="Employee">
              <Form.Select
                size="sm"
                value={form.employee_id}
                onChange={(event) => setForm({ ...form, employee_id: event.target.value })}
                required
              >
                <option value="">Select employee</option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.employee_id}>
                    {employee.name} ({employee.employee_id})
                  </option>
                ))}
              </Form.Select>
            </FormField>
            <FormField label="Leave type">
              <Form.Select
                size="sm"
                value={form.leave_type_id}
                onChange={(event) => setForm({ ...form, leave_type_id: event.target.value })}
                required
              >
                <option value="">Select leave type</option>
                {leaveTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </Form.Select>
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
                onChange={(event) => setForm({ ...form, end_date: event.target.value })}
              />
            </FormField>
            <FormField label="Reason" wide hint="Optional context for the approver.">
              <Form.Control
                as="textarea"
                rows={2}
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
              />
            </FormField>
          </FormFieldGrid>
          <FormActions>
            <span className="ui-value ui-value-muted">Submitted requests start as pending.</span>
          </FormActions>
        </Form>
      </ModalShell>

      <ConfirmDialog
        show={Boolean(pendingAction)}
        title={pendingAction?.type === "approve" ? "Approve leave request" : "Reject leave request"}
        message={`${pendingAction?.type === "approve" ? "Approve" : "Reject"} ${pendingAction?.request?.employeeName || "this employee"}'s ${pendingAction?.request?.leaveType || "leave"} request (${pendingAction?.request?.fromDate || ""} → ${pendingAction?.request?.toDate || ""})?`}
        confirmLabel={pendingAction?.type === "approve" ? "Approve" : "Reject"}
        variant={pendingAction?.type === "approve" ? "success" : "danger"}
        busy={working}
        onConfirm={runAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};

export default LeaveManagement;
