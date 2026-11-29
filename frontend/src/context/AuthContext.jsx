import React, { createContext, useContext, useEffect, useState } from "react";
import { apiCall } from "../api";

const AuthContext = createContext();
const BASE_URL = import.meta.env.VITE_API_URL || "";
const USER_KEY = "user";

const readStoredUser = () => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(readStoredUser);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const syncSession = async () => {
      try {
        const { status, ok, data } = await apiCall("GET", "/auth/check_session.php");
        if (status === 401) {
          if (!cancelled) {
            setUser(null);
            localStorage.removeItem(USER_KEY);
          }
          return;
        }
        if (!ok) return;
        if (data.success && data.user) {
          if (!cancelled) {
            setUser(data.user);
            localStorage.setItem(USER_KEY, JSON.stringify(data.user));
          }
        }
      } catch {
        // Backend unreachable: keep the stored session so the UI stays usable.
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    syncSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = (userData) => {
    if (!userData) return;
    setUser(userData);
    localStorage.setItem(USER_KEY, JSON.stringify(userData));
  };

  const updateUser = (patch) => {
    if (!patch) return;
    setUser((current) => {
      const next = { ...(current || {}), ...patch };
      localStorage.setItem(USER_KEY, JSON.stringify(next));
      return next;
    });
  };

  const logout = async () => {
    try {
      await apiCall("POST", "/auth/logout.php", { body: {} });
    } catch {
      // Clear locally even if the server cannot be reached.
    }
    setUser(null);
    localStorage.removeItem(USER_KEY);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
