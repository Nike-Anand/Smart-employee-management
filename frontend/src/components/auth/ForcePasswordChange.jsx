import React, { useState } from "react";
import { Alert, Button, Form, Spinner } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api";

const ForcePasswordChange = () => {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    if (next.length < 8) {
      setError("New password must be at least 8 characters");
      return;
    }
    if (next !== confirm) {
      setError("New passwords do not match");
      return;
    }
    setSubmitting(true);
    const { success, error: err } = await api.changePassword({ currentPassword: current, newPassword: next });
    setSubmitting(false);
    if (!success) {
      setError(err || "Password could not be changed");
      return;
    }
    updateUser({ must_change_password: 0 });
    navigate("/dashboard", { replace: true });
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="auth-page">
      <div className="auth-card auth-card-single">
        <main className="auth-form">
          <div className="auth-form-head">
            <p className="ui-label mb-1">Security</p>
            <h2 className="ui-page-title">Set a new password</h2>
            <p className="ui-page-subtitle">
              {user?.name ? `${user.name}, ` : ""}you are signed in with a temporary password. Choose a personal password to continue.
            </p>
          </div>

          {error && <Alert variant="danger" className="py-2">{error}</Alert>}

          <Form onSubmit={handleSubmit} className="d-flex flex-column gap-3">
            <Form.Group>
              <Form.Label>Temporary password</Form.Label>
              <Form.Control
                type="password"
                value={current}
                onChange={(event) => setCurrent(event.target.value)}
                autoComplete="current-password"
                required
              />
            </Form.Group>
            <Form.Group>
              <Form.Label>New password</Form.Label>
              <Form.Control
                type="password"
                value={next}
                onChange={(event) => setNext(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
              <Form.Text>At least 8 characters.</Form.Text>
            </Form.Group>
            <Form.Group>
              <Form.Label>Confirm new password</Form.Label>
              <Form.Control
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
                required
              />
            </Form.Group>
            <div className="d-flex gap-2">
              <Button type="submit" disabled={submitting} className="d-inline-flex align-items-center gap-2">
                {submitting && <Spinner animation="border" size="sm" />}
                {submitting ? "Saving…" : "Save password"}
              </Button>
              <Button type="button" variant="outline-secondary" onClick={handleLogout} disabled={submitting}>
                Sign out
              </Button>
            </div>
          </Form>
        </main>
      </div>
    </div>
  );
};

export default ForcePasswordChange;
