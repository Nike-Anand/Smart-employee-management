import React, { useCallback, useState, useEffect, useMemo } from 'react';
import { apiCall } from '../../api';
import { Table, Button, Badge, Form, Spinner, Modal, InputGroup, Dropdown } from 'react-bootstrap';
import { FiSearch, FiCalendar, FiCheck, FiX, FiEye, FiFilter, FiPlus, FiList } from 'react-icons/fi';
import RegularizationQueue from '../attendance/RegularizationQueue';
import { Calendar, DataTable, FormField, FormFieldGrid, PageHeader, SectionCard, TabBar } from '../ui';
import { attendanceEvents } from '../../utils/calendarEvents';

/**
 * ManagerAttendance - Attendance tracking section for managers
 * Features:
 * - View team attendance records
 * - Filter by date range and status
 * - Attendance reports/trends
 * - Detailed view modal
 */
const ManagerAttendance = () => {
  const [attendance, setAttendance] = useState([]);
  const [filteredAttendance, setFilteredAttendance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [view, setView] = useState('calendar');
  const BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');


  useEffect(() => {
    let data = attendance;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      data = (data || []).filter(r =>
        r.employee_name?.toLowerCase().includes(term) ||
        r.employee_id?.toLowerCase().includes(term)
      );
    }
    if (dateFilter) data = (data || []).filter(r => r.date === dateFilter);
    if (statusFilter) data = (data || []).filter(r => r.status === statusFilter);
    setFilteredAttendance(data);
  }, [attendance, searchTerm, dateFilter, statusFilter]);

  const fetchAttendance = useCallback(async () => {
    try {
      const { data } = await apiCall('GET', '/manager/attendance', { query: dateFilter ? { date: dateFilter } : undefined });
      if (data.success) setAttendance(data.records || data.attendance || []);
    } catch (err) {
      console.error('Failed to fetch attendance', err);
    } finally {
      setLoading(false);
    }
  }, [dateFilter]);

  useEffect(() => { fetchAttendance(); }, [fetchAttendance]);


  const handleDateChange = (e) => {
    const date = e.target.value;
    setDateFilter(date);
    if (date) {
      fetchAttendanceByDate(date);
    }
  };

  const fetchAttendanceByDate = async (date) => {
    try {
      const { data } = await apiCall('GET', '/manager/attendance', { query: { date } });
      if (data.success) setAttendance(data.records || data.attendance || []);
    } catch (err) {
      console.error('Failed to fetch attendance by date', err);
    }
  };

  const calendarEvents = useMemo(() => attendanceEvents(filteredAttendance), [filteredAttendance]);

  const columns = [
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => (
        <div>
          <div className="ui-value">{r.employee_name}</div>
          <div className="ui-label mb-0">{r.employee_id}</div>
        </div>
      ),
    },
    { key: 'date', header: 'Date' },
    { key: 'check_in', header: 'Check in', render: (r) => r.check_in || '—' },
    { key: 'check_out', header: 'Check out', render: (r) => r.check_out || '—' },
    { key: 'hours', header: 'Hours', render: (r) => `${r.hours || 0}h` },
    { key: 'status', header: 'Status', render: (r) => getStatusBadge(r.status) },
    {
      key: 'actions',
      header: '',
      align: 'end',
      render: (r) => (
        <Button size="sm" variant="outline-primary" onClick={() => viewDetails(r)}>
          <FiEye size={16} />
        </Button>
      ),
    },
  ];

  const getStatusBadge = (status) => {
    const variants = {
      present: 'success',
      absent: 'danger',
      late: 'warning',
      half_day: 'info',
      on_leave: 'primary',
    };
    return <Badge bg={variants[status] || 'secondary'}>{status}</Badge>;
  };

  const viewDetails = (record) => {
    setSelectedRecord(record);
    setShowModal(true);
  };

  if (loading) {
    return (
      <div className="text-center mt-5">
        <Spinner animation="border" />
      </div>
    );
  }

  return (
    <div className="ui-page">
      <PageHeader title="Attendance Tracking" subtitle="View and filter your team's daily attendance." />

      <SectionCard title="Filters" description="Narrow team attendance by date, status or name.">
        <FormFieldGrid>
          <FormField label="Date">
            <Form.Control size="sm" type="date" value={dateFilter} onChange={handleDateChange} />
          </FormField>
          <FormField label="Status">
            <Form.Select size="sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Status</option>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="late">Late</option>
              <option value="half_day">Half Day</option>
            </Form.Select>
          </FormField>
          <FormField label="Search">
            <Form.Control
              size="sm"
              placeholder="Search by name or ID"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </FormField>
        </FormFieldGrid>
      </SectionCard>

      <TabBar
        tabs={[
          { id: 'calendar', label: 'Calendar', icon: <FiCalendar /> },
          { id: 'list', label: 'Records', icon: <FiList /> },
        ]}
        active={view}
        onChange={setView}
      />

      {view === 'calendar' ? (
        <SectionCard title="Attendance calendar" description="Team attendance by status.">
          <Calendar
            events={calendarEvents}
            legend={[
              { label: 'Present', tone: 'success' },
              { label: 'Late', tone: 'warning' },
              { label: 'Half day', tone: 'info' },
              { label: 'Absent', tone: 'danger' },
            ]}
            emptyLabel="No attendance recorded for the selected filters."
          />
        </SectionCard>
      ) : (
        <SectionCard
          title="Team attendance"
          description={`${filteredAttendance.length} record${filteredAttendance.length === 1 ? '' : 's'} shown.`}
        >
          <DataTable
            columns={columns}
            rows={filteredAttendance}
            rowKey={(r) => r.id}
            emptyTitle="No attendance records"
            emptyMessage="Try different filters."
          />
        </SectionCard>
      )}

      <Modal show={showModal} onClose={() => setShowModal(false)} centered>
        <Modal.Header>
          <Modal.Title>Attendance Details</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {selectedRecord && (
            <>
              <p><strong>Employee:</strong> {selectedRecord.employee_name}</p>
              <p><strong>Date:</strong> {selectedRecord.date}</p>
              <p><strong>Check In:</strong> {selectedRecord.check_in || '--'}</p>
              <p><strong>Check Out:</strong> {selectedRecord.check_out || '--'}</p>
              <p><strong>Hours Worked:</strong> {selectedRecord.hours || 0}h</p>
              <p><strong>Status:</strong> {selectedRecord.status}</p>
              {selectedRecord.remarks && <p><strong>Remarks:</strong> {selectedRecord.remarks}</p>}
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowModal(false)}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>

      <div className="mt-4">
        <RegularizationQueue />
      </div>
    </div>
  );
};

export default ManagerAttendance;
