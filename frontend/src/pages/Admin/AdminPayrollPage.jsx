import React, { useState } from 'react';
import PayrollContent from '../../components/Admin/PayrollContent';

const AdminPayrollPage = () => {
  const [subTab, setSubTab] = useState('generate');
  const [selectedEmployeeId] = useState('');
  return (
    <PayrollContent
      activeSubTab={subTab}
      setActiveSubTab={setSubTab}
      selectedEmployeeId={selectedEmployeeId}
    />
  );
};

export default AdminPayrollPage;

