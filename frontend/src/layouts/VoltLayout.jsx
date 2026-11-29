import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { FiBell, FiLogOut } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { api, API_BASE_URL } from '../api';
import './volt.css';

/**
 * VoltLayout — Volt React-style collapsible sidebar layout.
 * Props:
 *   navItems: [{ path, label, icon, end? }]
 *   brandName: string   e.g. "Admin Panel"
 *   brandInitials: string  e.g. "AP"
 *   children: page content
 */
const VoltLayout = ({ navItems = [], brandName = 'Panel', brandInitials = 'P', children }) => {
  const [collapsed, setCollapsed] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const loadNotifications = async () => {
      const { data } = await api.getNotifications();
      if (active && data) {
        setNotifications(data.notifications);
        setUnread(data.unread);
      }
    };
    loadNotifications();
    const source = new EventSource(`${API_BASE_URL}/backend/api/notifications/stream`, { withCredentials: true });
    const onNotification = (event) => {
      const item = JSON.parse(event.data);
      setNotifications((current) => [item, ...current].slice(0, 30));
      setUnread((count) => count + 1);
    };
    source.addEventListener('notification', onNotification);
    const fallback = setInterval(loadNotifications, 300000);
    return () => {
      active = false;
      source.removeEventListener('notification', onNotification);
      source.close();
      clearInterval(fallback);
    };
  }, []);

  const handleMarkAllRead = async () => {
    const { success } = await api.markNotificationsRead();
    if (success) {
      const now = new Date().toISOString();
      setNotifications((items) => items.map((item) => ({ ...item, read_at: item.read_at || now })));
      setUnread(0);
    }
  };

  const profilePath = `/${String(user?.role || 'employee').toLowerCase()}/profile`;

  // Navigation is generated from the canonical permission matrix served by the API.
  const [allowedModules, setAllowedModules] = useState(null);
  useEffect(() => {
    let active = true;
    api.getPermissions().then(({ data }) => {
      if (active && data && Array.isArray(data.modules)) setAllowedModules(data.modules);
    });
    return () => { active = false; };
  }, []);
  const visibleNav = allowedModules ? navItems.filter((item) => !item.module || allowedModules.includes(item.module)) : navItems;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarWidth = collapsed ? '64px' : '240px';

  return (
    <div className="volt-wrapper" style={{ minHeight: '100vh' }}>
      {/* ── Sidebar ── */}
      <nav
        className="volt-sidebar d-flex flex-column"
        style={{
          width: sidebarWidth,
          height: '100vh',
          transition: 'width 0.25s ease',
          position: 'fixed',
          top: 0,
          left: 0,
          zIndex: 1000,
          overflow: 'hidden',
        }}
      >
        {/* Brand */}
        <div className="volt-brand">
          <span className="volt-brand-mark">{collapsed ? brandInitials : 'D'}</span>
          {!collapsed && <span className="volt-brand-name">{brandName}</span>}
          <button
            type="button"
            className="volt-collapse-btn"
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? '›' : '‹'}
          </button>
        </div>

        {/* User info */}
        {!collapsed && user && (
          <div className="volt-user-card">
            <small className="volt-user-label">Signed in as</small>
            <div className="d-flex align-items-center justify-content-between gap-2">
              <span className="volt-user-name text-truncate">
                {user.name || user.employee_id || user.email || 'User'}
              </span>
              {user.role && (
                <span className="volt-role-badge text-uppercase">{user.role}</span>
              )}
            </div>
          </div>
        )}

        {/* Nav links */}
        <ul
          className="nav flex-column mt-2 flex-grow-1 volt-nav-list"
          style={{ overflowY: 'auto', overflowX: 'hidden', flex: '1 1 auto', minHeight: 0, flexWrap: 'nowrap', paddingBottom: '0.5rem' }}
        >
          {visibleNav.map((item) => (
            <li className="nav-item" key={item.path}>
              <NavLink
                to={item.path}
                end={item.end}
                title={collapsed ? item.label : ''}
                className={({ isActive }) =>
                  `nav-link d-flex align-items-center gap-2 ${isActive ? 'active' : ''}`
                }
              >
                <span className="volt-nav-icon">
                  {typeof item.icon === 'string' ? item.icon : <item.icon size={17} />}
                </span>
                {!collapsed && <span className="volt-nav-label">{item.label}</span>}
              </NavLink>
            </li>
          ))}
        </ul>

        {/* Logout */}
        <div className="p-3 volt-sidebar-footer">
          <button
            className="btn btn-outline-danger w-100 d-flex align-items-center justify-content-center gap-2"
            onClick={handleLogout}
            style={{ fontSize: '0.85rem' }}
          >
            <FiLogOut />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </nav>

      {/* ── Main content ── */}
      <main
        className="volt-main flex-grow-1"
        style={{
          marginLeft: sidebarWidth,
          transition: 'margin-left 0.25s ease',
          minHeight: '100vh',
        }}
      >
        {/* Top bar */}
        <div className="volt-topbar d-flex align-items-center px-4 bg-white border-bottom shadow-sm">
          <span className="text-muted" style={{ fontSize: '0.85rem' }}>{brandName}</span>

          <div className="position-relative ms-auto me-3">
            <button
              type="button"
              className="btn btn-sm btn-light position-relative"
              onClick={() => setShowNotifications((value) => !value)}
              aria-label="Notifications"
            >
              <FiBell />
              {unread > 0 && (
                <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </button>
            {showNotifications && (
              <div
                className="position-absolute end-0 mt-2 bg-white border rounded shadow"
                style={{ width: 340, maxHeight: 380, overflowY: 'auto', zIndex: 1100 }}
              >
                <div className="d-flex justify-content-between align-items-center px-3 py-2 border-bottom">
                  <strong className="small">Notifications</strong>
                  <button type="button" className="btn btn-link btn-sm p-0" onClick={handleMarkAllRead}>
                    Mark all read
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <div className="p-3 text-muted small">No notifications yet.</div>
                ) : (
                  notifications.map((item) => (
                    <div
                      key={item.id}
                      className={`px-3 py-2 border-bottom ${item.read_at ? '' : 'bg-light'}`}
                    >
                      <div className="small fw-semibold">{item.title}</div>
                      <div className="text-muted" style={{ fontSize: '0.78rem' }}>{item.message}</div>
                      <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                        {new Date(item.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <span className="text-muted d-none d-md-inline" style={{ fontSize: '0.82rem' }}>
            {new Date().toLocaleDateString('en-US', {
              weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
            })}
          </span>

          <div className="d-flex align-items-center gap-2 ms-3 ps-3 border-start volt-topbar-user">
            <span className="d-none d-lg-inline text-truncate" style={{ fontSize: '0.82rem', maxWidth: 150 }}>
              {user?.name || user?.employee_id || user?.email || 'User'}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-light text-danger d-inline-flex align-items-center gap-1"
              onClick={handleLogout}
              title="Logout"
            >
              <FiLogOut size={15} />
              <span className="d-none d-sm-inline">Logout</span>
            </button>
          </div>
        </div>

        {user?.must_change_password ? (
          <div className="px-4 py-2 bg-warning-subtle border-bottom d-flex flex-wrap align-items-center gap-2">
            <strong className="small">You are using a temporary password.</strong>
            <NavLink to={profilePath} className="small">
              Change it now
            </NavLink>
          </div>
        ) : null}

        {/* Page content */}
        <div className="p-4">
          {children}
        </div>
      </main>
    </div>
  );
};

export default VoltLayout;

