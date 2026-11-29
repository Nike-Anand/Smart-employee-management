import React, { useCallback, useEffect, useState } from "react";
import { Button, Form } from "react-bootstrap";
import * as XLSX from "xlsx";
import { api } from "../../api";
import { DataTable, FormField, FormFieldGrid, PageHeader, SectionCard, StatCard, StatGrid } from "../ui";

const firstOfMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
};
const today = () => new Date().toISOString().slice(0, 10);
const sum = (rows, key) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);

const ReportsPage = () => {
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(today());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await api.getReportSummary({ from, to });
    setReport(result.data);
    setError(result.error);
    setLoading(false);
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const exportWorkbook = () => {
    if (!report) return;
    const book = XLSX.utils.book_new();
    const add = (name, rows) => XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows.length ? rows : [{ note: "no data" }]), name);
    add("Headcount", report.headcount);
    add("Attendance", report.attendance);
    add("Leave", report.leave);
    add("Payroll", report.payroll);
    XLSX.writeFile(book, `Report_${report.range.from}_${report.range.to}.xlsx`);
  };

  const attendanceTotal = report ? sum(report.attendance, "count") : 0;
  const present = report ? (report.attendance.find((row) => row.status === "present")?.count || 0) : 0;
  const pendingLeave = report ? (report.leave.find((row) => row.status === "pending")?.count || 0) : 0;
  const netPay = report ? sum(report.payroll, "net") : 0;

  return (
    <div className="ui-page">
      <PageHeader
        title="Reports"
        subtitle="Headcount, attendance, leave and payroll for a date range. Results follow your access scope."
        actions={<Button size="sm" variant="outline-primary" onClick={exportWorkbook} disabled={!report}>Export Excel</Button>}
      />
      <SectionCard title="Range">
        <FormFieldGrid>
          <FormField label="From"><Form.Control size="sm" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></FormField>
          <FormField label="To"><Form.Control size="sm" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></FormField>
        </FormFieldGrid>
      </SectionCard>
      {error && <div className="ui-banner ui-banner-danger">{error}</div>}
      <StatGrid>
        <StatCard label="Attendance records" value={attendanceTotal} tone="info" />
        <StatCard label="Present" value={present} tone="success" />
        <StatCard label="Leave requests pending" value={pendingLeave} tone="warning" />
        <StatCard label="Net payroll (months in range)" value={netPay.toLocaleString("en-IN")} tone="neutral" />
      </StatGrid>
      <SectionCard title="Headcount by department">
        <DataTable columns={[{ key: "department", header: "Department" }, { key: "count", header: "Active employees" }]} rows={report?.headcount || []} rowKey="department" loading={loading} onRetry={load} emptyTitle="No employees in scope" />
      </SectionCard>
      <SectionCard title="Attendance by status">
        <DataTable columns={[{ key: "status", header: "Status" }, { key: "count", header: "Records" }]} rows={report?.attendance || []} rowKey="status" loading={loading} emptyTitle="No attendance in this range" />
      </SectionCard>
      <SectionCard title="Leave by status">
        <DataTable columns={[{ key: "status", header: "Status" }, { key: "count", header: "Requests" }, { key: "days", header: "Days" }]} rows={report?.leave || []} rowKey="status" loading={loading} emptyTitle="No leave in this range" />
      </SectionCard>
      <SectionCard title="Payroll by month">
        <DataTable columns={[
          { key: "month", header: "Month" },
          { key: "employees", header: "Employees" },
          { key: "net", header: "Net", render: (row) => Number(row.net || 0).toLocaleString("en-IN") },
          { key: "paid", header: "Paid", render: (row) => Number(row.paid || 0).toLocaleString("en-IN") },
        ]} rows={report?.payroll || []} rowKey="month" loading={loading} emptyTitle="No payroll in this range" />
      </SectionCard>
    </div>
  );
};

export default ReportsPage;
