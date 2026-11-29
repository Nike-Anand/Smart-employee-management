import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiDownload, FiEdit2, FiKey, FiPlus, FiTrash2 } from "react-icons/fi";
import * as XLSX from "xlsx";
import { API_BASE_URL, api } from "../../api";
import {
  Avatar,
  Badge,
  ConfirmDialog,
  DataTable,
  Field,
  FieldGrid,
  FieldValue,
  FormField,
  FormFieldGrid,
  ModalShell,
  PageHeader,
  SectionCard,
  StatusBadge,
  TablePagination,
} from "../ui";
import EditEmployeeModal from "./Pages/EditEmployeeModal";
import ResetPasswordDialog from "../common/ResetPasswordDialog";

const PAGE_SIZE = 8;

const capitalize = (value) => (value ? String(value).charAt(0).toUpperCase() + String(value).slice(1) : "");

const photoSrc = (employee) => {
  const value = employee?.photo;
  if (!value) return "";
  if (value.startsWith("data:") || value.startsWith("http") || value.startsWith("/")) return value;
  return `${API_BASE_URL}/backend/assets/uploads/employee/${value}`;
};

const EmployeesContent = ({ setShowEmployeeModal, reloadToken = 0 }) => {
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [page, setPage] = useState(1);
  const [details, setDetails] = useState(null);
  const [editEmployee, setEditEmployee] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [resetEmployee, setResetEmployee] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [employeeResult, departmentResult] = await Promise.all([
      api.getAllEmployees(),
      api.getDepartments(),
    ]);
    setEmployees(employeeResult.data);
    setDepartments(departmentResult.data);
    setError(employeeResult.error || departmentResult.error || null);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load, reloadToken]);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, departmentId]);

  const filtered = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return employees.filter((employee) => {
      if (departmentId && String(employee.department_id) !== String(departmentId)) return false;
      if (!query) return true;
      return [employee.name, employee.email, employee.employee_id, employee.role, employee.department]
        .some((value) => String(value || "").toLowerCase().includes(query));
    });
  }, [employees, departmentId, searchTerm]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const downloadExcel = () => {
    const departmentName =
      departments.find((department) => String(department.id) === String(departmentId))?.name || "All departments";
    const rows = [
      ["Employee list"],
      [`Department: ${departmentName}`],
      [],
      ["ID", "Employee ID", "Name", "Email", "Phone", "Role", "Department", "Status"],
      ...filtered.map((employee) => [
        employee.id,
        employee.employee_id,
        employee.name,
        employee.email,
        employee.phone || "",
        capitalize(employee.role),
        employee.department || "",
        capitalize(employee.status),
      ]),
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Employees");
    XLSX.writeFile(workbook, `Employees_${departmentName.replace(/\s+/g, "_")}.xlsx`);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setActionError("");
    const { success, error: err } = await api.deleteEmployee(pendingDelete.id);
    setDeleting(false);
    setPendingDelete(null);
    if (!success) {
      setActionError(err || "Employee could not be deleted");
      return;
    }
    load();
  };

  const columns = [
    {
      key: "employee",
      header: "Employee",
      render: (employee) => (
        <div className="d-flex align-items-center gap-2">
          <Avatar src={photoSrc(employee)} name={employee.name} size={38} />
          <div>
            <div className="ui-value">{employee.name || "—"}</div>
            <div className="ui-label mb-0">{employee.employee_id || "—"}</div>
          </div>
        </div>
      ),
    },
    { key: "email", header: "Email" },
    {
      key: "role",
      header: "Role",
      render: (employee) => <Badge tone="neutral">{capitalize(employee.role) || "—"}</Badge>,
    },
    { key: "department", header: "Department", render: (employee) => employee.department || "—" },
    {
      key: "status",
      header: "Status",
      render: (employee) => <StatusBadge status={capitalize(employee.status)} />,
    },
    {
      key: "actions",
      header: "Actions",
      align: "end",
      render: (employee) => (
        <div className="d-flex justify-content-end gap-2">
          <Button size="sm" variant="outline-secondary" onClick={() => setDetails(employee)}>
            View
          </Button>
          <Button size="sm" variant="outline-secondary" onClick={() => setEditEmployee(employee)}>
            <FiEdit2 className="me-1" />
            Edit
          </Button>
          <Button
            size="sm"
            variant="outline-primary"
            onClick={() => setResetEmployee(employee)}
            title="Reset password"
          >
            <FiKey />
          </Button>
          <Button size="sm" variant="outline-danger" onClick={() => setPendingDelete(employee)}>
            <FiTrash2 />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Employees"
        subtitle="Directory of every employee in the organisation."
        actions={
          <Button size="sm" onClick={() => setShowEmployeeModal(true)}>
            <FiPlus className="me-1" />
            Add employee
          </Button>
        }
      />

      {actionError && (
        <div className="ui-banner ui-banner-danger">
          {actionError}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setActionError("")}>
            Dismiss
          </button>
        </div>
      )}

      <SectionCard title="Filters" description="Filter by department or search by name, email, ID or role.">
        <FormFieldGrid>
          <FormField label="Department">
            <Form.Select
              size="sm"
              value={departmentId}
              onChange={(event) => setDepartmentId(event.target.value)}
            >
              <option value="">All departments</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </Form.Select>
          </FormField>
          <FormField label="Search">
            <Form.Control
              size="sm"
              type="search"
              placeholder="Name, email, ID or role"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </FormField>
          <FormField label="Export">
            <Button size="sm" variant="outline-primary" onClick={downloadExcel} disabled={filtered.length === 0}>
              <FiDownload className="me-1" />
              Download Excel
            </Button>
          </FormField>
        </FormFieldGrid>
      </SectionCard>

      <SectionCard
        title="Employee directory"
        description={`${filtered.length} employee${filtered.length === 1 ? "" : "s"} match the current filters.`}
      >
        <DataTable
          columns={columns}
          rows={pageRows}
          rowKey={(employee) => employee.id}
          loading={loading}
          error={error}
          onRetry={load}
          emptyTitle="No employees found"
          emptyMessage="Adjust the filters or register a new employee."
        />
        {!loading && !error && (
          <TablePagination
            page={currentPage}
            pageCount={pageCount}
            onChange={setPage}
            total={filtered.length}
            noun="employee"
          />
        )}
      </SectionCard>

      <ModalShell
        show={Boolean(details)}
        title="Employee details"
        onHide={() => setDetails(null)}
        footer={
          <>
            <Button variant="outline-secondary" size="sm" onClick={() => setDetails(null)}>
              Close
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditEmployee(details);
                setDetails(null);
              }}
            >
              Edit employee
            </Button>
          </>
        }
      >
        {details && (
          <>
            <div className="ui-profile-head mb-4">
              <Avatar src={photoSrc(details)} name={details.name} />
              <div>
                <h2 className="ui-profile-name">{details.name || "—"}</h2>
                <p className="ui-profile-meta">
                  {[details.designation, details.department, details.employee_id].filter(Boolean).join(" · ") || "—"}
                </p>
                <div className="ui-profile-badges">
                  <Badge tone="info">{capitalize(details.role) || "Employee"}</Badge>
                  <StatusBadge status={capitalize(details.status)} />
                </div>
              </div>
            </div>
            <FieldGrid>
              <Field label="Email"><FieldValue value={details.email} /></Field>
              <Field label="Phone"><FieldValue value={details.phone} /></Field>
              <Field label="Department"><FieldValue value={details.department} /></Field>
              <Field label="Designation"><FieldValue value={details.designation} /></Field>
              <Field label="Joining date"><FieldValue value={details.joinDate} /></Field>
              <Field label="Work location"><FieldValue value={details.work_location} /></Field>
              <Field label="Leave balance"><FieldValue value={details.leave_balance} /></Field>
            </FieldGrid>
          </>
        )}
      </ModalShell>

      <EditEmployeeModal
        show={Boolean(editEmployee)}
        onHide={() => setEditEmployee(null)}
        employee={editEmployee}
        departments={departments}
        fetchEmployees={load}
        BASE_URL={API_BASE_URL}
      />

      <ConfirmDialog
        show={Boolean(pendingDelete)}
        title="Delete employee"
        message={`Delete "${pendingDelete?.name || ""}"? This removes the account and its records.`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <ResetPasswordDialog
        show={Boolean(resetEmployee)}
        employee={resetEmployee}
        onClose={() => setResetEmployee(null)}
      />
    </div>
  );
};

export default EmployeesContent;
