import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../api";
import { Badge, DataTable, PageHeader, SectionCard } from "../ui";

const ROLES = ["admin", "hr", "manager", "employee"];

const PermissionsPage = () => {
  const [matrix, setMatrix] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await api.getPermissionMatrix();
    setMatrix(result.data);
    setError(result.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = Object.keys(matrix).map((module) => ({ id: module, module }));
  const columns = [
    { key: "module", header: "Module", render: (row) => <span className="ui-value text-capitalize">{row.module}</span> },
    ...ROLES.map((role) => ({
      key: role,
      header: role.toUpperCase(),
      render: (row) => (matrix[row.module] || []).includes(role) ? <Badge tone="success">Yes</Badge> : <Badge tone="neutral">No</Badge>,
    })),
  ];

  return (
    <div className="ui-page">
      <PageHeader title="Permissions" subtitle="Canonical role to module matrix. Navigation and server guards use this as the source of truth." />
      <SectionCard title="Roles and modules" description="Read-only in this build; changing a cell requires updating the server matrix and guards together.">
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} loading={loading} error={error} onRetry={load} emptyTitle="No modules" />
      </SectionCard>
    </div>
  );
};

export default PermissionsPage;
