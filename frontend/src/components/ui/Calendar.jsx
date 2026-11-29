import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import "./calendar.css";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const pad = (value) => String(value).padStart(2, "0");
const toKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const parseKey = (key) => {
  if (!key) return null;
  const [year, month, day] = String(key).slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
};
const asDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "string") return parseKey(value) || new Date(value);
  return null;
};
const startOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1);
const sameDay = (a, b) =>
  a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * Builds a 6x7 grid of day objects for a given month.
 * Each cell: { date, key, inMonth, isToday, isWeekend }
 */
const buildGrid = (monthDate) => {
  const first = startOfMonth(monthDate);
  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - first.getDay());

  const today = new Date();
  const cells = [];
  for (let i = 0; i < 42; i += 1) {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + i);
    const dow = date.getDay();
    cells.push({
      date,
      key: toKey(date),
      inMonth: date.getMonth() === first.getMonth(),
      isToday: sameDay(date, today),
      isWeekend: dow === 0 || dow === 6,
    });
  }
  return cells;
};

/**
 * Normalises a raw event into { id, start, end, title, tone, subtitle }.
 * Accepts `date`+`endDate` or `start`+`end` or a single `date`.
 */
const normalizeEvents = (events = []) =>
  events
    .map((event, index) => {
      if (!event) return null;
      const start = asDate(event.start || event.date || event.startDate || event.from);
      if (!start) return null;
      const end = asDate(event.end || event.endDate || event.to) || start;
      return {
        id: event.id ?? `event-${index}`,
        start,
        end: end < start ? start : end,
        title: event.title || event.name || event.label || "Event",
        subtitle: event.subtitle || event.description || event.detail || "",
        tone: event.tone || event.color || "info",
        raw: event,
      };
    })
    .filter(Boolean);

const MAX_PER_DAY = 3;

const Calendar = ({
  events = [],
  defaultMonth,
  month: controlledMonth,
  onMonthChange,
  onSelectDate,
  onSelectEvent,
  legend = [],
  loading = false,
  emptyLabel = "No events this month.",
  className = "",
}) => {
  const initial = useMemo(() => {
    const base = asDate(controlledMonth) || asDate(defaultMonth) || new Date();
    return startOfMonth(base);
  }, [controlledMonth, defaultMonth]);

  const [cursor, setCursor] = useState(initial);

  useEffect(() => {
    if (controlledMonth) {
      const next = asDate(controlledMonth);
      if (next) setCursor(startOfMonth(next));
    }
  }, [controlledMonth]);

  const [selectedKey, setSelectedKey] = useState(null);

  const changeMonth = useCallback(
    (offset) => {
      setCursor((current) => {
        const next = new Date(current.getFullYear(), current.getMonth() + offset, 1);
        onMonthChange?.(next);
        return next;
      });
    },
    [onMonthChange]
  );

  const goToday = useCallback(() => {
    const now = startOfMonth(new Date());
    onMonthChange?.(now);
    setCursor(now);
    setSelectedKey(toKey(new Date()));
  }, [onMonthChange]);

  const normalized = useMemo(() => normalizeEvents(events), [events]);

  const eventsByDay = useMemo(() => {
    const map = new Map();
    const guard = 400; // cap span so a bad range can never lock the UI
    normalized.forEach((event) => {
      const day = new Date(event.start);
      let steps = 0;
      while (day <= event.end && steps < guard) {
        const key = toKey(day);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(event);
        day.setDate(day.getDate() + 1);
        steps += 1;
      }
    });
    return map;
  }, [normalized]);

  const grid = useMemo(() => buildGrid(cursor), [cursor]);

  const monthEventCount = useMemo(
    () =>
      grid
        .filter((cell) => cell.inMonth && eventsByDay.has(cell.key))
        .reduce((sum, cell) => sum + eventsByDay.get(cell.key).length, 0),
    [grid, eventsByDay]
  );

  const selectedEvents = selectedKey ? eventsByDay.get(selectedKey) || [] : [];

  const handleDayClick = (cell) => {
    setSelectedKey(cell.key);
    onSelectDate?.(cell.date, cell.key);
  };

  return (
    <div className={`ui-calendar ${className}`.trim()}>
      <div className="ui-calendar-head">
        <div className="ui-calendar-title">
          <span className="ui-calendar-month">{MONTHS[cursor.getMonth()]}</span>
          <span className="ui-calendar-year">{cursor.getFullYear()}</span>
        </div>
        <div className="ui-calendar-actions">
          <button type="button" className="ui-calendar-btn" onClick={goToday}>
            Today
          </button>
          <button
            type="button"
            className="ui-calendar-nav"
            onClick={() => changeMonth(-1)}
            aria-label="Previous month"
          >
            <FiChevronLeft />
          </button>
          <button
            type="button"
            className="ui-calendar-nav"
            onClick={() => changeMonth(1)}
            aria-label="Next month"
          >
            <FiChevronRight />
          </button>
        </div>
      </div>

      {legend.length > 0 && (
        <div className="ui-calendar-legend">
          {legend.map((item) => (
            <span key={item.label} className="ui-calendar-legend-item">
              <span className={`ui-calendar-dot ui-calendar-dot-${item.tone || "info"}`} />
              {item.label}
            </span>
          ))}
        </div>
      )}

      <div className="ui-calendar-weekdays">
        {WEEKDAYS.map((day) => (
          <span key={day} className="ui-calendar-weekday">
            {day}
          </span>
        ))}
      </div>

      <div className={`ui-calendar-grid ${loading ? "is-loading" : ""}`.trim()}>
        {grid.map((cell) => {
          const dayEvents = eventsByDay.get(cell.key) || [];
          const visible = dayEvents.slice(0, MAX_PER_DAY);
          const extra = dayEvents.length - visible.length;
          return (
            <button
              type="button"
              key={cell.key}
              className={[
                "ui-calendar-day",
                cell.inMonth ? "" : "is-outside",
                cell.isToday ? "is-today" : "",
                cell.isWeekend ? "is-weekend" : "",
                selectedKey === cell.key ? "is-selected" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => handleDayClick(cell)}
            >
              <span className="ui-calendar-daynum">{cell.date.getDate()}</span>
              <span className="ui-calendar-events">
                {visible.map((event) => (
                  <span
                    key={`${event.id}-${cell.key}`}
                    className={`ui-calendar-event ui-calendar-event-${event.tone}`}
                    title={event.title}
                    onClick={(clickEvent) => {
                      clickEvent.stopPropagation();
                      onSelectEvent?.(event.raw, cell.date);
                    }}
                  >
                    {event.title}
                  </span>
                ))}
                {extra > 0 && <span className="ui-calendar-more">+{extra} more</span>}
              </span>
            </button>
          );
        })}
      </div>

      {loading && <p className="ui-calendar-note">Loading events…</p>}
      {!loading && monthEventCount === 0 && <p className="ui-calendar-note">{emptyLabel}</p>}

      {selectedKey && selectedEvents.length > 0 && (
        <div className="ui-calendar-selected">
          <p className="ui-calendar-selected-title">
            {parseKey(selectedKey)?.toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </p>
          <ul className="ui-calendar-selected-list">
            {selectedEvents.map((event) => (
              <li key={event.id} className={`ui-calendar-detail ui-calendar-detail-${event.tone}`}>
                <span className={`ui-calendar-dot ui-calendar-dot-${event.tone}`} />
                <span className="ui-calendar-detail-title">{event.title}</span>
                {event.subtitle && <span className="ui-calendar-detail-sub">{event.subtitle}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default Calendar;
