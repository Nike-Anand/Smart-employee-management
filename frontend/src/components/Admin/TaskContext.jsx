import React, { useState } from "react";
import { FiCheckSquare, FiUserPlus } from "react-icons/fi";
import TaskAssignment from "../../pages/Tasks/Admin/TaskAssignment";
import TaskList from "../../pages/Tasks/Admin/TaskList";
import { PageHeader, TabBar } from "../ui";

const TaskContext = () => {
  const [view, setView] = useState("assign");

  return (
    <div className="ui-page">
      <PageHeader
        title="Tasks"
        subtitle="Assign work to employees and track progress."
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
      {view === "assign" ? <TaskAssignment /> : <TaskList />}
    </div>
  );
};

export default TaskContext;
