"use client";
import { flushReading } from "@/lib/metrics/client";

import { measurable, setVerified } from "@/lib/session-measurement";
import * as React from "react";
import type { LoginInput, RegisterInput } from "@/interfaces/AuthRepository";
import type { User } from "@/interfaces/types";
import { getAuthService } from "@/services/container";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  authDialogOpen: boolean;
  setAuthDialogOpen: (v: boolean) => void;
  requireAuth: () => boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = React.createContext<AuthContextValue>({
  user: null,
  loading: true,
  isAuthenticated: false,
  authDialogOpen: false,
  setAuthDialogOpen: () => {},
  requireAuth: () => false,
  login: async () => {},
  register: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [authDialogOpen, setAuthDialogOpen] = React.useState(false);

  const generation = React.useRef(0);
  const changing = React.useRef(false);
  const refresh = React.useCallback(async () => {
    const current = ++generation.current;
    setVerified(false);
    if (changing.current || !navigator.onLine) {
      setLoading(false);
      return;
    }
    try {
      const account = await getAuthService().getCurrentUser();
      if (current !== generation.current) return;
      setUser(account ?? null);
      setVerified(measurable(account) && navigator.onLine);
    } catch {
      if (current === generation.current) setUser(null);
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const pause = () => {
      generation.current++;
      setVerified(false);
    };
    const storage = (event: StorageEvent) => {
      if (event.key !== "asl.auth.change") return;
      if (event.newValue?.startsWith("start")) pause();
      else void refresh();
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) void refresh();
    };
    const hide = () => { flushReading(); pause(); };
    const events = { online: refresh, offline: pause, focus: refresh, pagehide: hide };
    for (const [key, handler] of Object.entries(events)) window.addEventListener(key, handler);
    window.addEventListener("storage", storage);
    window.addEventListener("pageshow", restore);
    const initial = window.setTimeout(refresh, 0);
    return () => {
      pause();
      for (const [key, handler] of Object.entries(events)) window.removeEventListener(key, handler);
      window.removeEventListener("storage", storage);
      window.removeEventListener("pageshow", restore);
      window.clearTimeout(initial);
    };
  }, [refresh]);

  const change = React.useCallback(async (action: () => Promise<unknown>) => {
    if (changing.current) throw new Error("جار التحقق من الحساب");
    changing.current = true;
    generation.current++;
    setVerified(false);
    function notify(stage: string) {
      try { localStorage.setItem("asl.auth.change", stage + Date.now()); } catch {}
    }
    notify("start");
    try {
      await action();
    } finally {
      changing.current = false;
      notify("end");
      await refresh();
    }
  }, [refresh]);

  const login = React.useCallback((input: LoginInput) =>
    change(() => getAuthService().login(input)), [change]);
  const register = React.useCallback((input: RegisterInput) =>
    change(() => getAuthService().register(input)), [change]);
  const logout = React.useCallback(() =>
    change(() => getAuthService().logout()), [change]);

  const requireAuth = React.useCallback(() => {
    if (user) return true;
    setAuthDialogOpen(true);
    return false;
  }, [user]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAuthenticated: !!user,
      authDialogOpen,
      setAuthDialogOpen,
      requireAuth,
      login,
      register,
      logout,
    }),
    [user, loading, authDialogOpen, requireAuth, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
