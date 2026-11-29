import React from "react";
import { FiDollarSign, FiFileText } from "react-icons/fi";
import GeneratePayroll from "../../pages/Payroll/GeneratePayroll";
import SalarySlip from "../../pages/Payroll/SalarySlip";
import { PageHeader, TabBar } from "../ui";

const PayrollContent = ({ activeSubTab, setActiveSubTab, selectedEmployeeId }) => (
  <div className="ui-page">
    <PageHeader
      title="Payroll"
      subtitle="Generate monthly payroll and open an employee's salary slip."
      actions={
        <TabBar
          active={activeSubTab}
          onChange={setActiveSubTab}
          tabs={[
            { id: "generate", label: "Generate payroll", icon: <FiDollarSign /> },
            { id: "salarySlip", label: "Salary slip", icon: <FiFileText /> },
          ]}
        />
      }
    />
    {activeSubTab === "generate" && <GeneratePayroll />}
    {activeSubTab === "salarySlip" && <SalarySlip employeeId={selectedEmployeeId} />}
  </div>
);

export default PayrollContent;
