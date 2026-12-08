import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiBriefcase, FiEdit2, FiPlus, FiUsers } from "react-icons/fi";
import { api } from "../../api";
import {
  Badge,
  ConfirmDialog,
  DataTable,
  EmptyState,
  FormActions,
  FormField,
  FormFieldGrid,
  LoadingState,
  ModalShell,
  PageHeader,
  SectionCard,
} from "../ui";

const ProjectsContent = () => {
  const [projects, setProjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ code: "", name: "", is_active: true });
  const [saving, setSaving] = useState(false);

  const [membersProject, setMembersProject] = useState(null);
  const [memberIds, setMemberIds] = useState(new Set());
  const [membersLoading, setMembersLoading] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");

  const [deactivating, setDeactivating] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [projectResult, employeeResult] = await Promise.all([
      api.getProjectsAdmin(),
      api.getAllEmployees(),
    ]);
    setProjects(projectResult.data);
    setEmployees(employeeResult.data || []);
    setError(projectResult.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({ code: "", name: "", is_active: true });
    setActionError("");
    setShowForm(true);
  };

  const openEdit = (project) => {
    setEditing(project);
    setForm({ code: project.code, name: project.name, is_active: Boolean(project.is_active) });
    setActionError("");
    setShowForm(true);
  };

  const saveProject = async () => {
    setSaving(true);
    setActionError("");
    const result = editing
      ? await api.updateProject(editing.id, { name: form.name, is_active: form.is_active })
      : await api.createProject({ code: form.code, name: form.name });
    setSaving(false);
    if (!result.success) {
      setActionError(result.error);
      return;
    }
    setShowForm(false);
    setNotice(editing ? "Project updated." : "Project created.");
    load();
  };

  const toggleActive = async (project) => {
    const result = await api.updateProject(project.id, { is_active: !project.is_active });
    if (!result.success) {
      setActionError(result.error);
      return;
    }
    setDeactivating(null);
    setNotice(project.is_active ? `${project.code} deactivated.` : `${project.code} activated.`);
    load();
  };

  const openMembers = async (project) => {
    setMembersProject(project);
    setMembersLoading(true);
    setMemberSearch("");
    const result = await api.getProjectMembers(project.id);
    setMemberIds(new Set((result.data || []).map((member) => member.id)));
    setMembersLoading(false);
  };

  const toggleMember = (id) => {
    setMemberIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const saveMembers = async () => {
    setSaving(true);
    const result = await api.setProjectMembers(membersProject.id, [...memberIds]);
    setSaving(false);
    if (!result.success) {
      setActionError(result.error);
      return;
    }
    setMembersProject(null);
    setNotice(`Assignments saved for ${membersProject.code}.`);
    load();
  };

  const eligibleEmployees = useMemo(() => {
    const term = memberSearch.trim().toLowerCase();
    return employees.filter((employee) => {
      if (String(employee.role || "").toLowerCase() === "admin") return false;
      if (!term) return true;
      return [employee.name, employee.employee_id].some((value) => String(value || "").toLowerCase().includes(term));
    });
  }, [employees, memberSearch]);

  const columns = [
    { key: "code", header: "Code", render: (row) => <strong className="ui-value">{row.code}</strong> },
    { key: "name", header: "Project", render: (row) => row.name },
    {
      key: "members",
      header: "Assigned",
      render: (row) => (
        <Badge tone={row.members ? "info" : "neutral"}>
          {row.members} {row.members === 1 ? "employee" : "employees"}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <Badge tone={row.is_active ? "success" : "neutral"}>{row.is_active ? "Active" : "Inactive"}</Badge>,
    },
    {
      key: "actions",
      header: "",
      align: "end",
      render: (row) => (
        <div className="d-flex gap-1 justify-content-end">
          <Button size="sm" variant="outline-primary" onClick={() => openMembers(row)} title="Assign employees">
            <FiUsers className="me-1" /> Assign
          </Button>
          <Button size="sm" variant="outline-secondary" onClick={() => openEdit(row)} title="Edit">
            <FiEdit2 />
          </Button>
          <Button
            size="sm"
            variant={row.is_active ? "outline-danger" : "outline-success"}
            onClick={() => (row.is_active ? setDeactivating(row) : toggleActive(row))}
            title={row.is_active ? "Deactivate" : "Activate"}
          >
            {row.is_active ? "Deactivate" : "Activate"}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Projects"
        subtitle="Create projects and assign them to employees. Assigned employees see only their projects in the time clock."
        actions={
          <Button size="sm" variant="primary" onClick={openCreate}>
            <FiPlus className="me-1" /> New project
          </Button>
        }
      />

      {notice && (
        <div className="ui-banner ui-banner-success d-flex justify-content-between align-items-center">
          <span>{notice}</span>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setNotice("")}>Dismiss</button>
        </div>
      )}
      {actionError && <div className="ui-banner ui-banner-danger">{actionError}</div>}

      <SectionCard title="All projects" description="Code, name, assigned employees and status.">
        <DataTable
          columns={columns}
          rows={projects}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={load}
          emptyTitle="No projects yet"
          emptyMessage="Create your first project to start tracking project-wise time."
        />
      </SectionCard>

      <ModalShell
        show={showForm}
        title={editing ? `Edit ${editing.code}` : "New project"}
        description={editing ? "Rename the project or change its status." : "Give the project a short code and a name."}
        onHide={() => setShowForm(false)}
        footer={
          <FormActions>
            <Button variant="outline-secondary" size="sm" onClick={() => setShowForm(false)} disabled={saving}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={saveProject} disabled={saving || !form.name || (!editing && !form.code)}>
              {saving ? "Saving…" : editing ? "Save changes" : "Create project"}
            </Button>
          </FormActions>
        }
      >
        {actionError && <div className="ui-banner ui-banner-danger mb-3">{actionError}</div>}
        <FormFieldGrid>
          <FormField label="Code">
            <Form.Control
              size="sm"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="P005"
              disabled={Boolean(editing)}
              maxLength={20}
            />
          </FormField>
          <FormField label="Name">
            <Form.Control
              size="sm"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Website Redesign"
              maxLength={100}
            />
          </FormField>
          {editing && (
            <FormField label="Status">
              <Form.Check
                type="switch"
                label={form.is_active ? "Active" : "Inactive"}
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
            </FormField>
          )}
        </FormFieldGrid>
      </ModalShell>

      <ModalShell
        show={Boolean(membersProject)}
        title={membersProject ? `Assign employees · ${membersProject.code}` : ""}
        description="Tick the employees who work on this project. Leave everyone unticked to let all employees pick it."
        onHide={() => setMembersProject(null)}
        footer={
          <FormActions>
            <Button variant="outline-secondary" size="sm" onClick={() => setMembersProject(null)} disabled={saving}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={saveMembers} disabled={saving}>
              {saving ? "Saving…" : `Save (${memberIds.size})`}
            </Button>
          </FormActions>
        }
      >
        {actionError && <div className="ui-banner ui-banner-danger mb-3">{actionError}</div>}
        <Form.Control
          size="sm"
          className="mb-3"
          placeholder="Search employees…"
          value={memberSearch}
          onChange={(e) => setMemberSearch(e.target.value)}
        />
        {membersLoading ? (
          <LoadingState label="Loading members…" />
        ) : eligibleEmployees.length === 0 ? (
          <EmptyState title="No employees" message="Add employees before assigning them to projects." />
        ) : (
          <div style={{ maxHeight: 320, overflowY: "auto" }}>
            {eligibleEmployees.map((employee) => (
              <Form.Check
                key={employee.id}
                type="checkbox"
                className="mb-2"
                id={`member-${employee.id}`}
                label={`${employee.name} · ${employee.employee_id}`}
                checked={memberIds.has(employee.id)}
                onChange={() => toggleMember(employee.id)}
              />
            ))}
          </div>
        )}
      </ModalShell>

      <ConfirmDialog
        show={Boolean(deactivating)}
        title="Deactivate project?"
        message={deactivating ? `${deactivating.code} – ${deactivating.name} will no longer be selectable in the time clock. Existing time logs are kept.` : ""}
        confirmLabel="Deactivate"
        busy={saving}
        onCancel={() => setDeactivating(null)}
        onConfirm={() => toggleActive(deactivating)}
      />
    </div>
  );
};

export default ProjectsContent;
