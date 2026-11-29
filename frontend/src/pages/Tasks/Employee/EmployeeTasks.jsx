import React from "react";
import { PageHeader, SectionCard } from "../../../components/ui";
import { formatLongDate } from "../../../utils/timeHelpers";
import EmployeeTasksTable from "./EmployeeTasksTable";

const EmployeeTasks = () => (
  <div className="ui-page">
    <PageHeader title="My Tasks" subtitle={formatLongDate()} />
    <SectionCard
      title="Assigned tasks"
      description="Update progress as you work. Completed tasks stay visible for reference."
    >
      <EmployeeTasksTable />
    </SectionCard>
  </div>
);

export default EmployeeTasks;
