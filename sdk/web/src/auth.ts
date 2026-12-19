import * as React from "react";
import { createGraphQLClient, getCSRFCookie } from "./graphql";

const SESSION_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const SESSION_FOCUS_THROTTLE_MS = 30 * 1000;

interface AuthSessionPayload {
  authenticated: boolean;
  mfaRequired?: boolean;
  factors?: string[];
  csrfToken?: string | null;
  user?: AuthUser | null;
}

const ME_QUERY = /* GraphQL */ `
  query AuthMe {
    me {
      authenticated
      csrfToken
      user {
        id
        tenantId
        email
        displayName
        avatarUrl
        presenceStatus
        totpEnabled
        requireMfa
        userType
        permissions
      }
    }
  }
`;

const LOGIN_MUTATION = /* GraphQL */ `
  mutation AuthLogin($input: LoginInput!) {
    login(input: $input) {
      authenticated
      mfaRequired
      factors
      csrfToken
      user {
        id
        tenantId
        email
        displayName
        avatarUrl
        presenceStatus
        totpEnabled
        requireMfa
        userType
        permissions
      }
    }
  }
`;

const REFRESH_SESSION_MUTATION = /* GraphQL */ `
  mutation AuthRefreshSession {
    refreshSession {
      authenticated
      csrfToken
      user {
        id
        tenantId
        email
        displayName
        avatarUrl
        presenceStatus
        totpEnabled
        requireMfa
        userType
        permissions
      }
    }
  }
`;

const LOGOUT_MUTATION = /* GraphQL */ `
  mutation AuthLogout {
    logout {
      ok
    }
  }
`;

const VERIFY_MFA_MUTATION = /* GraphQL */ `
  mutation AuthVerifyMfa($input: VerifyMfaInput!) {
    verifyMfa(input: $input) {
      authenticated
      mfaRequired
      factors
      csrfToken
      user {
        id
        tenantId
        email
        displayName
        avatarUrl
        presenceStatus
        totpEnabled
        requireMfa
        userType
        permissions
      }
    }
  }
`;

const unauthorizedListeners = new Set<() => void>();

/**
 * Notifies AuthProvider that an API request returned 401 Unauthorized,
 * clearing the active user so protected layouts redirect to /login.
 */
export function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export type UserPresenceStatus =
  | "online"
  | "busy"
  | "away"
  | "offline"
  | "dnd";

export interface AuthUser {
  id: string;
  tenantId: string;
  email: string;
  displayName?: string;
  avatarUrl?: string;
  presenceStatus?: UserPresenceStatus;
  totpEnabled?: boolean;
  requireMfa?: boolean;
  userType: string;
  permissions: string[];
}

interface AuthContextValue {
  loading: boolean;
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<{ mfaRequired?: boolean }>;
  verifyMfa: (code: string, factor?: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue>({
  loading: true,
  user: null,
  login: async () => ({}),
  verifyMfa: async () => {},
  logout: async () => {},
  refresh: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = React.useState(true);
  const [user, setUser] = React.useState<AuthUser | null>(null);
  const lastRefreshAtRef = React.useRef<number>(0);

  const authClient = React.useMemo(() => createGraphQLClient("auth"), []);

  const refresh = React.useCallback(async () => {
    try {
      const data = await authClient.request<{ me: AuthSessionPayload }>(
        ME_QUERY,
      );
      lastRefreshAtRef.current = Date.now();
      setUser(data.me?.authenticated && data.me.user ? data.me.user : null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [authClient]);

  const refreshSession = React.useCallback(async () => {
    const csrf = getCSRFCookie();
    if (!csrf) {
      await refresh();
      return;
    }
    try {
      const data = await authClient.request<{
        refreshSession: AuthSessionPayload;
      }>(REFRESH_SESSION_MUTATION);
      lastRefreshAtRef.current = Date.now();
      const payload = data.refreshSession;
      setUser(payload?.authenticated && payload.user ? payload.user : null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("CSRF")) {
        await refresh();
        return;
      }
      // On UNAUTHENTICATED / 401, createGraphQLClient or explicit check clears user.
      const resp = (
        err as {
          response?: {
            status?: number;
            errors?: Array<{ extensions?: { code?: string } }>;
          };
        }
      )?.response;
      const unauth =
        resp?.status === 401 ||
        resp?.errors?.some((e) => e.extensions?.code === "UNAUTHENTICATED");
      if (unauth) {
        setUser(null);
      }
    }
  }, [authClient, refresh]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  React.useEffect(() => {
    return onUnauthorized(() => {
      setUser(null);
      setLoading(false);
    });
  }, []);

  React.useEffect(() => {
    if (!user || typeof window === "undefined") return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshSession();
      }
    }, SESSION_REFRESH_INTERVAL_MS);

    const handleResume = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRefreshAtRef.current < SESSION_FOCUS_THROTTLE_MS) {
        return;
      }
      void refreshSession();
    };

    window.addEventListener("focus", handleResume);
    document.addEventListener("visibilitychange", handleResume);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", handleResume);
      document.removeEventListener("visibilitychange", handleResume);
    };
  }, [user, refreshSession]);

  const login = React.useCallback(
    async (email: string, password: string) => {
      try {
        const data = await authClient.request<{ login: AuthSessionPayload }>(
          LOGIN_MUTATION,
          { input: { email, password } },
        );
        const payload = data.login;
        if (payload?.authenticated && payload.user) {
          lastRefreshAtRef.current = Date.now();
          setUser(payload.user);
        }
        return { mfaRequired: payload?.mfaRequired };
      } catch {
        throw new Error("Invalid email or password");
      }
    },
    [authClient],
  );

  const verifyMfa = React.useCallback(
    async (code: string, factor = "totp") => {
      try {
        const data = await authClient.request<{
          verifyMfa: AuthSessionPayload;
        }>(VERIFY_MFA_MUTATION, { input: { factor, code } });
        const payload = data.verifyMfa;
        if (!payload?.authenticated || !payload.user) {
          throw new Error("Invalid verification code");
        }
        lastRefreshAtRef.current = Date.now();
        setUser(payload.user);
      } catch {
        throw new Error("Invalid verification code");
      }
    },
    [authClient],
  );

  const logout = React.useCallback(async () => {
    try {
      await authClient.request(LOGOUT_MUTATION);
    } finally {
      setUser(null);
    }
  }, [authClient]);

  return React.createElement(
    AuthContext.Provider,
    { value: { loading, user, login, verifyMfa, logout, refresh } },
    children,
  );
}

export function useAuth() {
  return React.useContext(AuthContext);
}

export function useCan(permission?: string): boolean {
  const { user } = useAuth();
  if (!permission) return true;
  if (!user) return false;
  return (
    user.permissions.includes("*") || user.permissions.includes(permission)
  );
}
