import React, { useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import { SectionCard } from "../ui";
const PasswordCard = ({ changePassword, onSuccess }) => {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const update = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (form.next.length < 6) {
      setError("New password must be at least 6 characters");
      return;
    }
    if (form.next !== form.confirm) {
      setError("New passwords do not match");
      return;
    }
    setSubmitting(true);
    try {
      const message = await changePassword({
        currentPassword: form.current,
        newPassword: form.next,
      });
      setSuccess(message || "Password changed successfully");
      setForm({ current: "", next: "", confirm: "" });
      onSuccess?.();
    } catch (err) {
      setError(err.message || "Password change failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SectionCard
      title="Security"
      description="Use a strong password you do not use anywhere else."
    >
      {!changePassword ? (
        <div className="ui-banner ui-banner-info">
          Password changes for this role are handled by your administrator. Contact HR if you need to reset your password.
        </div>
      ) : (
        <>
          {error && <Alert variant="danger" className="py-2">{error}</Alert>}
          {success && <Alert variant="success" className="py-2">{success}</Alert>}
          <Form onSubmit={handleSubmit} className="ui-grid">
            <Form.Group>
              <Form.Label className="ui-label">Current password</Form.Label>
              <Form.Control
                type="password"
                size="sm"
                value={form.current}
                onChange={(e) => update("current", e.target.value)}
                autoComplete="current-password"
                required
              />
            </Form.Group>
            <Form.Group>
              <Form.Label className="ui-label">New password</Form.Label>
              <Form.Control
                type="password"
                size="sm"
                value={form.next}
                onChange={(e) => update("next", e.target.value)}
                autoComplete="new-password"
                required
              />
            </Form.Group>
            <Form.Group>
              <Form.Label className="ui-label">Confirm new password</Form.Label>
              <Form.Control
                type="password"
                size="sm"
                value={form.confirm}
                onChange={(e) => update("confirm", e.target.value)}
                autoComplete="new-password"
                required
              />
            </Form.Group>
            <div className="ui-field-wide">
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting ? "Changing…" : "Change password"}
              </Button>
            </div>
          </Form>
        </>
      )}
    </SectionCard>
  );
};

export default PasswordCard;
