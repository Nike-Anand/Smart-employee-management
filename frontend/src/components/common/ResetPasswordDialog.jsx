import React, { useEffect, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import { FiCopy } from "react-icons/fi";
import { api } from "../../api";
import { FormActions, FormField, FormFieldGrid, ModalShell } from "../ui";

const ResetPasswordDialog = ({ show, employee, onClose, onDone }) => {
  const [mode, setMode] = useState("generate");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");

  useEffect(() => {
    if (show) {
      setMode("generate");
      setPassword("");
      setError("");
      setResult("");
      setBusy(false);
    }
  }, [show, employee]);

  const submit = async (event) => {
    event.preventDefault();
    if (!employee) return;
    if (mode === "custom" && password.length < 8) {
      setError("Custom password must be at least 8 characters");
      return;
    }
    setBusy(true);
    setError("");
    const { success, temporaryPassword, error: err } = await api.resetUserPassword({
      employeeId: employee.employee_id,
      newPassword: mode === "custom" ? password : undefined,
    });
    setBusy(false);
    if (!success) {
      setError(err || "Password could not be reset");
      return;
    }
    setResult(temporaryPassword || password);
    onDone?.();
  };

  const copyResult = async () => {
    try {
      await navigator.clipboard.writeText(result);
    } catch {
      setError("Copy failed — select and copy the password manually.");
    }
  };

  return (
    <ModalShell
      show={show}
      title={`Reset password${employee ? ` — ${employee.name}` : ""}`}
      description={
        employee
          ? `${employee.name} (${employee.employee_id}) will be signed out of existing sessions and must change the password at next login.`
          : undefined
      }
      onHide={onClose}
      footer={
        result ? (
          <Button size="sm" onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="outline-secondary" size="sm" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form="reset-password-form" size="sm" disabled={busy}>
              {busy ? "Resetting…" : "Reset password"}
            </Button>
          </>
        )
      }
    >
      {error && <Alert variant="danger" className="py-2">{error}</Alert>}

      {result ? (
        <div>
          <p className="ui-value mb-2">Share this temporary password with the employee through a secure channel:</p>
          <div className="d-flex gap-2 align-items-center">
            <Form.Control readOnly value={result} className="font-monospace" />
            <Button size="sm" variant="outline-secondary" onClick={copyResult}>
              <FiCopy className="me-1" />
              Copy
            </Button>
          </div>
          <p className="ui-value ui-value-muted mt-3 mb-0">
            They will be required to change it from My Profile after signing in.
          </p>
        </div>
      ) : (
        <Form id="reset-password-form" onSubmit={submit}>
          <FormFieldGrid>
            <FormField label="Password mode" wide>
              <div className="d-flex flex-wrap gap-3">
                <Form.Check
                  type="radio"
                  id="reset-generate"
                  name="reset-mode"
                  label="Generate a temporary password"
                  checked={mode === "generate"}
                  onChange={() => setMode("generate")}
                />
                <Form.Check
                  type="radio"
                  id="reset-custom"
                  name="reset-mode"
                  label="Set a specific password"
                  checked={mode === "custom"}
                  onChange={() => setMode("custom")}
                />
              </div>
            </FormField>
            {mode === "custom" && (
              <FormField label="New password" wide hint="At least 8 characters. The employee must change it at next login.">
                <Form.Control
                  type="text"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                />
              </FormField>
            )}
          </FormFieldGrid>
          <FormActions>
            <span className="ui-value ui-value-muted">
              Manager and HR passwords can only be reset by an admin.
            </span>
          </FormActions>
        </Form>
      )}
    </ModalShell>
  );
};

export default ResetPasswordDialog;
