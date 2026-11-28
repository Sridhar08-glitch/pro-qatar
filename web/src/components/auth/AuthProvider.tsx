"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { authApi } from "@/lib/api";
import type { AuthUser } from "@/lib/api/types";
import { setActingCompany } from "@/lib/api/client";
import { tokenStore } from "@/lib/auth/token-store";
import { hasAnyRole, workspacesOf, type Role, type Workspace } from "@/config/roles";

type Status = "loading" | "authenticated" | "anonymous";
interface AuthApi {
  status: Status;
  user: AuthUser | null;
  roles: Role[];
  workspaces: Workspace[];
  setUser: (u: AuthUser) => void;
  signOut: (everywhere?: boolean) => Promise<void>;
  hasRole: (allowed?: readonly Role[]) => boolean;
}
const Ctx = createContext<AuthApi | null>(null);
const BROADCAST = "pq-auth";

export function AuthProvider({ children, initialUser = null }: { children: ReactNode; initialUser?: AuthUser | null }) {
  const [user, setUserState] = useState<AuthUser | null>(initialUser);
  const [status, setStatus] = useState<Status>(initialUser ? "authenticated" : "loading");
  const qc = useQueryClient();

  useEffect(() => {
    if (initialUser) return;
    let alive = true;
    authApi
      .restoreSession()
      .then((u) => {
        if (!alive) return;
        setUserState(u);
        setStatus(u ? "authenticated" : "anonymous");
      })
      .catch(() => alive && setStatus("anonymous"));
    return () => {
      alive = false;
    };
  }, [initialUser]);

  // "Logout everywhere" and plain logout propagate to other tabs.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(BROADCAST);
    ch.onmessage = (e: MessageEvent<string>) => {
      if (e.data === "logout") {
        tokenStore.clear();
        qc.clear();
        setUserState(null);
        setStatus("anonymous");
      }
    };
    return () => ch.close();
  }, [qc]);

  const setUser = useCallback((u: AuthUser) => {
    setUserState(u);
    setStatus("authenticated");
  }, []);

  const signOut = useCallback(
    async (everywhere = false) => {
      try {
        await authApi.logout(everywhere);
      } finally {
        qc.clear();
        setUserState(null);
        setStatus("anonymous");
        if (typeof BroadcastChannel !== "undefined") {
          const ch = new BroadcastChannel(BROADCAST);
          ch.postMessage("logout");
          ch.close();
        }
      }
    },
    [qc],
  );

  useEffect(() => {
    setActingCompany(user?.memberships?.[0]?.company_id ?? null);
  }, [user]);

  const value = useMemo<AuthApi>(() => {
    const roles = user?.roles ?? [];
    return { status, user, roles, workspaces: workspacesOf(roles), setUser, signOut, hasRole: (allowed) => hasAnyRole(roles, allowed) };
  }, [status, user, setUser, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}
