import React, { useCallback, useEffect, useState } from "react";
import DepartmentsContent from "../../components/Admin/DepartmentsContent";
import DepartmentCreateModal from "../Departments/DepartmentCreateModal";
import DepartmentEditModal from "../Departments/DepartmentEditModal";
import { ConfirmDialog } from "../../components/ui";
import { api } from "../../api";

const AdminDepartmentsPage = () => {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [selected, setSelected] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchDepartments = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await api.getDepartments();
    setDepartments(data);
    setError(err);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setActionError("");
    const { success, error: err } = await api.deleteDepartment(pendingDelete.id);
    setDeleting(false);
    if (!success) {
      setActionError(err || "Department could not be deleted");
      return;
    }
    setDepartments((current) => current.filter((item) => item.id !== pendingDelete.id));
    setPendingDelete(null);
  };

  return (
    <>
      {actionError && (
        <div className="ui-banner ui-banner-danger mb-3">
          {actionError}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setActionError("")}>
            Dismiss
          </button>
        </div>
      )}
      <DepartmentsContent
        departments={departments}
        loading={loading}
        error={error}
        onRetry={fetchDepartments}
        setShowCreateModal={setShowCreate}
        setEditModalShow={setShowEdit}
        setSelectedDept={setSelected}
        handleDelete={(department) => {
          setActionError("");
          setPendingDelete(department);
        }}
      />

      <DepartmentCreateModal
        show={showCreate}
        handleClose={() => setShowCreate(false)}
        refreshDepartments={fetchDepartments}
      />
      {selected && (
        <DepartmentEditModal
          show={showEdit}
          handleClose={() => setShowEdit(false)}
          departmentData={selected}
          refreshDepartments={fetchDepartments}
        />
      )}
      <ConfirmDialog
        show={Boolean(pendingDelete)}
        title="Delete department"
        message={`Delete "${pendingDelete?.name}"? Employees assigned to it must be moved first.`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
};

export default AdminDepartmentsPage;
