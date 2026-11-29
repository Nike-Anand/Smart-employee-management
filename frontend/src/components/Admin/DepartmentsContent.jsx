import React from "react";
import { Button } from "react-bootstrap";
import { FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";
import { DataTable, PageHeader, SectionCard } from "../ui";

const DepartmentsContent = ({
  departments,
  loading,
  error,
  onRetry,
  setShowCreateModal,
  setEditModalShow,
  setSelectedDept,
  handleDelete,
}) => {
  const handleEditClick = (department) => {
    setSelectedDept(department);
    setEditModalShow(true);
  };

  const columns = [
    { key: "id", header: "ID" },
    { key: "name", header: "Department" },
    {
      key: "actions",
      header: "Actions",
      align: "end",
      render: (department) => (
        <div className="d-flex justify-content-end gap-2">
          <Button size="sm" variant="outline-secondary" onClick={() => handleEditClick(department)}>
            <FiEdit2 className="me-1" />
            Edit
          </Button>
          <Button size="sm" variant="outline-danger" onClick={() => handleDelete(department)}>
            <FiTrash2 className="me-1" />
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Departments"
        subtitle="Organise employees into departments. Departments with members cannot be removed."
        actions={
          <Button size="sm" onClick={() => setShowCreateModal(true)}>
            <FiPlus className="me-1" />
            Add department
          </Button>
        }
      />
      <SectionCard title="All departments" description="Every department in the organisation.">
        <DataTable
          columns={columns}
          rows={departments}
          loading={loading}
          error={error}
          onRetry={onRetry}
          emptyTitle="No departments yet"
          emptyMessage="Create the first department to start grouping employees."
        />
      </SectionCard>
    </div>
  );
};

export default DepartmentsContent;
