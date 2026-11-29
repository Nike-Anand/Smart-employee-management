import React, { useCallback, useEffect, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiDollarSign, FiDownload, FiRefreshCw } from "react-icons/fi";
import * as XLSX from "xlsx";
import { api } from "../../api";
import {
  DataTable,
  PageHeader,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
} from "../../components/ui";
import { formatMonthKey } from "../../utils/timeHelpers";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const money = (value) => currency.format(Number(value) || 0);

const GeneratePayroll = () => {
  const [month, setMonth] = useState(formatMonthKey());
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [marking, setMarking] = useState(null);

  const load = useCallback(async (targetMonth) => {
    setLoading(true);
    const result = await api.getPayrollReports({ month: targetMonth });
    setRows(result.data);
    setSummary(result.summary);
    setError(result.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    load(month);
  }, [load, month]);

  const generate = async () => {
    setGenerating(true);
    setNotice("");
    setActionError("");
    const result = await api.generatePayroll({ month });
    setGenerating(false);
    if (!result.success) {
      setActionError(result.error || "Payroll generation failed");
      return;
    }
    setNotice(result.message || "Payroll generated");
    load(month);
  };

  const markPaid = async (row) => {
    setMarking(row.id);
    setActionError("");
    const result = await api.markPayrollPaid(row.id);
    setMarking(null);
    if (!result.success) {
      setActionError(result.error || "Could not mark as paid");
      return;
    }
    setNotice(`${row.employee_name} marked as paid`);
    load(month);
  };

  const exportPayroll = () => {
    const sheetRows = [
      [`Payroll ${month}`],
      [],
      ["Employee", "Employee ID", "Gross", "PF", "Tax", "Unpaid days", "Unpaid deduction", "Net pay", "Status"],
      ...rows.map((row) => [
        row.employee_name,
        row.employee_id,
        row.gross,
        row.pf,
        row.tax,
        row.unpaid_leave_days,
        row.unpaid_deduction,
        row.net_pay,
        row.status,
      ]),
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(sheetRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Payroll");
    XLSX.writeFile(workbook, `Payroll_${month}.xlsx`);
  };

  const columns = [
    { key: "employee_name", header: "Employee" },
    { key: "employee_id", header: "Employee ID" },
    { key: "branch", header: "Branch", render: (row) => row.branch || "—" },
    { key: "gross", header: "Gross", render: (row) => money(row.gross) },
    {
      key: "deductions",
      header: "Deductions",
      render: (row) => money(Number(row.pf) + Number(row.tax) + Number(row.unpaid_deduction)),
    },
    { key: "net_pay", header: "Net pay", render: (row) => <strong>{money(row.net_pay)}</strong> },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "Actions",
      align: "end",
      render: (row) =>
        row.status === "paid" ? (
          <span className="ui-value ui-value-muted">Paid</span>
        ) : (
          <Button size="sm" variant="outline-success" onClick={() => markPaid(row)} disabled={marking === row.id}>
            {marking === row.id ? "Updating…" : "Mark paid"}
          </Button>
        ),
    },
  ];

  return (
    <div className="d-flex flex-column gap-4">
      <SectionCard
        title="Run payroll"
        description="Generate monthly payroll from salary structures and attendance-driven unpaid days."
        actions={
          <div className="d-flex gap-2">
            <Form.Control
              size="sm"
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              style={{ maxWidth: 170 }}
            />
            <Button size="sm" onClick={generate} disabled={generating}>
              {generating ? <FiRefreshCw className="me-1" /> : <FiDollarSign className="me-1" />}
              {generating ? "Generating…" : "Generate payroll"}
            </Button>
            <Button size="sm" variant="outline-primary" onClick={exportPayroll} disabled={rows.length === 0}>
              <FiDownload className="me-1" />
              Export
            </Button>
          </div>
        }
      >
        {notice && (
          <div className="ui-banner ui-banner-success mb-3">
            {notice}
            <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setNotice("")}>
              Dismiss
            </button>
          </div>
        )}
        {actionError && (
          <div className="ui-banner ui-banner-danger mb-3">
            {actionError}
            <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setActionError("")}>
              Dismiss
            </button>
          </div>
        )}
        <StatGrid>
          <StatCard label="Employees" value={summary?.employees ?? rows.length} tone="info" />
          <StatCard label="Total net" value={money(summary?.total_net ?? 0)} tone="neutral" />
          <StatCard label="Paid" value={money(summary?.paid_net ?? 0)} tone="success" />
          <StatCard label="Pending" value={money(summary?.pending_net ?? 0)} tone="warning" />
        </StatGrid>
      </SectionCard>

      <SectionCard title={`Payroll — ${month}`} description="Only pending rows can be regenerated; paid rows are preserved.">
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={() => load(month)}
          emptyTitle="No payroll for this month"
          emptyMessage="Generate payroll to create rows for active employees."
        />
      </SectionCard>
    </div>
  );
};

export default GeneratePayroll;
