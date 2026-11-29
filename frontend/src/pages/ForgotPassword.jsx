import React, { useState } from "react";
import { Alert, Button, Form, Spinner } from "react-bootstrap";
import { Link } from "react-router-dom";
import PageErrorBoundary from "../components/common/ErrorBoundary";
import { api } from "../api";

const ForgotPassword = () => {
  const [identifier, setIdentifier] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [resetLink, setResetLink] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setMessage("");
    setResetLink("");
    const result = await api.forgotPassword(identifier.trim());
    setSubmitting(false);
    if (!result.success) {
      setError(result.error || "The request could not be processed");
      return;
    }
    setMessage(result.message || "If the account exists, a reset link has been generated.");
    setResetLink(result.resetLink || "");
  };

  return (
    <PageErrorBoundary>
      <div className="auth-page">
        <div className="auth-card auth-card-single">
          <main className="auth-form">
            <div className="auth-form-head">
              <p className="ui-label mb-1">Account recovery</p>
              <h2 className="ui-page-title">Forgot password</h2>
              <p className="ui-page-subtitle">
                Enter your employee ID or company email. A reset link is valid for 30 minutes.
              </p>
            </div>

            {error && <Alert variant="danger" className="py-2">{error}</Alert>}
            {message && <Alert variant="success" className="py-2">{message}</Alert>}
            {resetLink && (
              <Alert variant="info" className="py-2">
                <div className="small mb-1">Development mode: open the generated link directly.</div>
                <Link to={resetLink} className="fw-semibold">Open reset link</Link>
              </Alert>
            )}

            <Form onSubmit={handleSubmit} className="d-flex flex-column gap-3">
              <Form.Group>
                <Form.Label>Employee ID or email</Form.Label>
                <Form.Control
                  type="text"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  placeholder="EMP0001 or you@company.com"
                  autoComplete="username"
                  autoFocus
                  required
                />
              </Form.Group>
              <Button type="submit" disabled={submitting} className="d-inline-flex align-items-center justify-content-center gap-2">
                {submitting && <Spinner animation="border" size="sm" />}
                {submitting ? "Sending…" : "Generate reset link"}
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

export default ForgotPassword;
