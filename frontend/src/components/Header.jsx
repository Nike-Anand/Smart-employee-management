import React, { useState, useEffect } from "react";
import { apiCall } from "../api";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { FiGrid, FiLogOut } from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import DefaultAvatar from "../components/Employee/DefaultAvatar";

const DASHBOARD_HOME = {
  admin: "/admin/dashboard",
  hr: "/hr/dashboard",
  manager: "/manager/dashboard",
  employee: "/employee/dashboard",
};

const Header = () => {
  const { user, logout, loading } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    if (user?.role === "employee") {
      apiCall("GET", "/profile/profile.php")
        .then(({ data }) => {
          if (data.success) {
            setProfile(data.profile);
          }
        })
        .catch(() => {
          // ignore profile fetch errors in header
        });
    }
  }, [user]);

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  if (loading) return null;

  const role = String(user?.role || "").toLowerCase();
  const dashboardPath = DASHBOARD_HOME[role] || "/dashboard";

  return (
    <header className="header">
      <nav className="nav">
        <Link to="/" className="brand">
          <span className="brand-mark">D</span>
          <span className="brand-name">Desk.in</span>
        </Link>

        <input type="checkbox" id="menu-toggle" className="menu-toggle" />
        <label htmlFor="menu-toggle" className="hamburger" aria-label="Toggle menu">
          <span></span>
          <span></span>
          <span></span>
        </label>

        <ul className="nav-links">
          {!user && (
            <>
              <li>
                <NavLink to="/" end className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>Home</NavLink>
              </li>
              <li>
                <NavLink to="/about" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>About</NavLink>
              </li>
              <li>
                <NavLink to="/contact" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>Contact</NavLink>
              </li>
              <li>
                <NavLink to="/login" className={({ isActive }) => (isActive ? "nav-link nav-cta active" : "nav-link nav-cta")}>
                  Sign in
                </NavLink>
              </li>
            </>
          )}

          {user && (
            <>
              <li>
                <NavLink to={dashboardPath} className="nav-link nav-cta">
                  <FiGrid />
                  Dashboard
                </NavLink>
              </li>
              <li>
                <button type="button" className="nav-link nav-logout" onClick={handleLogout}>
                  <FiLogOut />
                  Logout
                </button>
              </li>
            </>
          )}
        </ul>

        {user?.role === "employee" && profile && (
          <div className="profile-section">
            <DefaultAvatar name={profile.full_name} gender={profile.gender} status={profile.status} size={40} />
            <span className="profile-name">{profile.full_name}</span>
          </div>
        )}
      </nav>
    </header>
  );
};

export default Header;
