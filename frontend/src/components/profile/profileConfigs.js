/* Per-role profile configuration. The layout, fields and behaviour are shared through ProfilePage. */
import { api, apiCall } from "../../api";

const changeOwnPassword = async ({ currentPassword, newPassword }) => {
  const { success, message, error } = await api.changePassword({ currentPassword, newPassword });
  if (!success) throw new Error(error || "Password change failed");
  return message || "Password changed successfully";
};

export const ROLE_LABELS = {
  admin: "Admin",
  hr: "HR",
  manager: "Manager",
  employee: "Employee",
};

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const roleLabel = (value) => ROLE_LABELS[String(value || "").toLowerCase()] || value || "";

const identitySection = () => ({
  id: "identity",
  title: "Identity & contact",
  description: "Your account and job details. Employee ID, department, designation and role are managed by HR.",
  fields: [
    { key: "employeeId", label: "Employee ID" },
    { key: "name", label: "Full name", editable: true },
    { key: "email", label: "Email", editable: true, type: "email" },
    { key: "phone", label: "Phone", editable: true, type: "tel" },
    { key: "designation", label: "Designation" },
    { key: "department", label: "Department" },
    { key: "role", label: "Role", format: roleLabel },
    { key: "status", label: "Status", badge: true },
    { key: "joinDate", label: "Joining date", format: formatDate },
    { key: "assigned_manager_poc", label: "Reporting to" },
    { key: "work_location", label: "Work location", editable: true },
  ],
});

const personalSection = () => ({
  id: "personal",
  title: "Personal details",
  description: "Contact and background information used by HR for records and emergencies.",
  fields: [
    { key: "dob", label: "Date of birth", editable: true, type: "date" },
    {
      key: "gender",
      label: "Gender",
      editable: true,
      type: "select",
      options: ["", "Male", "Female", "Other"],
    },
    { key: "blood_group", label: "Blood group" },
    { key: "address", label: "Current address", editable: true, wide: true },
    { key: "permanent_address", label: "Permanent address", editable: true, wide: true },
    { key: "emergency_contact", label: "Emergency contact", editable: true },
    { key: "qualifications", label: "Qualifications", editable: true },
    { key: "skills", label: "Skills", editable: true, wide: true },
  ],
});

const employmentSection = (extraFields = []) => ({
  id: "employment",
  title: "Employment",
  description: "Read-only employment and payroll information.",
  fields: [
    { key: "employment_type", label: "Employment type" },
    { key: "leave_balance", label: "Leave balance" },
    { key: "branch", label: "Branch" },
    { key: "batch", label: "Batch" },
    ...extraFields,
  ],
});

const payrollFields = [
  { key: "bank_account_details", label: "Bank account" },
  { key: "pan_number", label: "PAN number" },
  { key: "pf_uan_number", label: "PF / UAN number" },
];

const EDITABLE_FIELDS = new Set([
  "name",
  "email",
  "phone",
  "dob",
  "gender",
  "address",
  "permanent_address",
  "emergency_contact",
  "work_location",
  "qualifications",
  "skills",
]);

const buildManagerPayload = (draft) => {
  const payload = {};
  EDITABLE_FIELDS.forEach((key) => {
    payload[key] = draft[key] ?? "";
  });
  payload.photo_url = draft.photo || "";
  return payload;
};

export const managerProfileConfig = {
  title: "My Profile",
  subtitle: "Manager panel",
  editableFields: EDITABLE_FIELDS,
  sections: [identitySection(), personalSection(), employmentSection()],
  save: async (draft) => {
    const { ok, data } = await apiCall("PUT", "/manager/profile", { body: buildManagerPayload(draft) });
    if (!ok || !data.success) {
      throw new Error(data.message || "Failed to save profile");
    }
    return data.user || data.data || null;
  },
  changePassword: changeOwnPassword,
};

const readOnlyConfig = (title, extraEmployment = []) => ({
  title,
  subtitle: "Profile",
  editableFields: new Set(),
  sections: [identitySection(), personalSection(), employmentSection(extraEmployment)],
  save: null,
  changePassword: changeOwnPassword,
});

export const adminProfileConfig = readOnlyConfig("My Profile");
export const hrProfileConfig = readOnlyConfig("HR Profile");
export const employeeProfileConfig = readOnlyConfig("My Profile", payrollFields);
