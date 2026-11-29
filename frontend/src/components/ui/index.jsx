/* Shared UI primitives. Every role panel should compose pages from these instead of page-specific markup. */
import React from "react";
import { Button, Modal, Pagination } from "react-bootstrap";
import "./ui.css";

const TONES = {
  success: "ui-badge-success",
  warning: "ui-badge-warning",
  danger: "ui-badge-danger",
  info: "ui-badge-info",
  neutral: "ui-badge-neutral",
};

const STATUS_TONES = {
  active: "success",
  present: "success",
  approved: "success",
  paid: "success",
  completed: "success",
  pending: "warning",
  late: "warning",
  running: "info",
  "in progress": "info",
  "to do": "neutral",
  inactive: "neutral",
  rejected: "danger",
  absent: "danger",
  failed: "danger",
  "on leave": "info",
  "half day": "warning",
  "half-day": "warning",
  "awaiting hr": "info",
  "pending manager": "warning",
  filled: "neutral",
};

const toneForStatus = (status) => {
  const key = String(status || "").toLowerCase().trim();
  return STATUS_TONES[key] || "neutral";
};

export const Badge = ({ tone = "neutral", children, className = "" }) => (
  <span className={`ui-badge ${TONES[tone] || TONES.neutral} ${className}`.trim()}>{children}</span>
);

export const StatusBadge = ({ status, fallback = "—" }) => {
  if (!status) return <span className="ui-value ui-value-muted">{fallback}</span>;
  return <Badge tone={toneForStatus(status)}>{status}</Badge>;
};

export const PageHeader = ({ title, subtitle, actions }) => (
  <header className="ui-page-header">
    <div>
      <h1 className="ui-page-title">{title}</h1>
      {subtitle && <p className="ui-page-subtitle">{subtitle}</p>}
    </div>
    {actions && <div className="ui-actions">{actions}</div>}
  </header>
);

export const SectionCard = ({ title, description, actions, children, className = "" }) => (
  <section className={`ui-card ${className}`.trim()}>
    {(title || actions) && (
      <div className="ui-card-head">
        <div>
          {title && <h2 className="ui-card-title">{title}</h2>}
          {description && <p className="ui-card-desc">{description}</p>}
        </div>
        {actions && <div className="ui-actions">{actions}</div>}
      </div>
    )}
    <div className="ui-card-body">{children}</div>
  </section>
);

export const FieldGrid = ({ children }) => <div className="ui-grid">{children}</div>;

export const Field = ({ label, wide = false, children }) => (
  <div className={`ui-field ${wide ? "ui-field-wide" : ""}`.trim()}>
    <label className="ui-label">{label}</label>
    {children}
  </div>
);

export const FieldValue = ({ value, muted = false }) => {
  const empty = value === undefined || value === null || value === "";
  return <div className={`ui-value ${empty || muted ? "ui-value-muted" : ""}`.trim()}>{empty ? "—" : value}</div>;
};

export const Avatar = ({ src, name = "", size = 96 }) => {
  const initial = String(name || "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <div className="ui-avatar" style={size !== 96 ? { width: size, height: size, fontSize: size / 2.8 } : undefined}>
      {src ? <img src={src} alt={name || "Profile"} /> : <span>{initial}</span>}
    </div>
  );
};

export const StatGrid = ({ children }) => <div className="ui-stat-grid">{children}</div>;

export const StatCard = ({ label, value, icon, tone = "info", onClick }) => {
  const clickable = typeof onClick === "function";
  const handleKeyDown = clickable
    ? (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }
    : undefined;

  return (
    <div
      className={`ui-stat-card ${clickable ? "ui-stat-card-clickable" : ""}`.trim()}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
    >
      {icon && <div className={`ui-stat-icon ui-stat-icon-${tone}`}>{icon}</div>}
      <div>
        <p className="ui-stat-value">{value}</p>
        <p className="ui-stat-label">{label}</p>
      </div>
    </div>
  );
};

export const EmptyState = ({ title = "Nothing here yet", message, action }) => (
  <div className="ui-empty">
    <p className="ui-empty-title">{title}</p>
    {message && <p className="mb-0">{message}</p>}
    {action && <div className="ui-actions justify-content-center mt-3">{action}</div>}
  </div>
);

export const LoadingState = ({ label = "Loading…" }) => (
  <div className="ui-loading">
    <div className="spinner-border text-primary" role="status">
      <span className="visually-hidden">Loading…</span>
    </div>
    <p className="mt-2 mb-0">{label}</p>
  </div>
);

