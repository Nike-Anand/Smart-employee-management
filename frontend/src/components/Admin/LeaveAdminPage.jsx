import React, { useCallback, useEffect, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import { FiPlus } from "react-icons/fi";
import { api } from "../../api";
import { DataTable, FormField, FormFieldGrid, ModalShell, PageHeader, SectionCard, TabBar, Badge } from "../ui";

const LeaveAdminPage = () => {
  const [tab, setTab] = useState("types");
  const [types, setTypes] = useState([]);
  const [org, setOrg] = useState({ branches: [], batches: [] });
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [entitlement, setEntitlement] = useState({ leave_type_id: "", year: new Date().getFullYear(), days: 12 });
  const [branchForm, setBranchForm] = useState({ name: "", country: "", timezone: "" });
  const [batchForm, setBatchForm] = useState({ name: "", branch_id: "", start_date: "" });
  const [assign, setAssign] = useState({ user: null, branch_id: "", batch_id: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [typeResult, orgResult, employeeResult] = await Promise.all([
      api.getLeaveAdminTypes(),
      api.getOrganisation(),
      api.getAllEmployees(),
    ]);
    setTypes(typeResult.data);
    setOrg(orgResult.data);
    setEmployees(employeeResult.data);
    setError(typeResult.error || orgResult.error || employeeResult.error || null);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const flash = (type, text) => setNotice({ type, text });

  const saveType = async (type, patch) => {
    const result = await api.updateLeaveType(type.id, {
      name: patch.name ?? type.name,
      days_per_year: patch.days_per_year ?? type.days_per_year,
      is_paid: patch.is_paid ?? Boolean(type.is_paid),
    });
    if (!result.success) return flash("danger", result.error);
    flash("success", "Leave type updated");
    load();
  };

  const applyEntitlement = async (event) => {
    event.preventDefault();
    setSaving(true);
    const result = await api.setLeaveEntitlement({
      leave_type_id: Number(entitlement.leave_type_id),
      year: Number(entitlement.year),
      days: Number(entitlement.days),
    });
    setSaving(false);
    if (!result.success) return flash("danger", result.error);
    flash("success", result.message);
    load();
  };

  const createBranch = async (event) => {
    event.preventDefault();
    const result = await api.createBranch(branchForm);
    if (!result.success) return flash("danger", result.error);
    setBranchForm({ name: "", country: "", timezone: "" });
    flash("success", "Branch created");
    load();
  };

  const createBatch = async (event) => {
    event.preventDefault();
    const result = await api.createBatch({ ...batchForm, branch_id: Number(batchForm.branch_id) });
    if (!result.success) return flash("danger", result.error);
    setBatchForm({ name: "", branch_id: "", start_date: "" });
    flash("success", "Batch created");
    load();
  };

  const saveAssignment = async (event) => {
    event.preventDefault();
    if (!assign.user) return;
    const result = await api.assignOrganisation(assign.user.id, {
      branch_id: assign.branch_id ? Number(assign.branch_id) : null,
      batch_id: assign.batch_id ? Number(assign.batch_id) : null,
    });
    if (!result.success) return flash("danger", result.error);
    setAssign({ user: null, branch_id: "", batch_id: "" });
    flash("success", "Assignment updated");
    load();
  };

  const typeColumns = [
    { key: "name", header: "Leave type" },
    { key: "days_per_year", header: "Days / year" },
    { key: "is_paid", header: "Paid", render: (row) => <Badge tone={row.is_paid ? "success" : "neutral"}>{row.is_paid ? "Paid" : "Unpaid"}</Badge> },
    {
      key: "actions",
      header: "Actions",
      align: "end",
      render: (row) => (
        <div className="d-flex justify-content-end gap-2">
          <Form.Control
            size="sm"
            type="number"
            min="0"
            max="365"
            defaultValue={row.days_per_year}
            style={{ width: 90 }}
            aria-label={`Days per year for ${row.name}`}
            onBlur={(event) => {
              const value = Number(event.target.value);
              if (Number.isFinite(value) && value !== Number(row.days_per_year)) saveType(row, { days_per_year: value });
            }}
          />
          <Button size="sm" variant="outline-secondary" onClick={() => saveType(row, { is_paid: !row.is_paid })}>
            Mark {row.is_paid ? "unpaid" : "paid"}
          </Button>
        </div>
      ),
    },
  ];

  const employeeColumns = [
    { key: "name", header: "Employee" },
    { key: "employee_id", header: "ID" },
    { key: "branch", header: "Branch", render: (row) => row.branch || "—" },
    { key: "batch", header: "Batch", render: (row) => row.batch || "—" },
    {
      key: "actions",
      header: "",
      align: "end",
      render: (row) => (
        <Button size="sm" variant="outline-secondary" onClick={() => setAssign({ user: row, branch_id: row.branch_id || "", batch_id: row.batch_id || "" })}>
          Assign
        </Button>
      ),
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Leave & organisation"
        subtitle="Configure leave types and annual entitlements, and manage branches and batches."
        actions={<TabBar active={tab} onChange={setTab} tabs={[{ id: "types", label: "Leave types" }, { id: "org", label: "Branches & batches" }, { id: "assign", label: "Assignments" }]} />}
      />
      {notice && <Alert variant={notice.type} dismissible onClose={() => setNotice(null)} className="py-2">{notice.text}</Alert>}

      {tab === "types" && (
        <>
          <SectionCard title="Leave types" description="Changing days per year affects new entitlements; apply an entitlement below to update existing employees.">
            <DataTable columns={typeColumns} rows={types} rowKey={(row) => row.id} loading={loading} error={error} onRetry={load} emptyTitle="No leave types" />
          </SectionCard>
          <SectionCard title="Apply entitlement" description="Sets the annual entitlement for every active employee in your scope. Used days are preserved.">
            <Form onSubmit={applyEntitlement}>
              <FormFieldGrid>
                <FormField label="Leave type">
                  <Form.Select size="sm" value={entitlement.leave_type_id} onChange={(e) => setEntitlement({ ...entitlement, leave_type_id: e.target.value })} required>
                    <option value="">Select type</option>
                    {types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
                  </Form.Select>
                </FormField>
                <FormField label="Year">
                  <Form.Control size="sm" type="number" min="2000" max="2100" value={entitlement.year} onChange={(e) => setEntitlement({ ...entitlement, year: e.target.value })} required />
                </FormField>
                <FormField label="Days">
                  <Form.Control size="sm" type="number" min="0" max="365" step="0.5" value={entitlement.days} onChange={(e) => setEntitlement({ ...entitlement, days: e.target.value })} required />
                </FormField>
              </FormFieldGrid>
              <div className="mt-3"><Button type="submit" size="sm" disabled={saving}>{saving ? "Applying…" : "Apply to employees"}</Button></div>
            </Form>
          </SectionCard>
        </>
      )}

      {tab === "org" && (
        <>
          <SectionCard title="Branches">
            <DataTable columns={[{ key: "name", header: "Branch" }, { key: "country", header: "Country" }, { key: "timezone", header: "Timezone" }, { key: "employees", header: "Employees" }]} rows={org.branches} rowKey={(row) => row.id} loading={loading} emptyTitle="No branches" />
          </SectionCard>
          <SectionCard title="New branch">
            <Form onSubmit={createBranch}>
              <FormFieldGrid>
                <FormField label="Name"><Form.Control size="sm" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} required /></FormField>
                <FormField label="Country"><Form.Control size="sm" value={branchForm.country} onChange={(e) => setBranchForm({ ...branchForm, country: e.target.value })} /></FormField>
                <FormField label="Timezone"><Form.Control size="sm" placeholder="Asia/Kolkata" value={branchForm.timezone} onChange={(e) => setBranchForm({ ...branchForm, timezone: e.target.value })} /></FormField>
              </FormFieldGrid>
              <div className="mt-3"><Button type="submit" size="sm"><FiPlus className="me-1" /> Create branch</Button></div>
            </Form>
          </SectionCard>
          <SectionCard title="Batches">
            <DataTable columns={[{ key: "name", header: "Batch" }, { key: "branch", header: "Branch" }, { key: "start_date", header: "Starts" }, { key: "employees", header: "Employees" }]} rows={org.batches} rowKey={(row) => row.id} loading={loading} emptyTitle="No batches" />
          </SectionCard>
          <SectionCard title="New batch">
            <Form onSubmit={createBatch}>
              <FormFieldGrid>
                <FormField label="Name"><Form.Control size="sm" value={batchForm.name} onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })} required /></FormField>
                <FormField label="Branch">
                  <Form.Select size="sm" value={batchForm.branch_id} onChange={(e) => setBatchForm({ ...batchForm, branch_id: e.target.value })} required>
                    <option value="">Select branch</option>
                    {org.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                  </Form.Select>
                </FormField>
                <FormField label="Start date"><Form.Control size="sm" type="date" value={batchForm.start_date} onChange={(e) => setBatchForm({ ...batchForm, start_date: e.target.value })} /></FormField>
              </FormFieldGrid>
              <div className="mt-3"><Button type="submit" size="sm"><FiPlus className="me-1" /> Create batch</Button></div>
            </Form>
          </SectionCard>
        </>
      )}

      {tab === "assign" && (
        <SectionCard title="Employee assignments" description="Move an employee between branches and batches.">
          <DataTable columns={employeeColumns} rows={employees} rowKey={(row) => row.id} loading={loading} error={error} onRetry={load} emptyTitle="No employees" />
        </SectionCard>
      )}

      <ModalShell
        show={Boolean(assign.user)}
        title={`Assign ${assign.user?.name || ""}`}
        onHide={() => setAssign({ user: null, branch_id: "", batch_id: "" })}
        footer={
          <>
            <Button variant="outline-secondary" size="sm" onClick={() => setAssign({ user: null, branch_id: "", batch_id: "" })}>Cancel</Button>
            <Button size="sm" onClick={saveAssignment}>Save</Button>
          </>
        }
      >
        <Form onSubmit={saveAssignment}>
          <FormFieldGrid>
            <FormField label="Branch">
              <Form.Select size="sm" value={assign.branch_id} onChange={(e) => setAssign({ ...assign, branch_id: e.target.value })}>
                <option value="">No branch</option>
                {org.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </Form.Select>
            </FormField>
            <FormField label="Batch">
              <Form.Select size="sm" value={assign.batch_id} onChange={(e) => setAssign({ ...assign, batch_id: e.target.value })}>
                <option value="">No batch</option>
                {org.batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}
              </Form.Select>
            </FormField>
          </FormFieldGrid>
        </Form>
      </ModalShell>
    </div>
  );
};

export default LeaveAdminPage;
