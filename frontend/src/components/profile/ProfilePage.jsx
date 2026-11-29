import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import { useAuth } from "../../context/AuthContext";
import { api, API_BASE_URL, mapProfile } from "../../api";
import PageErrorBoundary from "../common/ErrorBoundary";
import {
  Avatar,
  Badge,
  ConfirmDialog,
  ErrorState,
  Field,
  FieldGrid,
  FieldValue,
  LoadingState,
  PageHeader,
  SectionCard,
  StatusBadge,
} from "../ui";
import PasswordCard from "./PasswordCard";
import { ROLE_LABELS } from "./profileConfigs";

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

const ProfilePage = ({ config }) => {
  const { user, updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [draft, setDraft] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [offline, setOffline] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [privacyNotice, setPrivacyNotice] = useState(null);

  const userRef = useRef(user);
  userRef.current = user;

  const profileId = user?.employee_id || user?.employeeId || user?.id || "";

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      const { data, error } = await api.getProfile(profileId);

      if (data) {
        setProfile(data);
        setDraft(data);
        setLoadError(null);
        setOffline(false);
      } else if (userRef.current) {
        const fallback = mapProfile(userRef.current);
        setProfile(fallback);
        setDraft(fallback);
        setLoadError(error || "Live profile data is unavailable");
        setOffline(true);
      } else {
        setLoadError(error || "Profile is unavailable");
      }

      if (!silent) setLoading(false);
    },
    [profileId]
  );

  useEffect(() => {
    load();
  }, [load]);

  const canEdit = Boolean(config.save) && config.editableFields.size > 0;

  const startEditing = () => {
    setDraft({ ...profile });
    setEditing(true);
    setSaveError("");
    setNotice("");
  };

  const cancelEditing = () => {
    setDraft({ ...profile });
    setEditing(false);
    setSaveError("");
  };

  const handleSave = async () => {
    if (!config.save) return;
    setSaving(true);
    setSaveError("");
    setNotice("");
    try {
      const updated = await config.save(draft);
      const merged = { ...profile, ...draft, ...(updated ? mapProfile(updated) : {}) };
      setProfile(merged);
      setDraft(merged);
      setEditing(false);
      setNotice("Profile saved successfully");
      updateUser?.({ name: merged.name, email: merged.email });
      load(true);
    } catch (err) {
      setSaveError(err.message || "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  const requestDeletion = async () => {
    setDeleteBusy(true);
    const result = await api.requestAccountDeletion("Requested from My Profile");
    setDeleteBusy(false);
    setDeleteOpen(false);
    setPrivacyNotice(result.success ? { type: "success", text: result.message } : { type: "danger", text: result.error });
  };

  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSaveError("Please choose an image file");
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setSaveError("Photo must be under 2 MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSaveError("");
      setDraft((prev) => ({ ...prev, photo: String(reader.result) }));
    };
    reader.readAsDataURL(file);
  };

  const renderField = (field) => {
    const editable = canEdit && field.editable && config.editableFields.has(field.key);
    const source = editing ? draft : profile;
    const raw = source?.[field.key];

    let content;
    if (editing && editable) {
      const onChange = (event) => setDraft((prev) => ({ ...prev, [field.key]: event.target.value }));
      if (field.type === "select") {
        content = (
          <Form.Select size="sm" value={draft[field.key] ?? ""} onChange={onChange}>
            {(field.options || []).map((option) => (
              <option key={option || "empty"} value={option}>
                {option || "Select"}
              </option>
            ))}
          </Form.Select>
        );
      } else {
        content = (
          <Form.Control
            size="sm"
            type={field.type || "text"}
            value={draft[field.key] ?? ""}
            onChange={onChange}
          />
        );
      }
    } else if (field.badge) {
      content = <StatusBadge status={raw} />;
    } else {
      content = <FieldValue value={field.format ? field.format(raw) : raw} />;
    }

    return (
      <Field key={field.key} label={field.label} wide={field.wide}>
        {content}
      </Field>
    );
  };

  const headerActions = canEdit ? (
    editing ? (
      <>
        <Button size="sm" onClick={handleSave} disabled={saving}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
        <Button size="sm" variant="outline-secondary" onClick={cancelEditing} disabled={saving}>
          Cancel
        </Button>
      </>
    ) : (
      <Button size="sm" onClick={startEditing}>
        Edit profile
      </Button>
    )
  ) : null;

  if (loading) {
    return (
      <PageErrorBoundary>
        <div className="ui-page">
          <PageHeader title={config.title} subtitle={config.subtitle} />
          <SectionCard>
            <LoadingState label="Loading profile…" />
          </SectionCard>
        </div>
      </PageErrorBoundary>
    );
  }

  if (!profile) {
    return (
      <PageErrorBoundary>
        <div className="ui-page">
          <PageHeader title={config.title} subtitle={config.subtitle} />
          <SectionCard>
            <ErrorState
              title="Could not load your profile"
              message={loadError || "The profile service did not return any data."}
              onRetry={() => load()}
            />
          </SectionCard>
        </div>
      </PageErrorBoundary>
    );
  }

  const displayName = profile.name || profile.fullName || "Employee";
  const roleLabel = ROLE_LABELS[String(profile.role || "").toLowerCase()] || profile.role || "";
  const subtitleParts = [profile.designation, profile.employeeId].filter(Boolean);
  const photo = editing ? draft.photo : profile.photo;

  return (
    <PageErrorBoundary>
      <div className="ui-page">
        <PageHeader
          title={config.title}
          subtitle={subtitleParts.length ? subtitleParts.join(" · ") : config.subtitle}
          actions={headerActions}
        />

        {offline && (
          <div className="ui-banner ui-banner-info">
            Live profile data is unavailable{loadError ? ` (${loadError})` : ""}. Showing the details from your current session.
          </div>
        )}
        {saveError && <Alert variant="danger" className="py-2 mb-0">{saveError}</Alert>}
        {notice && <Alert variant="success" className="py-2 mb-0">{notice}</Alert>}

        {config.sections.map((section) => (
          <SectionCard key={section.id} title={section.title} description={section.description}>
            {section.id === "identity" && (
              <>
                <div className="ui-profile-head">
                  <Avatar src={photo} name={displayName} />
                  <div>
                    <h2 className="ui-profile-name">{displayName}</h2>
                    <p className="ui-profile-meta">
                      {[profile.designation, profile.department, profile.employeeId].filter(Boolean).join(" · ") || "—"}
                    </p>
                    <div className="ui-profile-badges">
                      {roleLabel && <Badge tone="info">{roleLabel}</Badge>}
                      <StatusBadge status={profile.status} />
                      {profile.work_location && <Badge tone="neutral">{profile.work_location}</Badge>}
                    </div>
                  </div>
                </div>

                {editing && canEdit && (
                  <div className="mt-4" style={{ maxWidth: 340 }}>
                    <Form.Label className="ui-label">Profile photo</Form.Label>
                    <Form.Control size="sm" type="file" accept="image/*" onChange={handlePhotoChange} />
                    <div className="form-text">PNG or JPG, up to 2 MB.</div>
                  </div>
                )}

                <hr className="my-4" />
              </>
            )}
            <FieldGrid>{section.fields.map(renderField)}</FieldGrid>
          </SectionCard>
        ))}

        <SectionCard
          title="Privacy & data"
          description="Download everything stored about you, or ask an administrator to delete your account."
        >
          {privacyNotice && <Alert variant={privacyNotice.type} className="py-2">{privacyNotice.text}</Alert>}
          <div className="d-flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline-secondary"
              onClick={() => window.open(`${API_BASE_URL}/backend/api/me/export`, "_blank", "noopener")}
            >
              Download my data
            </Button>
            <Button size="sm" variant="outline-danger" onClick={() => setDeleteOpen(true)}>
              Request account deletion
            </Button>
          </div>
          <ConfirmDialog
            show={deleteOpen}
            title="Request account deletion"
            message="This records a deletion request for an administrator to review. Your account stays active until it is processed."
            confirmLabel="Send request"
            busy={deleteBusy}
            onConfirm={requestDeletion}
            onCancel={() => setDeleteOpen(false)}
          />
        </SectionCard>

        <PasswordCard
          changePassword={config.changePassword}
          onSuccess={() => updateUser?.({ must_change_password: 0 })}
        />
      </div>
    </PageErrorBoundary>
  );
};

export default ProfilePage;
