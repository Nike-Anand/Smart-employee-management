import React, { useEffect, useState } from "react";
import { apiCall } from "../api";
import { Alert, Button, Form, Spinner } from "react-bootstrap";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FiEye, FiEyeOff, FiLock, FiLogIn, FiUser } from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import PageErrorBoundary from "../components/common/ErrorBoundary";
import { formatLongDate } from "../utils/timeHelpers";

const BASE_URL = import.meta.env.VITE_API_URL || "";

const DEMO_ACCOUNTS = [
  { role: "Admin", identifier: "ADMIN001", password: "Admin@123" },
  { role: "HR", identifier: "HR0001", password: "Hr@001" },
  { role: "Manager", identifier: "EMPMGR001", password: "Mgr@001" },
  { role: "Employee", identifier: "EMP0001", password: "Emp@001" },
];

const LoginFetch = () => {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) navigate("/dashboard", { replace: true });
  }, [user, navigate]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const { ok, status, data } = await apiCall("POST", "/auth/login.php", { body: { employee_id: identifier.trim(), password } });
      if (!ok || !data.success) {
        setError(data.message || `Sign in failed (${status})`);
        return;
      }
      login(data.user);
      const from = location.state?.from;
      navigate(from && from !== "/login" && from !== "/LoginFetch" ? from : "/dashboard", { replace: true });
    } catch {
      setError("Cannot reach the server. Check that the backend is running and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (account) => {
    setIdentifier(account.identifier);
    setPassword(account.password);
    setError("");
  };

  return (
    <PageErrorBoundary>
      <div className="auth-page">
        <div className="auth-card">
          <aside className="auth-brand">
            <div>
              <p className="auth-brand-mark">Desk.in</p>
              <h1 className="auth-brand-title">Employee Management System</h1>
              <p className="auth-brand-text">
                Attendance, leave, payroll and team collaboration in one place. Sign in with your
                employee ID or company email to continue.
              </p>
            </div>
            <div className="auth-brand-meta">
              <span>{formatLongDate()}</span>
              <span>One organisation · Four role panels</span>
            </div>
          </aside>

          <main className="auth-form">
            <div className="auth-form-head">
              <p className="ui-label mb-1">Welcome back</p>
              <h2 className="ui-page-title">Sign in</h2>
              <p className="ui-page-subtitle">Use the credentials issued by your HR team.</p>
            </div>

            {error && (
              <Alert variant="danger" className="py-2" role="alert">
                {error}
              </Alert>
            )}

            <Form onSubmit={handleSubmit} className="d-flex flex-column gap-3">
              <Form.Group>
                <Form.Label>Employee ID or email</Form.Label>
                <div className="auth-input">
                  <FiUser aria-hidden="true" />
                  <Form.Control
                    type="text"
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    placeholder="EMP0001 or you@company.com"
                    autoComplete="username"
                    autoFocus
                    required
                  />
                </div>
              </Form.Group>

              <Form.Group>
                <Form.Label>Password</Form.Label>
                <div className="auth-input">
                  <FiLock aria-hidden="true" />
                  <Form.Control
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Your password"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="auth-visibility"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <FiEyeOff /> : <FiEye />}
                  </button>
                </div>
              </Form.Group>

              <Button type="submit" disabled={submitting} className="d-inline-flex align-items-center justify-content-center gap-2">
                {submitting ? <Spinner animation="border" size="sm" /> : <FiLogIn />}
                {submitting ? "Signing in…" : "Sign in"}
              </Button>
            </Form>

            <p className="auth-footnote text-center">
              <Link to="/forgot-password">Forgot password?</Link>
            </p>

            {import.meta.env.DEV && (
              <details className="auth-demo">
                <summary>Demo accounts</summary>
                <p className="ui-card-desc">
                  Seeded for local testing in development builds only.
                </p>
                <div className="auth-demo-list">
                  {DEMO_ACCOUNTS.map((account) => (
                    <button
                      key={account.identifier}
                      type="button"
                      className="auth-demo-item"
                      onClick={() => fillDemo(account)}
                    >
                      <span>{account.role}</span>
                      <code>{account.identifier}</code>
                      <code>{account.password}</code>
                    </button>
                  ))}
                </div>
              </details>
            )}

            <p className="auth-footnote">
              <Link to="/">Back to home</Link>
            </p>
          </main>
        </div>
      </div>
    </PageErrorBoundary>
  );
};

export default LoginFetch;
