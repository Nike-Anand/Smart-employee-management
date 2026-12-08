import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FiCalendar, FiList } from "react-icons/fi";
import { api } from "../../api";
import { Calendar, DataTable, PageHeader, SectionCard, TabBar, Badge } from "../../components/ui";
import { holidayEvents } from "../../utils/calendarEvents";
import { formatIsoDate } from "../../utils/timeHelpers";

const typeTone = (type) => {
  const key = String(type || "").toLowerCase();
  if (key === "national") return "info";
  if (key === "optional") return "warning";
  return "success";
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
};

const MyHolidays = () => {
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [view, setView] = useState("calendar");

  const load = useCallback(async () => {
    setLoading(true);
    const result = await api.getHolidays();
    setHolidays(result.data || []);
    setError(result.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const events = useMemo(() => holidayEvents(holidays), [holidays]);
  const sorted = useMemo(
    () => [...holidays].sort((a, b) => String(a.date).localeCompare(String(b.date))),
    [holidays]
  );
  const upcoming = useMemo(() => {
    const today = formatIsoDate();
    return sorted.filter((holiday) => String(holiday.date).slice(0, 10) >= today).length;
  }, [sorted]);

  const columns = [
    { key: "name", header: "Holiday", render: (row) => <strong className="ui-value">{row.name}</strong> },
    { key: "date", header: "Date", render: (row) => formatDate(row.date) },
    { key: "type", header: "Type", render: (row) => <Badge tone={typeTone(row.type)}>{row.type || "company"}</Badge> },
    { key: "description", header: "Notes", render: (row) => row.description || "—" },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Holidays"
        subtitle={`${holidays.length} holiday${holidays.length === 1 ? "" : "s"} on the calendar · ${upcoming} still to come this year.`}
      />

      <TabBar
        tabs={[
          { id: "calendar", label: "Calendar", icon: <FiCalendar /> },
          { id: "list", label: "List", icon: <FiList /> },
        ]}
        active={view}
        onChange={setView}
      />

      {view === "calendar" ? (
        <SectionCard title="Holiday calendar" description="National, company and optional holidays.">
          <Calendar
            events={events}
            loading={loading}
            legend={[{ label: "Holiday", tone: "purple" }]}
            emptyLabel="No holidays this month."
          />
        </SectionCard>
      ) : (
        <SectionCard title="All holidays" description="Every holiday this year, in date order.">
          <DataTable
            columns={columns}
            rows={sorted}
            rowKey={(row) => row.id ?? row.date}
            loading={loading}
            error={error}
            onRetry={load}
            emptyTitle="No holidays"
            emptyMessage="Holidays added by HR will appear here."
          />
        </SectionCard>
      )}
    </div>
  );
};

export default MyHolidays;
