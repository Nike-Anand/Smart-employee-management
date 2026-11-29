import React, { useState } from 'react';
import DashboardContent from '../../components/Admin/DashboardContent';
import EmployeeRegistrationModal from '../Employee/EmployeeRegistrationModal';
import GroupCreateModal from '../groups/GroupCreateModal';
import { useNavigate } from 'react-router-dom';

const AdminDashboardPage = () => {
  const [showEmployeeModal, setShowEmployeeModal] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const navigate = useNavigate();

  // Map old tab names to new routes
  const handleSetActiveTab = (tab) => {
    const tabRoutes = {
      employees: '/admin/employees',
      groups: '/admin/groups',
      departments: '/admin/departments',
      attendance: '/admin/attendance',
      leave: '/admin/leave',
      payroll: '/admin/payroll',
      tasks: '/admin/tasks',
      holidays: '/admin/holidays',
      settings: '/admin/settings',
      profile: '/admin/profile',
    };
    if (tabRoutes[tab]) navigate(tabRoutes[tab]);
  };

  return (
    <>
      <DashboardContent
        setShowEmployeeModal={setShowEmployeeModal}
        setShowGroupModal={setShowGroupModal}
        setActiveTab={handleSetActiveTab}
      />
      <EmployeeRegistrationModal
        show={showEmployeeModal}
        handleClose={() => setShowEmployeeModal(false)}
      />
      <GroupCreateModal
        show={showGroupModal}
        handleClose={() => setShowGroupModal(false)}
      />
    </>
  );
};

export default AdminDashboardPage;

