import React from 'react';
import VoltLayout from './VoltLayout';
import { FiHome, FiFileText, FiCalendar, FiUsers, FiMessageCircle, FiUser, FiCheckSquare } from 'react-icons/fi';

const managerNav = [
  { path: '/manager/dashboard',  label: 'Dashboard',      icon: FiHome,          end: true, module: 'dashboard' },
  { path: '/manager/leaves',     label: 'Leave Requests', icon: FiFileText, module: 'leave' },
  { path: '/manager/leave',      label: 'My Leave',       icon: FiFileText, module: 'leave' },
  { path: '/manager/attendance', label: 'Attendance',     icon: FiCalendar, module: 'attendance' },
  { path: '/manager/employees',  label: 'Team Members',   icon: FiUsers, module: 'employees' },
  { path: '/manager/tasks',      label: 'Tasks',          icon: FiCheckSquare, module: 'tasks' },
  { path: '/manager/chat',       label: 'Team Chat',      icon: FiMessageCircle, module: 'chat' },
  { path: '/manager/profile',    label: 'My Profile',     icon: FiUser, module: 'profile' },
];

const ManagerLayout = ({ children }) => (
  <VoltLayout navItems={managerNav} brandName="Manager Panel" brandInitials="MGR">
    {children}
  </VoltLayout>
);

export default ManagerLayout;