export const ErrorState = ({ title = "Something went wrong", message, onRetry }) => (
  <div className="ui-error">
    <p className="ui-error-title">{title}</p>
    {message && <p className="mb-3">{message}</p>}
    {onRetry && (
      <button type="button" className="btn btn-primary btn-sm" onClick={onRetry}>
        Try again
      </button>
    )}
  </div>
);

export const FormField = ({ label, hint, error, wide = false, children }) => (
  <div className={`ui-field ${wide ? "ui-field-wide" : ""}`.trim()}>
    {label && <label className="ui-label">{label}</label>}
    {children}
    {error ? (
      <div className="text-danger small mt-1">{error}</div>
    ) : (
      hint && <div className="form-text">{hint}</div>
    )}
  </div>
);

export const FormFieldGrid = ({ children }) => <div className="ui-grid">{children}</div>;

export const TabBar = ({ tabs, active, onChange }) => (
  <div className="ui-tabs" role="tablist">
    {tabs.map((tab) => (
      <button
        key={tab.id}
        type="button"
        role="tab"
        aria-selected={active === tab.id}
        className={`ui-tab ${active === tab.id ? "is-active" : ""}`.trim()}
        onClick={() => onChange(tab.id)}
      >
        {tab.icon}
        <span>{tab.label}</span>
      </button>
    ))}
  </div>
);

export const FormActions = ({ children }) => <div className="ui-form-actions">{children}</div>;

export const ModalShell = ({ show, title, description, onHide, size, children, footer }) => (
  <Modal show={show} onHide={onHide} size={size} centered>
    <Modal.Header closeButton>
      <Modal.Title as="h2" className="ui-card-title">{title}</Modal.Title>
    </Modal.Header>
    <Modal.Body>
      {description && <p className="ui-card-desc">{description}</p>}
      {children}
    </Modal.Body>
    {footer && <Modal.Footer>{footer}</Modal.Footer>}
  </Modal>
);

export const ConfirmDialog = ({
  show,
  title = "Please confirm",
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  busy = false,
  onConfirm,
  onCancel,
}) => (
  <ModalShell
    show={show}
    title={title}
    onHide={onCancel}
    footer={
      <>
        <Button variant="outline-secondary" size="sm" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button variant={variant} size="sm" onClick={onConfirm} disabled={busy}>
          {busy ? "Working…" : confirmLabel}
        </Button>
      </>
    }
  >
    <p className="mb-0">{message}</p>
  </ModalShell>
);

export const TablePagination = ({ page, pageCount, onChange, total, noun = "record" }) => {
  if (!pageCount || pageCount <= 1) {
    return total ? <p className="ui-table-caption">{total} {noun}{total === 1 ? "" : "s"}</p> : null;
  }
  return (
    <div className="ui-pagination">
      <span className="ui-table-caption">
        {total} {noun}{total === 1 ? "" : "s"} · page {page} of {pageCount}
      </span>
      <Pagination size="sm" className="mb-0">
        <Pagination.Prev disabled={page <= 1} onClick={() => onChange(page - 1)} />
        {Array.from({ length: pageCount }, (_, index) => (
          <Pagination.Item key={index + 1} active={index + 1 === page} onClick={() => onChange(index + 1)}>
            {index + 1}
          </Pagination.Item>
        ))}
        <Pagination.Next disabled={page >= pageCount} onClick={() => onChange(page + 1)} />
      </Pagination>
    </div>
  );
};

export { default as Calendar } from "./Calendar";

export const DataTable = ({
  columns,
  rows,
  rowKey = "id",
  loading = false,
  error = null,
  onRetry,
  emptyTitle = "Nothing to show",
  emptyMessage,
  caption,
}) => {
  if (loading) return <LoadingState label="Loading…" />;
  if (error) return <ErrorState title="Could not load data" message={error} onRetry={onRetry} />;
  if (!rows || rows.length === 0) {
    return <EmptyState title={emptyTitle} message={emptyMessage} />;
  }

  return (
    <div className="table-responsive">
      <table className="table table-hover align-middle ui-table mb-0">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={column.align === "end" ? "text-end" : undefined}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const key = typeof rowKey === "function" ? rowKey(row) : row[rowKey] ?? index;
            return (
              <tr key={key}>
                {columns.map((column) => (
                  <td key={column.key} className={column.align === "end" ? "text-end" : undefined}>
                    {column.render ? column.render(row, index) : row[column.key] ?? "—"}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {caption && <p className="ui-table-caption">{caption}</p>}
    </div>
  );
};
