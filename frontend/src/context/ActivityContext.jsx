import React, { createContext, useContext, useCallback, useEffect } from "react";
import { apiCall } from "../api";

/* eslint-disable react-refresh/only-export-components */
const ActivityContext = createContext();

const BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

// ActivityContext is a thin compatibility layer kept for legacy pages.
// Clock in/out now lives in the server-backed time_logs API (see api.clockIn/clockOut).
export const ActivityProvider = ({ children }) => {
  const checkStatus = useCallback(async () => {
    try {
      const { ok, data } = await apiCall("GET", "/time/status");
      if (!ok) return null;
      return data && data.success ? data : null;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  return (
    <ActivityContext.Provider value={{ checkStatus }}>
      {children}
    </ActivityContext.Provider>
  );
};

export const useActivity = () => useContext(ActivityContext);
