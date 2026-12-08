import React, { lazy, Suspense } from "react";
import {
  BrowserRouter, Routes, Route, Navigate, useLocation,
} from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ActivityProvider } from "./context/ActivityContext";
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap/dist/js/bootstrap.bundle.min.js";
import "./index.css";
import "./components/ui/ui.css";
import "./assets/css/header.css";
import "./assets/css/footer.css";

// ── Public ──────────────────────────────────────────────────────────────────
import Header    from "./components/Header";
import Footer    from "./components/Footer";
const Home = lazy(() => import("./components/Home"));
const About = lazy(() => import("./components/About"));
const Contact = lazy(() => import("./components/Contact"));
const LoginFetch = lazy(() => import("./pages/LoginFetch"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const ForcePasswordChange = lazy(() => import("./components/auth/ForcePasswordChange"));

// ── Layouts ─────────────────────────────────────────────────────────────────
const AdminLayout = lazy(() => import("./layouts/AdminLayout"));
const HrLayout = lazy(() => import("./layouts/HrLayout"));
const ManagerLayout = lazy(() => import("./layouts/ManagerLayout"));
const EmployeeLayout = lazy(() => import("./layouts/EmployeeLayout"));

// ── Admin pages ──────────────────────────────────────────────────────────────
const AdminDashboardPage = lazy(() => import("./pages/Admin/AdminDashboardPage"));
const LeaveAdminPage = lazy(() => import("./components/admin/LeaveAdminPage"));
const ManagerTasks = lazy(() => import("./components/HR/ManagerTasks"));
const PermissionsPage = lazy(() => import("./components/admin/PermissionsPage"));
const AdminEmployeesPage = lazy(() => import("./pages/Admin/AdminEmployeesPage"));
const AdminGroupsPage = lazy(() => import("./pages/Admin/AdminGroupsPage"));
const AdminDepartmentsPage = lazy(() => import("./pages/Admin/AdminDepartmentsPage"));
const AdminAttendancePage = lazy(() => import("./pages/Admin/AdminAttendancePage"));
const AdminLeavePage = lazy(() => import("./pages/Admin/AdminLeavePage"));
const AdminPayrollPage = lazy(() => import("./pages/Admin/AdminPayrollPage"));
const AdminTasksPage = lazy(() => import("./pages/Admin/AdminTasksPage"));
const AdminHolidaysPage = lazy(() => import("./pages/Admin/AdminHolidaysPage"));
const AdminSettingsPage = lazy(() => import("./pages/Admin/AdminSettingsPage"));
const ProjectsContent = lazy(() => import("./components/Admin/ProjectsContent"));
const AdminProfile = lazy(() => import("./components/Admin/AdminProfile"));

// ── HR pages ─────────────────────────────────────────────────────────────────
const HrDashboard = lazy(() => import("./components/HR/HrDashboard"));
const HrAttendance = lazy(() => import("./components/HR/HrAttendance"));
const HrPayroll = lazy(() => import("./components/HR/HrPayroll"));
const HrEmployees = lazy(() => import("./components/HR/HrEmployees"));
const HrDepartments = lazy(() => import("./components/HR/HrDepartments"));
const HrHolidays = lazy(() => import("./components/HR/HrHolidays"));
const HrAnnouncements = lazy(() => import("./components/HR/HrAnnouncements"));
const RecruitmentPage = lazy(() => import("./components/recruitment/RecruitmentPage"));
const ReportsPage = lazy(() => import("./components/reports/ReportsPage"));
const AuditLogPage = lazy(() => import("./components/reports/AuditLogPage"));
const ChatPage = lazy(() => import("./components/chat/ChatPage"));
const HrTasks = lazy(() => import("./components/HR/HrTasks"));
const HrTimeTracking = lazy(() => import("./components/HR/HrTimeTracking"));
const HrSettings = lazy(() => import("./components/HR/HrSettings"));
const HrProfile = lazy(() => import("./components/HR/HrProfile"));
const HrLeaveRequests = lazy(() => import("./components/HR/HrLeaveRequests"));

// ── Manager pages ─────────────────────────────────────────────────────────────
const ManagerDashboard = lazy(() => import("./components/HR/ManagerDashboard"));
const ManagerAttendance = lazy(() => import("./components/HR/ManagerAttendance"));
const ManagerEmployees = lazy(() => import("./components/HR/ManagerEmployees"));
const ManagerLeaveRequests = lazy(() => import("./components/HR/ManagerLeaveRequests"));
const ManagerProfile = lazy(() => import("./components/HR/ManagerProfile"));

// ── Employee pages ────────────────────────────────────────────────────────────
const EmployeeDashboard = lazy(() => import("./components/Employee/EmployeeDashboard"));
const EmployeeProfile = lazy(() => import("./pages/EmployeeProfile"));
const SalarySlip = lazy(() => import("./pages/Payroll/SalarySlip"));
const EmployeeTasks = lazy(() => import("./pages/Tasks/Employee/EmployeeTasks"));
const MyLeave = lazy(() => import("./pages/Employee/MyLeave"));
const MyAttendance = lazy(() => import("./pages/Employee/MyAttendance"));
const MyHolidays = lazy(() => import("./pages/Employee/MyHolidays"));
const MyAnnouncements = lazy(() => import("./pages/Employee/MyAnnouncements"));

// ── Guards ────────────────────────────────────────────────────────────────────
/**
 * ProtectedRoute — requires an authenticated user and enforces the role that
 * owns the current path prefix (/admin, /hr, /manager, /employee).
 */
const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Checking session…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (user.must_change_password) {
    return <ForcePasswordChange />;
  }

  const role = String(user.role || "").toLowerCase();
  const path = location.pathname;
  const required = path.startsWith("/admin")
    ? "admin"
    : path.startsWith("/hr")
      ? "hr"
      : path.startsWith("/manager")
        ? "manager"
        : path.startsWith("/employee")
          ? "employee"
          : null;

  if (required && role !== required) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

/** After login, redirect to the right dashboard based on role */
const RoleDashboard = () => {
  const { user } = useAuth();
  switch (String(user?.role || "").toLowerCase()) {
    case "admin":    return <Navigate to="/admin/dashboard"    replace />;
    case "hr":       return <Navigate to="/hr/dashboard"       replace />;
    case "manager":  return <Navigate to="/manager/dashboard"  replace />;
    case "employee": return <Navigate to="/employee/dashboard" replace />;
    default:         return <Navigate to="/"                   replace />;
  }
};

// ── App root ──────────────────────────────────────────────────────────────────
function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <ActivityProvider>
          <AnimatedRoutes />
        </ActivityProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

// ── Animated route shell ──────────────────────────────────────────────────────
const DASHBOARD_PREFIXES = ["/admin", "/hr", "/manager", "/employee"];
const AUTH_PATHS = ["/login", "/LoginFetch", "/forgot-password", "/reset-password"];

const AnimatedRoutes = () => {
  const location = useLocation();
  const isDashboard = DASHBOARD_PREFIXES.some(p => location.pathname.startsWith(p));
  const isAuth = AUTH_PATHS.includes(location.pathname);
  const showChrome = !isDashboard && !isAuth;

  return (
    <div className="route-shell">
      <div key={location.pathname}>
        {/* Public header only on marketing pages, not dashboards or auth screens */}
        {showChrome && <Header />}

        <Suspense fallback={<div className="text-center py-5"><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading</span></div></div>}>
          <Routes location={location}>
            {/* ── Public ── */}
            <Route path="/"           element={<Home />} />
            <Route path="/About"      element={<About />} />
            <Route path="/Contact"    element={<Contact />} />
            <Route path="/LoginFetch" element={<LoginFetch />} />
            <Route path="/login"      element={<LoginFetch />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password"  element={<ResetPassword />} />
            <Route path="/dashboard"  element={<ProtectedRoute><RoleDashboard /></ProtectedRoute>} />
            {/* ── Legacy redirects (old URL → new URL) ── */}
            <Route path="/AdminDashboard"  element={<Navigate to="/admin/dashboard"    replace />} />
            <Route path="/HrDashboard"     element={<Navigate to="/hr/dashboard"       replace />} />
            <Route path="/EmployeeDashboard" element={<Navigate to="/employee/dashboard" replace />} />
            <Route path="/profile"         element={<Navigate to="/employee/profile"   replace />} />
            <Route path="/salary-slip"     element={<Navigate to="/employee/salary-slip" replace />} />
            <Route path="/GeneratePayroll" element={<Navigate to="/admin/payroll"      replace />} />
            {/* ── Admin (/admin/*) ── */}
            <Route path="/admin" element={<ProtectedRoute><AdminLayout><AdminDashboardPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/dashboard"   element={<ProtectedRoute><AdminLayout><AdminDashboardPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/employees"   element={<ProtectedRoute><AdminLayout><AdminEmployeesPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/groups"      element={<ProtectedRoute><AdminLayout><AdminGroupsPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/departments" element={<ProtectedRoute><AdminLayout><AdminDepartmentsPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/attendance"  element={<ProtectedRoute><AdminLayout><AdminAttendancePage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/leave"       element={<ProtectedRoute><AdminLayout><AdminLeavePage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/payroll"     element={<ProtectedRoute><AdminLayout><AdminPayrollPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/tasks"       element={<ProtectedRoute><AdminLayout><AdminTasksPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/holidays"    element={<ProtectedRoute><AdminLayout><AdminHolidaysPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/leave-admin" element={<ProtectedRoute><AdminLayout><LeaveAdminPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/permissions" element={<ProtectedRoute><AdminLayout><PermissionsPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/settings"    element={<ProtectedRoute><AdminLayout><AdminSettingsPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/profile"     element={<ProtectedRoute><AdminLayout><AdminProfile /></AdminLayout></ProtectedRoute>} />
            {/* ── HR (/hr/*) ── */}
            <Route path="/hr/dashboard"      element={<ProtectedRoute><HrLayout><HrDashboard /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/employees"      element={<ProtectedRoute><HrLayout><HrEmployees /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/attendance"     element={<ProtectedRoute><HrLayout><HrAttendance /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/leave-requests" element={<ProtectedRoute><HrLayout><HrLeaveRequests /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/payroll"        element={<ProtectedRoute><HrLayout><HrPayroll /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/departments"    element={<ProtectedRoute><HrLayout><HrDepartments /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/holidays"       element={<ProtectedRoute><HrLayout><HrHolidays /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/announcements"  element={<ProtectedRoute><HrLayout><HrAnnouncements /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/recruitment"    element={<ProtectedRoute><HrLayout><RecruitmentPage /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/chat"           element={<ProtectedRoute><HrLayout><ChatPage /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/reports"        element={<ProtectedRoute><HrLayout><ReportsPage /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/projects"       element={<ProtectedRoute><HrLayout><ProjectsContent /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/tasks"          element={<ProtectedRoute><HrLayout><HrTasks /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/time-tracking"  element={<ProtectedRoute><HrLayout><HrTimeTracking /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/settings"       element={<ProtectedRoute><HrLayout><HrSettings /></HrLayout></ProtectedRoute>} />
            <Route path="/hr/profile"        element={<ProtectedRoute><HrLayout><HrProfile /></HrLayout></ProtectedRoute>} />
            {/* ── Manager (/manager/*) ── */}
            <Route path="/manager/dashboard"  element={<ProtectedRoute><ManagerLayout><ManagerDashboard /></ManagerLayout></ProtectedRoute>} />
            <Route path="/manager/leaves"     element={<ProtectedRoute><ManagerLayout><ManagerLeaveRequests /></ManagerLayout></ProtectedRoute>} />
            <Route path="/manager/leave"      element={<ProtectedRoute><ManagerLayout><MyLeave /></ManagerLayout></ProtectedRoute>} />
            <Route path="/manager/attendance" element={<ProtectedRoute><ManagerLayout><ManagerAttendance /></ManagerLayout></ProtectedRoute>} />
            <Route path="/manager/employees"  element={<ProtectedRoute><ManagerLayout><ManagerEmployees /></ManagerLayout></ProtectedRoute>} />
            <Route path="/manager/chat"       element={<ProtectedRoute><ManagerLayout><ChatPage /></ManagerLayout></ProtectedRoute>} />
          <Route path="/manager/tasks"      element={<ProtectedRoute><ManagerLayout><ManagerTasks /></ManagerLayout></ProtectedRoute>} />
            <Route path="/employee/chat"       element={<ProtectedRoute><EmployeeLayout><ChatPage /></EmployeeLayout></ProtectedRoute>} />
            <Route path="/admin/chat"          element={<ProtectedRoute><AdminLayout><ChatPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/recruitment"   element={<ProtectedRoute><AdminLayout><RecruitmentPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/reports"       element={<ProtectedRoute><AdminLayout><ReportsPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/projects"      element={<ProtectedRoute><AdminLayout><ProjectsContent /></AdminLayout></ProtectedRoute>} />
            <Route path="/admin/audit"         element={<ProtectedRoute><AdminLayout><AuditLogPage /></AdminLayout></ProtectedRoute>} />
            <Route path="/manager/profile"    element={<ProtectedRoute><ManagerLayout><ManagerProfile /></ManagerLayout></ProtectedRoute>} />
            {/* ── Employee (/employee/*) ── */}
            <Route path="/employee/dashboard"   element={<ProtectedRoute><EmployeeLayout><EmployeeDashboard /></EmployeeLayout></ProtectedRoute>} />
            <Route path="/employee/profile"     element={<ProtectedRoute><EmployeeLayout><EmployeeProfile /></EmployeeLayout></ProtectedRoute>} />
            <Route path="/employee/leave"       element={<ProtectedRoute><EmployeeLayout><MyLeave /></EmployeeLayout></ProtectedRoute>} />
            <Route path="/employee/salary-slip" element={<ProtectedRoute><EmployeeLayout><SalarySlip /></EmployeeLayout></ProtectedRoute>} />
            <Route path="/employee/tasks"       element={<ProtectedRoute><EmployeeLayout><EmployeeTasks /></EmployeeLayout></ProtectedRoute>} />
            <Route path="/employee/attendance"  element={<ProtectedRoute><EmployeeLayout><MyAttendance /></EmployeeLayout></ProtectedRoute>} />
            <Route path="/employee/holidays"      element={<ProtectedRoute><EmployeeLayout><MyHolidays /></EmployeeLayout></ProtectedRoute>} />
            <Route path="/employee/announcements" element={<ProtectedRoute><EmployeeLayout><MyAnnouncements /></EmployeeLayout></ProtectedRoute>} />
            {/* ── 404 fallback ── */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        {showChrome && <Footer />}
      </div>
    </div>
  );
};

export default App;
