import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiKey, FiEye } from "react-icons/fi";
import { api } from "../../api";
import {
  Avatar,
  Badge,
  DataTable,
  Field,
  FieldGrid,
  FieldValue,
  ModalShell,
  PageHeader,
  SectionCard,
  StatusBadge,
} from "../ui";
import ResetPasswordDialog from "../common/ResetPasswordDialog";

const ManagerEmployees = () => {
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [selected, setSelected] = useState(null);
  const [resetEmployee, setResetEmployee] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [team, dept] = await Promise.all([api.getTeamEmployees(), api.getDepartments()]);
    setEmployees(team.data);
    setDepartments(dept.data);
    setError(team.error || dept.error || null);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return employees.filter((employee) => {
      if (departmentFilter && String(employee.department_name) !== String(departmentFilter)) return false;
      if (!term) return true;
      return [employee.name, employee.employee_id, employee.email, employee.designation]
        .some((value) => String(value || "").toLowerCase().includes(term));
    });
  }, [employees, searchTerm, departmentFilter]);

  const columns = [
    {
      key: "employee",
      header: "Employee",
      render: (employee) => (
        <div className="d-flex align-items-center gap-2">
          <Avatar src={employee.photo_url} name={employee.name} size={38} />
          <div>
            <div className="ui-value">{employee.name || "—"}</div>
            <div className="ui-label mb-0">{employee.employee_id}</div>
          </div>
        </div>
      ),
    },
    { key: "designation", header: "Designation" },
    { key: "department_name", header: "Department", render: (employee) => employee.department_name || "—" },
    { key: "batch", header: "Batch", render: (employee) => employee.batch || "—" },
    {
      key: "contact",
      header: "Contact",
      render: (employee) => (
        <div>
          <div className="ui-value">{employee.email || "—"}</div>
          <div className="ui-label mb-0">{employee.phone || "—"}</div>
        </div>
      ),
    },
    { key: "status", header: "Status", render: (employee) => <StatusBadge status={employee.status} /> },
    {
      key: "actions",
      header: "Actions",
      align: "end",
      render: (employee) => (
        <div className="d-flex justify-content-end gap-2">
          <Button size="sm" variant="outline-secondary" onClick={() => setSelected(employee)}>
            <FiEye className="me-1" />
            View
          </Button>
          <Button size="sm" variant="outline-primary" onClick={() => setResetEmployee(employee)}>
            <FiKey className="me-1" />
            Reset password
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Team Members"
        subtitle="Employees reporting to you. Reset an employee password if they are locked out."
      />

      <SectionCard title="Filters" description="Filter your direct reports by department or search.">
        <div className="row g-3">
          <div className="col-md-5">
            <label className="ui-label" htmlFor="team-department">Department</label>
            <Form.Select
              id="team-department"
              size="sm"
              value={departmentFilter}
              onChange={(event) => setDepartmentFilter(event.target.value)}
            >
              <option value="">All departments</option>
              {departments.map((department) => (
                <option key={department.id} value={department.name}>{department.name}</option>
              ))}
            </Form.Select>
          </div>
          <div className="col-md-7">
            <label className="ui-label" htmlFor="team-search">Search</label>
            <Form.Control
              id="team-search"
              size="sm"
              type="search"
              placeholder="Name, employee ID, email or designation"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Direct reports"
        description={`${filtered.length} team member${filtered.length === 1 ? "" : "s"}.`}
      >
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(employee) => employee.id}
          loading={loading}
          error={error}
          onRetry={load}
          emptyTitle="No team members"
          emptyMessage="Employees assigned to you will appear here."
        />
      </SectionCard>

      <ModalShell
        show={Boolean(selected)}
        title="Employee details"
        onHide={() => setSelected(null)}
        footer={
          <>
            <Button variant="outline-secondary" size="sm" onClick={() => setSelected(null)}>Close</Button>
            <Button
              size="sm"
              onClick={() => {
                setResetEmployee(selected);
                setSelected(null);
              }}
            >
              <FiKey className="me-1" />
              Reset password
            </Button>
          </>
        }
      >
        {selected && (
          <>
            <div className="ui-profile-head mb-4">
              <Avatar src={selected.photo_url} name={selected.name} />
              <div>
                <h2 className="ui-profile-name">{selected.name}</h2>
                <p className="ui-profile-meta">
                  {[selected.designation, selected.department_name, selected.employee_id].filter(Boolean).join(" · ")}
                </p>
                <div className="ui-profile-badges">
                  {selected.batch && <Badge tone="neutral">{selected.batch}</Badge>}
                  <StatusBadge status={selected.status} />
                </div>
              </div>
            </div>
            <FieldGrid>
              <Field label="Email"><FieldValue value={selected.email} /></Field>
              <Field label="Phone"><FieldValue value={selected.phone} /></Field>
              <Field label="Department"><FieldValue value={selected.department_name} /></Field>
              <Field label="Designation"><FieldValue value={selected.designation} /></Field>
              <Field label="Batch"><FieldValue value={selected.batch} /></Field>
              <Field label="Branch"><FieldValue value={selected.branch} /></Field>
              <Field label="Joining date"><FieldValue value={selected.joining_date} /></Field>
              <Field label="Leave balance"><FieldValue value={selected.leave_balance} /></Field>
            </FieldGrid>
          </>
        )}
      </ModalShell>

      <ResetPasswordDialog
        show={Boolean(resetEmployee)}
        employee={resetEmployee}
        onClose={() => setResetEmployee(null)}
      />
    </div>
  );
};

export default ManagerEmployees;
