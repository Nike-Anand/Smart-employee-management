import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../api";
import { EmptyState, SectionCard } from "../ui";
import { formatIsoDate } from "../../utils/timeHelpers";

const DashboardFeeds = () => {
  const [announcements, setAnnouncements] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [announcementResult, holidayResult] = await Promise.all([
      api.getAnnouncements(),
      api.getHolidays(),
    ]);
    setAnnouncements(announcementResult.data.slice(0, 3));
    const today = formatIsoDate();
    setHolidays(holidayResult.data.filter((holiday) => holiday.date >= today).slice(0, 4));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="row g-3">
      <div className="col-lg-7">
        <SectionCard title="Announcements" description="Latest company notices.">
          {loading ? (
            <p className="ui-value ui-value-muted mb-0">Loading…</p>
          ) : announcements.length === 0 ? (
            <EmptyState title="No announcements" message="Company notices will appear here." />
          ) : (
            <div className="d-flex flex-column gap-3">
              {announcements.map((announcement) => (
                <div key={announcement.id} className="border-bottom pb-2">
                  <div className="d-flex flex-wrap justify-content-between gap-2">
                    <strong>{announcement.title}</strong>
                    <span className="ui-label mb-0">
                      {announcement.created_at
                        ? new Date(announcement.created_at).toLocaleDateString("en-GB")
                        : ""}
                    </span>
                  </div>
                  <p className="ui-value ui-value-muted mb-0 mt-1">{announcement.message}</p>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
      <div className="col-lg-5">
        <SectionCard title="Upcoming holidays" description="Next public and company holidays.">
          {loading ? (
            <p className="ui-value ui-value-muted mb-0">Loading…</p>
          ) : holidays.length === 0 ? (
            <EmptyState title="No upcoming holidays" message="The holiday calendar is clear." />
          ) : (
            <div className="d-flex flex-column gap-2">
              {holidays.map((holiday) => (
                <div key={holiday.id} className="d-flex justify-content-between align-items-center border-bottom pb-2">
                  <span className="ui-value">{holiday.name}</span>
                  <span className="ui-value ui-value-muted">
                    {new Date(`${holiday.date}T00:00:00`).toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
};

export default DashboardFeeds;
