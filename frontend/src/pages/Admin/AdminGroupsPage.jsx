import React, { useCallback, useEffect, useState } from "react";
import GroupsContent from "../../components/Admin/GroupsContent";
import GroupCreateModal from "../groups/GroupCreateModal";
import GroupEditModal from "../groups/GroupEditModal";
import { ConfirmDialog } from "../../components/ui";
import { api } from "../../api";

const AdminGroupsPage = () => {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editModal, setEditModal] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await api.getGroups();
    setGroups(data);
    setError(err);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setActionError("");
    const { success, error: err } = await api.deleteGroup(pendingDelete.group_id || pendingDelete.id);
    setDeleting(false);
    setPendingDelete(null);
    if (!success) {
      setActionError(err || "Group could not be deleted");
      return;
    }
    fetchGroups();
  };

  return (
    <>
      {error && (
        <div className="ui-banner ui-banner-warning mb-3">
          Groups could not be loaded ({error}).
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={fetchGroups}>
            Retry
          </button>
        </div>
      )}
      {actionError && (
        <div className="ui-banner ui-banner-danger mb-3">
          {actionError}
          <button type="button" className="btn btn-sm btn-outline-secondary ms-3" onClick={() => setActionError("")}>
            Dismiss
          </button>
        </div>
      )}

      <GroupsContent
        groups={groups}
        loadingGroups={loading}
        error={error}
        onRetry={fetchGroups}
        setShowGroupModal={setShowModal}
        setSelectedGroup={setSelectedGroup}
        setEditModalShow={setEditModal}
        handleDeleteGroup={setPendingDelete}
      />

      <GroupCreateModal show={showModal} handleClose={() => setShowModal(false)} />
      {selectedGroup && (
        <GroupEditModal
          show={editModal}
          handleClose={() => setEditModal(false)}
          groupData={selectedGroup}
          refreshGroups={fetchGroups}
        />
      )}

      <ConfirmDialog
        show={Boolean(pendingDelete)}
        title="Delete group"
        message={`Delete "${pendingDelete?.group_name || pendingDelete?.name || ""}"? Members stay in their departments.`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
};

export default AdminGroupsPage;
