import React, { useCallback, useState, useEffect, useMemo } from 'react';
import { apiCall } from '../../api';
import { Table, Button, Badge, Form, Spinner, Modal, InputGroup } from 'react-bootstrap';
import { FiSearch, FiCheck, FiX, FiClock, FiAlertCircle, FiEdit, FiCalendar, FiList } from 'react-icons/fi';
import { leaveStatusLabel } from '../../utils/leaveStatus';
import { Calendar, DataTable, FormField, FormFieldGrid, PageHeader, SectionCard, TabBar } from '../ui';
import { leaveEvents, LEAVE_LEGEND } from '../../utils/calendarEvents';

/**
 * ManagerLeaveRequests - Leave management section for managers
 * Features:
 * - Display pending leave requests from team members
 * - Approve/Reject/Defer leave requests with confirmation modal
 * - Filter by employee name, leave type, and status
 * - View employee leave balance
 */
const ManagerLeaveRequests = () => {
  const [leaves, setLeaves] = useState([]);
  const [filteredLeaves, setFilteredLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('pending');
  const [view, setView] = useState('calendar');
  const [showModal, setShowModal] = useState(false);
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [action, setAction] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [remarks, setRemarks] = useState('');
  const BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');


  useEffect(() => {
    let data = leaves;
    if (statusFilter) data = (data || []).filter(l => l.status === statusFilter);
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      data = (data || []).filter(l =>
        l.employee_name?.toLowerCase().includes(term) ||
        l.employee_id?.toLowerCase().includes(term) ||
        l.leave_type?.toLowerCase().includes(term)
      );
    }
    setFilteredLeaves(data);
  }, [leaves, searchTerm, statusFilter]);

  const fetchLeaves = useCallback(async () => {
    try {
      const { data } = await apiCall('GET', '/manager/leave_requests', { query: { status: statusFilter } });
      if (data.success) setLeaves(data.requests || data.leaves || []);
    } catch (err) {
      console.error('Failed to fetch leaves', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => { fetchLeaves(); }, [fetchLeaves]);


  const handleAction = (leave, act) => {
    setSelectedLeave(leave);
    setAction(act);
    setRemarks('');
    setShowModal(true);
  };

  const confirmAction = async () => {
    if (!selectedLeave) return;
    setSubmitting(true);
    try {
      const { data } = await apiCall('POST', '/manager/leave_requests', { body: { id: selectedLeave.id, action, remarks } });
      if (data.success) {
        setShowModal(false);
        fetchLeaves();
      } else {
        alert(data.message || 'Action failed');
      }
    } catch (err) {
      console.error('Action failed', err);
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status) => {
    const variants = {
      pending: 'warning',
      approved: 'success',
      rejected: 'danger',
      deferred: 'info',
    };
    return <Badge bg={variants[status] || 'secondary'}>{status}</Badge>;
  };

  const calendarEvents = useMemo(() => leaveEvents(filteredLeaves, { showEmployee: true }), [filteredLeaves]);

  const columns = [
    {
      key: 'employee',
      header: 'Employee',
      render: (l) => (
        <div>
          <div className="ui-value">{l.employee_name}</div>
          <div className="ui-label mb-0">{l.employee_id}</div>
        </div>
      ),
    },
    { key: 'leave_type', header: 'Type', render: (l) => l.leave_type },
    { key: 'dates', header: 'Dates', render: (l) => `${l.from_date} → ${l.to_date}` },
    { key: 'days', header: 'Days', render: (l) => l.days },
    { key: 'status', header: 'Status', render: (l) => getStatusBadge(leaveStatusLabel(l)) },
    {
      key: 'actions',
      header: '',
      align: 'end',
      render: (l) =>
        l.status === 'pending' && !l.manager_approved_at ? (
          <div className="d-flex gap-1 justify-content-end">
            <Button size="sm" variant="success" onClick={() => handleAction(l, 'approve')} title="Approve">
              <FiCheck size={15} />
            </Button>
            <Button size="sm" variant="danger" onClick={() => handleAction(l, 'reject')} title="Reject">
              <FiX size={15} />
            </Button>
            <Button size="sm" variant="info" onClick={() => handleAction(l, 'defer')} title="Defer">
              <FiClock size={15} />
            </Button>
          </div>
        ) : null,
    },
  ];

  if (loading) {
    return (
      <div className="text-center mt-5">
        <Spinner animation="border" />
      </div>
    );
  }

  return (
    <div className="ui-page">
      <PageHeader title="Leave Requests" subtitle="Review and action your team's leave requests." />

      <SectionCard title="Filters" description="Filter requests by status or team member.">
        <FormFieldGrid>
          <FormField label="Status">
            <Form.Select size="sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="deferred">Deferred</option>
            </Form.Select>
          </FormField>
          <FormField label="Search">
            <Form.Control
              size="sm"
              placeholder="Search by name, ID, or leave type"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </FormField>
        </FormFieldGrid>
      </SectionCard>

      <TabBar
        tabs={[
          { id: 'calendar', label: 'Calendar', icon: <FiCalendar /> },
          { id: 'list', label: 'Requests', icon: <FiList /> },
        ]}
        active={view}
        onChange={setView}
      />

      {view === 'calendar' ? (
        <SectionCard title="Team leave calendar" description="Pending, approved and rejected leave.">
          <Calendar events={calendarEvents} legend={LEAVE_LEGEND} emptyLabel="No leave requests match the filters." />
        </SectionCard>
      ) : (
        <SectionCard
          title="Leave requests"
          description={`${filteredLeaves.length} request${filteredLeaves.length === 1 ? '' : 's'} shown.`}
        >
          <DataTable
            columns={columns}
            rows={filteredLeaves}
            rowKey={(l) => l.id}
            emptyTitle="No leave requests"
            emptyMessage="Adjust the filters to see requests."
          />
        </SectionCard>
      )}

      <Modal show={showModal} onClose={() => setShowModal(false)} centered>
        <Modal.Header>
          <Modal.Title>{action} Leave Request</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {selectedLeave && (
            <>
              <p>
                Confirm <strong>{action}</strong> for <strong>{selectedLeave.employee_name}</strong>?
              </p>
              <Form.Group>
                <Form.Label>Remarks</Form.Label>
                <Form.Control
                  as="textarea"
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Add remarks (optional)"
                />
              </Form.Group>
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowModal(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={confirmAction} disabled={submitting}>
            {submitting ? 'Processing...' : 'Confirm'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default ManagerLeaveRequests;
