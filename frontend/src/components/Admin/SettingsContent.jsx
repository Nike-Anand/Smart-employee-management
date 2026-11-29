import React, { useCallback, useEffect, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiCalendar, FiMonitor, FiShield } from "react-icons/fi";
import { api } from "../../api";
import {
  FormActions,
  FormField,
  FormFieldGrid,
  LoadingState,
  PageHeader,
  SectionCard,
  TabBar,
} from "../ui";

const WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const DEFAULTS = {
  company_name: "Desk.in",
  company_email: "admin@desk.in",
  timezone: "Asia/Kolkata",
  date_format: "YYYY-MM-DD",
  working_hours_start: "09:00",
  working_hours_end: "18:00",
  grace_minutes: "15",
  weekly_offs: "Saturday,Sunday",
  session_timeout: "30",
  max_login_attempts: "5",
  lockout_duration: "15",
  enable_2fa: "false",
};

const TAB_KEYS = {
  general: ["company_name", "company_email", "timezone", "date_format"],
  attendance: ["working_hours_start", "working_hours_end", "grace_minutes", "weekly_offs"],
  security: ["session_timeout", "max_login_attempts", "lockout_duration", "enable_2fa"],
};

const SettingsContent = () => {
  const [tab, setTab] = useState("general");
  const [values, setValues] = useState(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await api.getSettings();
    setValues({ ...DEFAULTS, ...(data || {}) });
    setLoadError(error);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const update = (key, value) => setValues((current) => ({ ...current, [key]: value }));

  const weeklyOffs = String(values.weekly_offs || "")
    .split(",")
    .map((day) => day.trim())
    .filter(Boolean);

  const toggleWeeklyOff = (day) => {
    const next = weeklyOffs.includes(day)
      ? weeklyOffs.filter((item) => item !== day)
      : [...weeklyOffs, day];
    update("weekly_offs", next.join(","));
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setNotice("");
    setActionError("");
    const patch = Object.fromEntries(TAB_KEYS[tab].map((key) => [key, values[key]]));
    const { success, data, error } = await api.saveSettings(patch);
    setSaving(false);
    if (!success) {
      setActionError(error || "Settings could not be saved");
      return;
    }
    setValues((current) => ({ ...current, ...(data || {}) }));
    setNotice("Settings saved");
  };

  if (loading) {
    return (
      <div className="ui-page">
        <PageHeader title="Settings" subtitle="Company profile, working hours and login policy." />
        <SectionCard>
          <LoadingState label="Loading settings…" />
        </SectionCard>
      </div>
    );
  }

  return (
    <div className="ui-page">
      <PageHeader
        title="Settings"
        subtitle="Company profile, working hours and login policy. Stored values are used by the attendance engine and payroll once those modules are enabled."
        actions={
          <TabBar
            active={tab}
            onChange={setTab}
            tabs={[
              { id: "general", label: "General", icon: <FiMonitor /> },
              { id: "attendance", label: "Attendance", icon: <FiCalendar /> },
              { id: "security", label: "Login & security", icon: <FiShield /> },
            ]}
          />
        }
      />

      {loadError && (
        <div className="ui-banner ui-banner-warning">
          Settings could not be loaded ({loadError}). Defaults are shown and saving may fail.
        </div>
      )}
      {notice && (
        <div className="ui-banner ui-banner-success">
          {notice}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </div>
      )}
      {actionError && (
        <div className="ui-banner ui-banner-danger">
          {actionError}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setActionError("")}>
            Dismiss
          </button>
        </div>
      )}

      <Form onSubmit={save}>
        {tab === "general" && (
          <SectionCard title="Company profile" description="Shown in the app and used on payslips and reports.">
            <FormFieldGrid>
              <FormField label="Company name">
                <Form.Control
                  size="sm"
                  value={values.company_name}
                  onChange={(event) => update("company_name", event.target.value)}
                />
              </FormField>
              <FormField label="Company email">
                <Form.Control
                  size="sm"
                  type="email"
                  value={values.company_email}
                  onChange={(event) => update("company_email", event.target.value)}
                />
              </FormField>
              <FormField label="Timezone">
                <Form.Select
                  size="sm"
                  value={values.timezone}
                  onChange={(event) => update("timezone", event.target.value)}
                >
                  <option value="Asia/Kolkata">India (IST)</option>
                  <option value="Asia/Dubai">UAE (GST)</option>
                  <option value="Europe/London">UK (GMT)</option>
                  <option value="America/New_York">USA (EST)</option>
                </Form.Select>
              </FormField>
              <FormField label="Date format">
                <Form.Select
                  size="sm"
                  value={values.date_format}
                  onChange={(event) => update("date_format", event.target.value)}
                >
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                </Form.Select>
              </FormField>
            </FormFieldGrid>
            <FormActions>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </FormActions>
          </SectionCard>
        )}

        {tab === "attendance" && (
          <SectionCard
            title="Working hours"
            description="Shift window, late grace period and weekly offs."
          >
            <FormFieldGrid>
              <FormField label="Start time">
                <Form.Control
                  size="sm"
                  type="time"
                  value={values.working_hours_start}
                  onChange={(event) => update("working_hours_start", event.target.value)}
                />
              </FormField>
              <FormField label="End time">
                <Form.Control
                  size="sm"
                  type="time"
                  value={values.working_hours_end}
                  onChange={(event) => update("working_hours_end", event.target.value)}
                />
              </FormField>
              <FormField label="Late grace (minutes)">
                <Form.Control
                  size="sm"
                  type="number"
                  min="0"
                  max="120"
                  value={values.grace_minutes}
                  onChange={(event) => update("grace_minutes", event.target.value)}
                />
              </FormField>
              <FormField label="Weekly offs" wide hint="Days excluded from absent marking and leave counts.">
                <div className="d-flex flex-wrap gap-3">
                  {WEEK_DAYS.map((day) => (
                    <Form.Check
                      key={day}
                      type="checkbox"
                      id={`weekly-off-${day}`}
                      label={day}
                      checked={weeklyOffs.includes(day)}
                      onChange={() => toggleWeeklyOff(day)}
                    />
                  ))}
                </div>
              </FormField>
            </FormFieldGrid>
            <FormActions>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </FormActions>
          </SectionCard>
        )}

        {tab === "security" && (
          <SectionCard
            title="Login policy"
            description="Values are stored now; the authentication layer applies them once Phase 0 lands."
          >
            <FormFieldGrid>
              <FormField label="Session timeout (minutes)">
                <Form.Control
                  size="sm"
                  type="number"
                  min="5"
                  value={values.session_timeout}
                  onChange={(event) => update("session_timeout", event.target.value)}
                />
              </FormField>
              <FormField label="Max login attempts">
                <Form.Control
                  size="sm"
                  type="number"
                  min="1"
                  value={values.max_login_attempts}
                  onChange={(event) => update("max_login_attempts", event.target.value)}
                />
              </FormField>
              <FormField label="Lockout duration (minutes)">
                <Form.Control
                  size="sm"
                  type="number"
                  min="1"
                  value={values.lockout_duration}
                  onChange={(event) => update("lockout_duration", event.target.value)}
                />
              </FormField>
              <FormField label="Two-factor authentication" hint="Not enforced yet.">
                <Form.Select
                  size="sm"
                  value={values.enable_2fa}
                  onChange={(event) => update("enable_2fa", event.target.value)}
                >
                  <option value="false">Disabled</option>
                  <option value="true">Enabled</option>
                </Form.Select>
              </FormField>
            </FormFieldGrid>
            <FormActions>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </FormActions>
          </SectionCard>
        )}
      </Form>
    </div>
  );
};

export default SettingsContent;
