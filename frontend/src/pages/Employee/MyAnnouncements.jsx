import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FiBell, FiRefreshCw } from "react-icons/fi";
import { Button } from "react-bootstrap";
import { api } from "../../api";
import { EmptyState, LoadingState, PageHeader, SectionCard } from "../../components/ui";

const formatDateTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const initials = (name) =>
  String(name || "?")
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const MyAnnouncements = () => {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await api.getAnnouncements();
    setAnnouncements(result.data || []);
    setError(result.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sorted = useMemo(
    () =>
      [...announcements].sort(
        (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      ),
    [announcements]
  );

  return (
    <div className="ui-page">
      <PageHeader
        title="Announcements"
        subtitle="Company-wide notices and updates from HR and Admin."
        actions={
          <Button size="sm" variant="outline-secondary" onClick={load} disabled={loading}>
            <FiRefreshCw className="me-1" /> Refresh
          </Button>
        }
      />

      {loading ? (
        <SectionCard title="Latest notices">
          <LoadingState label="Loading announcements…" />
        </SectionCard>
      ) : sorted.length === 0 ? (
        <SectionCard title="Latest notices">
          <EmptyState
            title="No announcements"
            message={error || "Company notices will appear here as soon as they're published."}
          />
        </SectionCard>
      ) : (
        <div className="d-flex flex-column gap-3">
          {sorted.map((announcement) => (
            <SectionCard key={announcement.id} title={announcement.title}>
              <div className="d-flex align-items-center gap-2 mb-2">
                <span className="ui-avatar d-inline-flex align-items-center justify-content-center fw-semibold" style={{ width: 32, height: 32, borderRadius: "50%", color: "#fff", fontSize: "0.72rem" }}>
                  {initials(announcement.author_name || announcement.author || "HR")}
                </span>
                <span className="ui-value ui-value-muted">
                  {announcement.author_name || announcement.author || "HR"}
                  {announcement.created_at ? ` · ${formatDateTime(announcement.created_at)}` : ""}
                  {announcement.audience && announcement.audience !== "all" ? ` · ${announcement.audience}` : ""}
                </span>
                <FiBell className="ms-auto text-muted" aria-hidden="true" />
              </div>
              <p className="mb-0" style={{ whiteSpace: "pre-wrap" }}>{announcement.message}</p>
            </SectionCard>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyAnnouncements;
