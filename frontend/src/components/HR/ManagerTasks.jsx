import React, { useState } from "react";
import { FiCheckSquare, FiUserPlus } from "react-icons/fi";
import TaskAssignment from "../../pages/Tasks/Admin/TaskAssignment";
import TaskList from "../../pages/Tasks/Admin/TaskList";
import { PageHeader, SectionCard, TabBar } from "../ui";

const ManagerTasks = () => {
  const [view, setView] = useState("assign");
  return (
    <div className="ui-page">
      <PageHeader
        title="Tasks"
        subtitle="Assign work to your direct reports and track their progress."
        actions={
          <TabBar
            active={view}
            onChange={setView}
            tabs={[
              { id: "assign", label: "Assign task", icon: <FiUserPlus /> },
              { id: "list", label: "Task list", icon: <FiCheckSquare /> },
            ]}
          />
        }
      />
      <SectionCard title={view === "assign" ? "Assign a task" : "Team tasks"}>
        {view === "assign" ? <TaskAssignment /> : <TaskList endpoint="/tasks/manager/list" />}
      </SectionCard>
    </div>
  );
};

export default ManagerTasks;
