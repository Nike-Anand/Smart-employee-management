export function getSessionDuration(startTime, endTime) {
  const start = Number(startTime);
  const end = Number(endTime);
  if (!start || !end || end <= start) {
    console.warn(
      `[getSessionDuration] Guard triggered: start=${start}, end=${end}. Returning 0 to prevent negative duration.`
    );
    return 0;
  }
  return end - start;
}

export function minutesToUnits(minutes) {
  const safe = Math.max(0, minutes || 0);
  return Number((safe / 600).toFixed(2));
}

export function formatLongDate(date = new Date()) {
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export function formatClock(date = new Date()) {
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function formatMonthKey(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${date.getFullYear()}-${month}`;
}

export function formatIsoDate(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
