import React from 'react';
import VoltLayout from './VoltLayout';
import { FiHome, FiUsers, FiFolder, FiLayers, FiCalendar, FiBook, FiDollarSign, FiCheckSquare, FiSun, FiSettings, FiUser, FiMessageCircle, FiUserPlus, FiBarChart2, FiFileText, FiBriefcase } from 'react-icons/fi';

const adminNav = [
  { path: '/admin/dashboard', label: 'Dashboard',   icon: FiHome,        end: true, module: 'dashboard' },
  { path: '/admin/employees', label: 'Employees',   icon: FiUsers, module: 'employees' },
  { path: '/admin/groups',    label: 'Groups',      icon: FiFolder, module: 'groups' },
  { path: '/admin/departments',label:'Departments', icon: FiLayers, module: 'departments' },
  { path: '/admin/attendance',label: 'Attendance',  icon: FiCalendar, module: 'attendance' },
  { path: '/admin/leave',     label: 'Leave',       icon: FiBook, module: 'leave' },
  { path: '/admin/payroll',   label: 'Payroll',     icon: FiDollarSign, module: 'payroll' },
  { path: '/admin/tasks',     label: 'Tasks',       icon: FiCheckSquare, module: 'tasks' },
  { path: '/admin/projects',  label: 'Projects',    icon: FiBriefcase, module: 'reports' },
  { path: '/admin/holidays',  label: 'Holidays',    icon: FiSun, module: 'holidays' },
  { path: '/admin/leave-admin', label: 'Leave setup', icon: FiSettings, module: 'settings' },
  { path: '/admin/chat',      label: 'Chat',        icon: FiMessageCircle, module: 'chat' },
  { path: '/admin/recruitment', label: 'Recruitment', icon: FiUserPlus, module: 'recruitment' },
  { path: '/admin/reports',   label: 'Reports',     icon: FiBarChart2, module: 'reports' },
  { path: '/admin/audit',     label: 'Audit log',   icon: FiFileText, module: 'audit' },
  { path: '/admin/settings',  label: 'Settings',    icon: FiSettings, module: 'settings' },
  { path: '/admin/profile',   label: 'Profile',     icon: FiUser, module: 'profile' },
];

const AdminLayout = ({ children }) => (
  <VoltLayout navItems={adminNav} brandName="Admin Panel" brandInitials="AP">
    {children}
  </VoltLayout>
);

export default AdminLayout;

