import React from 'react';
import VoltLayout from './VoltLayout';
import { FiHome, FiUser, FiDollarSign, FiCheckSquare, FiCalendar, FiFileText, FiMessageCircle, FiSun, FiBell } from 'react-icons/fi';

const employeeNav = [
  { path: '/employee/dashboard',   label: 'Dashboard',        icon: FiHome,         end: true, module: 'dashboard' },
  { path: '/employee/profile',     label: 'My Profile',       icon: FiUser, module: 'profile' },
  { path: '/employee/attendance',  label: 'Time & Attendance', icon: FiCalendar, module: 'attendance' },
  { path: '/employee/leave',       label: 'Leave',            icon: FiFileText, module: 'leave' },
  { path: '/employee/salary-slip', label: 'Payslips',         icon: FiDollarSign, module: 'payroll' },
  { path: '/employee/tasks',       label: 'My Tasks',         icon: FiCheckSquare, module: 'tasks' },
  { path: '/employee/holidays',    label: 'Holidays',         icon: FiSun, module: 'holidays' },
  { path: '/employee/announcements', label: 'Announcements',  icon: FiBell, module: 'announcements' },
  { path: '/employee/chat',        label: 'Team Chat',        icon: FiMessageCircle, module: 'chat' },
];

const EmployeeLayout = ({ children }) => (
  <VoltLayout navItems={employeeNav} brandName="Employee Portal" brandInitials="EMP">
    {children}
  </VoltLayout>
);

export default EmployeeLayout;

