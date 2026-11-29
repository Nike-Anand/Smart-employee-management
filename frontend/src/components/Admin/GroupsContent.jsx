import React, { useMemo, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiDownload, FiEdit2, FiEye, FiEyeOff, FiPlus, FiTrash2 } from "react-icons/fi";
import * as XLSX from "xlsx";
import { Badge, DataTable, PageHeader, SectionCard } from "../ui";

const memberName = (member) =>
  `${member.first_name || ""} ${member.last_name || ""}`.trim() || member.name || "—";

const GroupsContent = ({
  groups,
  loadingGroups,
  setShowGroupModal,
  setSelectedGroup,
  setEditModalShow,
  handleDeleteGroup,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedGroupId, setExpandedGroupId] = useState(null);

  const filteredGroups = useMemo(
    () =>
      (groups || []).filter((group) =>
        String(group.group_name || group.name || "")
          .toLowerCase()
          .includes(searchTerm.toLowerCase())
      ),
    [groups, searchTerm]
  );

  const handleDownloadExcel = (group) => {
    const rows = [
      ["Employee list"],
      [`Group: ${group.group_name || group.name || ""}`],
      [],
      ["ID", "Name", "Email"],
      ...(group.members || []).map((member) => [member.id, memberName(member), member.email || ""]),
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Members");
    XLSX.writeFile(workbook, `Employee_List_${group.group_name || group.name || "group"}.xlsx`);
  };

  const memberColumns = [
    { key: "index", header: "#", render: (_row, index) => index + 1 },
    { key: "name", header: "Name", render: (member) => memberName(member) },
    { key: "email", header: "Email", render: (member) => member.email || "—" },
  ];

  return (
    <div className="ui-page">
      <PageHeader
        title="Groups"
        subtitle="Groups connect employees and are reused for chat channels, tasks and announcements."
        actions={
          <div className="d-flex flex-wrap gap-2">
            <Form.Control
              size="sm"
              type="search"
              placeholder="Search groups…"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              style={{ minWidth: 200 }}
            />
            <Button size="sm" onClick={() => setShowGroupModal(true)}>
              <FiPlus className="me-1" />
              Create group
            </Button>
          </div>
        }
      />

      {loadingGroups ? (
        <SectionCard>
          <p className="ui-value ui-value-muted mb-0">Loading groups…</p>
        </SectionCard>
      ) : filteredGroups.length === 0 ? (
        <SectionCard>
          <div className="ui-empty">
            <p className="ui-empty-title">{searchTerm ? "No matching groups" : "No groups yet"}</p>
            <p className="mb-0">
              {searchTerm
                ? "Try a different search term."
                : "Create a group to organise employees across departments."}
            </p>
          </div>
        </SectionCard>
      ) : (
        <div className="row g-3">
          {filteredGroups.map((group, index) => {
            const groupKey = group.group_id || group.id || index;
            const isExpanded = expandedGroupId === groupKey;
            const members = group.members || [];
            const department =
              members.length > 0
                ? members[0].department_name || members[0].department || "General"
                : "General";

            return (
              <div className="col-12 col-xl-6" key={groupKey}>
                <SectionCard
                  title={group.group_name || group.name || "Group"}
                  description={group.description || "No description provided."}
                  actions={
                    <div className="d-flex gap-1">
                      <Button
                        size="sm"
                        variant="outline-secondary"
                        onClick={() => setExpandedGroupId(isExpanded ? null : groupKey)}
                        aria-label={isExpanded ? "Hide members" : "Show members"}
                      >
                        {isExpanded ? <FiEyeOff /> : <FiEye />}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline-secondary"
                        onClick={() => {
                          setSelectedGroup(group);
                          setEditModalShow(true);
                        }}
                        aria-label="Edit group"
                      >
                        <FiEdit2 />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline-danger"
                        onClick={() => handleDeleteGroup(group)}
                        aria-label="Delete group"
                      >
                        <FiTrash2 />
                      </Button>
                    </div>
                  }
                >
                  <div className="ui-profile-badges mb-3">
                    <Badge tone="neutral">{department}</Badge>
                    <Badge tone="info">{members.length} member{members.length === 1 ? "" : "s"}</Badge>
                    <Badge tone="neutral">
                      {group.created_by || "Admin"} · {group.created_role || "admin"}
                    </Badge>
                    {group.lead_name && <Badge tone="info">Lead: {group.lead_name}</Badge>}
                  </div>

                  {isExpanded ? (
                    <>
                      <DataTable
                        columns={memberColumns}
                        rows={members}
                        rowKey={(member) => member.id}
                        emptyTitle="No members in this group"
                        emptyMessage="Add members when editing the group."
                      />
                      <div className="ui-actions mt-3">
                        <Button
                          size="sm"
                          variant="outline-primary"
                          onClick={() => handleDownloadExcel(group)}
                          disabled={members.length === 0}
                        >
                          <FiDownload className="me-1" />
                          Download XLSX
                        </Button>
                      </div>
                    </>
                  ) : (
                    <p className="ui-value ui-value-muted mb-0">
                      {group.created_at
                        ? `Created ${new Date(group.created_at).toLocaleDateString("en-GB")}`
                        : "No creation date recorded"}
                    </p>
                  )}
                </SectionCard>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default GroupsContent;
