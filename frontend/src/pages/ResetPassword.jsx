import React, { useState } from "react";
import { Alert, Button, Form, Spinner } from "react-bootstrap";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import PageErrorBoundary from "../components/common/ErrorBoundary";
import { api } from "../api";

const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setSubmitting(true);
    const result = await api.resetPassword({ token, newPassword: password });
    setSubmitting(false);
    if (!result.success) {
      setError(result.error || "The password could not be reset");
      return;
    }
    setSuccess(result.message || "Password reset successfully");
    setPassword("");
    setConfirm("");
    setTimeout(() => navigate("/login", { replace: true }), 1500);
  };

  if (!token) {
    return (
      <PageErrorBoundary>
        <div className="auth-page">
          <div className="auth-card auth-card-single">
            <main className="auth-form">
              <h2 className="ui-page-title">Reset link missing</h2>
              <p className="ui-page-subtitle">This page needs a valid token from your reset link.</p>
              <Link to="/forgot-password" className="btn btn-primary btn-sm mt-3">Request a new link</Link>
            </main>
          </div>
        </div>
      </PageErrorBoundary>
    );
  }

  return (
    <PageErrorBoundary>
      <div className="auth-page">
        <div className="auth-card auth-card-single">
          <main className="auth-form">
            <div className="auth-form-head">
              <p className="ui-label mb-1">Account recovery</p>
              <h2 className="ui-page-title">Choose a new password</h2>
              <p className="ui-page-subtitle">The link expires 30 minutes after it was generated and can be used once.</p>
            </div>

            {error && <Alert variant="danger" className="py-2">{error}</Alert>}
            {success && <Alert variant="success" className="py-2">{success}. Redirecting to sign in…</Alert>}

            <Form onSubmit={handleSubmit} className="d-flex flex-column gap-3">
              <Form.Group>
                <Form.Label>New password</Form.Label>
                <Form.Control
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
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
              <Button type="submit" disabled={submitting || Boolean(success)} className="d-inline-flex align-items-center justify-content-center gap-2">
                {submitting && <Spinner animation="border" size="sm" />}
                {submitting ? "Resetting…" : "Reset password"}
              </Button>
            </Form>

            <p className="auth-footnote">
              <Link to="/login">Back to sign in</Link>
            </p>
          </main>
        </div>
      </div>
    </PageErrorBoundary>
  );
};

export default ResetPassword;
