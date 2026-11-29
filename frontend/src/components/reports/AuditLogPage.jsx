import React, { useCallback, useEffect, useState } from "react";
import { Button } from "react-bootstrap";
import { api } from "../../api";
import { DataTable, PageHeader, SectionCard } from "../ui";

const PAGE = 50;

const AuditLogPage = () => {
  const [entries, setEntries] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await api.getAuditLog({ limit: PAGE, offset });
    setEntries(result.data.entries || []);
    setTotal(result.data.total || 0);
    setError(result.error);
    setLoading(false);
  }, [offset]);

  useEffect(() => {
    load();
  }, [load]);

  const columns = [
    { key: "created_at", header: "When", render: (row) => new Date(row.created_at).toLocaleString("en-GB") },
    { key: "actor", header: "Who", render: (row) => row.actor_name ? `${row.actor_name} (${row.actor_code})` : "System" },
    { key: "action", header: "Action" },
    { key: "entity", header: "Entity", render: (row) => `${row.entity}${row.entity_id ? ` #${row.entity_id}` : ""}` },
    { key: "details", header: "Details", render: (row) => row.details ? JSON.stringify(row.details) : "—" },
  ];

  return (
    <div className="ui-page">
      <PageHeader title="Audit log" subtitle="Who changed what, and when. Append-only." />
      <SectionCard
        title={`${total} entries`}
        actions={
          <div className="d-flex gap-2">
            <Button size="sm" variant="outline-secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Newer</Button>
            <Button size="sm" variant="outline-secondary" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Older</Button>
          </div>
        }
      >
        <DataTable columns={columns} rows={entries} rowKey={(row) => row.id} loading={loading} error={error} onRetry={load} emptyTitle="No audit entries yet" />
      </SectionCard>
    </div>
  );
};

export default AuditLogPage;
