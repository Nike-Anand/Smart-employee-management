import React, { useCallback, useEffect, useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import { api } from "../../api";
import { DataTable, FormField, FormFieldGrid, PageHeader, SectionCard, StatusBadge, TabBar } from "../ui";

const STAGES = ["applied", "screening", "interview", "offer", "hired", "rejected"];

const RecruitmentPage = () => {
  const [tab, setTab] = useState("jobs");
  const [jobs, setJobs] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [jobForm, setJobForm] = useState({ title: "" });
  const [candidateForm, setCandidateForm] = useState({ job_id: "", name: "", email: "", notes: "" });
  const [jobFilter, setJobFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [jobResult, candResult] = await Promise.all([api.getRecruitmentJobs(), api.getCandidates(jobFilter)]);
    setJobs(jobResult.data);
    setCandidates(candResult.data);
    setError(jobResult.error || candResult.error || null);
    setLoading(false);
  }, [jobFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const flash = (type, text) => setNotice({ type, text });

  const submitJob = async (event) => {
    event.preventDefault();
    const result = await api.createJob({ title: jobForm.title.trim() });
    if (!result.success) return flash("danger", result.error);
    setJobForm({ title: "" });
    flash("success", "Job opening created");
    load();
  };

  const toggleJob = async (job) => {
    const result = await api.setJobStatus(job.id, job.status === "open" ? "filled" : "open");
    if (!result.success) return flash("danger", result.error);
    load();
  };

  const submitCandidate = async (event) => {
    event.preventDefault();
    const result = await api.createCandidate({
      job_id: Number(candidateForm.job_id),
      name: candidateForm.name.trim(),
      email: candidateForm.email.trim() || null,
      notes: candidateForm.notes.trim() || null,
    });
    if (!result.success) return flash("danger", result.error);
    setCandidateForm({ job_id: candidateForm.job_id, name: "", email: "", notes: "" });
    flash("success", "Candidate added");
    load();
  };

  const move = async (candidate, stage) => {
    const result = await api.moveCandidate(candidate.id, stage);
    if (!result.success) return flash("danger", result.error);
    load();
  };

  const hire = async (candidate) => {
    const result = await api.hireCandidate(candidate.id);
    if (!result.success) return flash("danger", result.error);
    flash("success", `${result.message}. Temporary password: ${result.temporaryPassword} (shown once; the employee must change it).`);
    load();
  };

  const jobColumns = [
    { key: "title", header: "Opening" },
    { key: "department", header: "Department", render: (row) => row.department || "—" },
    { key: "candidates", header: "Candidates" },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status === "open" ? "Active" : "Filled"} /> },
    {
      key: "actions",
      header: "Actions",
      align: "end",
      render: (row) => (
        <Button size="sm" variant="outline-secondary" onClick={() => toggleJob(row)}>
          Mark {row.status === "open" ? "filled" : "open"}
        </Button>
      ),
    },
  ];

  const candidateColumns = [
    { key: "name", header: "Candidate", render: (row) => <div><div className="ui-value">{row.name}</div><div className="ui-label mb-0">{row.email || "no email"}</div></div> },
    { key: "job_title", header: "Opening" },
    {
      key: "stage",
      header: "Stage",
      render: (row) => (
        row.stage === "hired" ? <StatusBadge status="Hired" /> : (
          <Form.Select size="sm" value={row.stage} onChange={(e) => move(row, e.target.value)} aria-label={`Stage for ${row.name}`}>
            {STAGES.filter((stage) => stage !== "hired").map((stage) => <option key={stage} value={stage}>{stage}</option>)}
          </Form.Select>
        )
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "end",
      render: (row) => (row.stage === "hired" || row.stage === "rejected" ? <span className="ui-value ui-value-muted">{row.employee_id ? `Employee #${row.employee_id}` : "—"}</span> : (
        <Button size="sm" variant="success" onClick={() => hire(row)}>Hire</Button>
      )),
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Recruitment"
        subtitle="Job openings and the candidate pipeline. Hiring creates an employee account with a temporary password."
        actions={<TabBar active={tab} onChange={setTab} tabs={[{ id: "jobs", label: "Job openings" }, { id: "candidates", label: "Candidates" }]} />}
      />
      {notice && (
        <Alert variant={notice.type} dismissible onClose={() => setNotice(null)} className="py-2">{notice.text}</Alert>
      )}

      {tab === "jobs" && (
        <>
          <SectionCard title="New job opening">
            <Form onSubmit={submitJob} className="d-flex gap-2">
              <Form.Control size="sm" placeholder="Job title, e.g. Backend Engineer" value={jobForm.title} onChange={(e) => setJobForm({ title: e.target.value })} required />
              <Button type="submit" size="sm">Create</Button>
            </Form>
          </SectionCard>
          <SectionCard title="Openings">
            <DataTable columns={jobColumns} rows={jobs} rowKey={(row) => row.id} loading={loading} error={error} onRetry={load} emptyTitle="No job openings" emptyMessage="Create the first opening to start tracking candidates." />
          </SectionCard>
        </>
      )}

      {tab === "candidates" && (
        <>
          <SectionCard title="Add candidate">
            <Form onSubmit={submitCandidate}>
              <FormFieldGrid>
                <FormField label="Opening">
                  <Form.Select size="sm" value={candidateForm.job_id} onChange={(e) => setCandidateForm({ ...candidateForm, job_id: e.target.value })} required>
                    <option value="">Select an open role</option>
                    {jobs.filter((job) => job.status === "open").map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
                  </Form.Select>
                </FormField>
                <FormField label="Name">
                  <Form.Control size="sm" value={candidateForm.name} onChange={(e) => setCandidateForm({ ...candidateForm, name: e.target.value })} required />
                </FormField>
                <FormField label="Email" hint="Required before hiring.">
                  <Form.Control size="sm" type="email" value={candidateForm.email} onChange={(e) => setCandidateForm({ ...candidateForm, email: e.target.value })} />
                </FormField>
                <FormField label="Notes">
                  <Form.Control size="sm" value={candidateForm.notes} onChange={(e) => setCandidateForm({ ...candidateForm, notes: e.target.value })} />
                </FormField>
              </FormFieldGrid>
              <div className="mt-3"><Button type="submit" size="sm">Add candidate</Button></div>
            </Form>
          </SectionCard>
          <SectionCard title="Pipeline" actions={
            <Form.Select size="sm" value={jobFilter} onChange={(e) => setJobFilter(e.target.value)} style={{ maxWidth: 240 }} aria-label="Filter by opening">
              <option value="">All openings</option>
              {jobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
            </Form.Select>
          }>
            <DataTable columns={candidateColumns} rows={candidates} rowKey={(row) => row.id} loading={loading} error={error} onRetry={load} emptyTitle="No candidates" emptyMessage="Add candidates to an open role." />
          </SectionCard>
        </>
      )}
    </div>
  );
};

export default RecruitmentPage;
