import React from 'react';
import VoltLayout from './VoltLayout';
import { FiHome, FiUsers, FiCalendar, FiFileText, FiDollarSign, FiLayers, FiSun, FiBell, FiUserPlus, FiBarChart2, FiCheckSquare, FiClock, FiSettings, FiUser, FiMessageCircle, FiBriefcase } from 'react-icons/fi';

const hrNav = [
  { path: '/hr/dashboard',     label: 'Dashboard',      icon: FiHome,         end: true, module: 'dashboard' },
  { path: '/hr/employees',     label: 'Employees',      icon: FiUsers, module: 'employees' },
  { path: '/hr/attendance',    label: 'Attendance',     icon: FiCalendar, module: 'attendance' },
  { path: '/hr/leave-requests',label: 'Leave Requests', icon: FiFileText, module: 'leave' },
  { path: '/hr/payroll',       label: 'Payroll',        icon: FiDollarSign, module: 'payroll' },
  { path: '/hr/departments',   label: 'Departments',    icon: FiLayers, module: 'departments' },
  { path: '/hr/holidays',      label: 'Holidays',       icon: FiSun, module: 'holidays' },
  { path: '/hr/announcements', label: 'Announcements',  icon: FiBell, module: 'announcements' },
  { path: '/hr/recruitment',   label: 'Recruitment',    icon: FiUserPlus, module: 'recruitment' },
  { path: '/hr/chat',          label: 'Team Chat',      icon: FiMessageCircle, module: 'chat' },
  { path: '/hr/reports',       label: 'Reports',        icon: FiBarChart2, module: 'reports' },
  { path: '/hr/tasks',         label: 'Tasks',          icon: FiCheckSquare, module: 'tasks' },
  { path: '/hr/projects',      label: 'Projects',       icon: FiBriefcase, module: 'reports' },
  { path: '/hr/time-tracking', label: 'Time Tracking',  icon: FiClock, module: 'attendance' },
  { path: '/hr/settings',      label: 'Settings',       icon: FiSettings, module: 'settings' },
  { path: '/hr/profile',       label: 'HR Profile',     icon: FiUser, module: 'profile' },
];

const HrLayout = ({ children }) => (
  <VoltLayout navItems={hrNav} brandName="HR Panel" brandInitials="HR">
    {children}
  </VoltLayout>
);

export default HrLayout;

