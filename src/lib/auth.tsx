import { createAuthClient } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export const authClient = createAuthClient(__NEON_AUTH_URL__, {
  adapter: BetterAuthReactAdapter(),
});

export type AuthUser = {
  id: string;
  email?: string;
  name?: string;
  image?: string | null;
};

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  getToken: () => Promise<string | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const { data } = await authClient.getSession();
      setUser((data?.user as AuthUser | undefined) ?? null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signOut = useCallback(async () => {
    try {
      await authClient.signOut();
    } finally {
      setUser(null);
    }
  }, []);

  const getToken = useCallback(async () => {
    try {
      // Il plugin JWT di Better Auth espone `token()` a runtime; i tipi del
      // wrapper React non lo dichiarano ancora. La risposta ha forma
      // `{ data: { session: { token }, user } }`.
      const client = authClient as unknown as {
        token: () => Promise<{
          data?: { token?: string; session?: { token?: string } } | null;
          error?: unknown;
        }>;
      };
      // Verifichiamo la sessione prima di chiedere il JWT: per i visitatori
      // anonimi evitiamo una chiamata che risponderebbe 401.
      const session = await authClient.getSession();
      if (!session.data?.user) return null;
      const { data, error } = await client.token();
      if (error) return null;
      return data?.session?.token ?? data?.token ?? null;
    } catch {
      return null;
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, refresh, signOut, getToken }),
    [user, loading, refresh, signOut, getToken],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth deve essere usato dentro AuthProvider");
  return value;
}
