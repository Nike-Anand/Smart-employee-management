export const leaveStatusLabel = (request) => {
  if (!request) return "";
  if (request.status === "pending") {
    return request.managerApprovedAt || request.manager_approved_at ? "Awaiting HR" : "Pending manager";
  }
  return request.status;
};
