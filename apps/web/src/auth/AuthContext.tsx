import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  parseApiError,
  postAuth,
  refreshSession,
  setAccessToken,
} from '../lib/api';
import type { Session, User } from '../lib/types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  verifyOtpLogin: (input: {
    email: string;
    code: string;
    challenge: string;
  }) => Promise<User>;
  register: (input: {
    name: string;
    email: string;
    phone?: string;
    password: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
  clearSession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Restore session from the HttpOnly refresh cookie on first load.
  useEffect(() => {
    let cancelled = false;
    refreshSession()
      .then((session) => {
        if (!cancelled) setUser(session?.user ?? null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await postAuth('/auth/login', { email, password });
    if (!res.ok) throw await parseApiError(res);
    const session = (await res.json()) as Session;
    setAccessToken(session.accessToken);
    setUser(session.user);
    return session.user;
  }, []);

  const verifyOtpLogin = useCallback(
    async (input: { email: string; code: string; challenge: string }) => {
      const res = await postAuth('/auth/otp/verify', input);
      if (!res.ok) throw await parseApiError(res);
      const session = (await res.json()) as Session;
      setAccessToken(session.accessToken);
      setUser(session.user);
      return session.user;
    },
    [],
  );

  const register = useCallback(
    async (input: {
      name: string;
      email: string;
      phone?: string;
      password: string;
    }) => {
      const res = await postAuth('/auth/register', input);
      if (!res.ok) throw await parseApiError(res);
      const session = (await res.json()) as Session;
      setAccessToken(session.accessToken);
      setUser(session.user);
      return session.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await postAuth('/auth/logout');
    } catch {
      // Clear local session even if the network call fails.
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, verifyOtpLogin, register, logout, clearSession }),
    [user, loading, login, verifyOtpLogin, register, logout, clearSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function roleHome(role: User['role']): string {
  if (role === 'ADMIN') return '/admin';
  if (role === 'STAFF') return '/staff';
  return '/';
}

export function safeNextPath(from: unknown, role: User['role']): string {
  // Only allow same-site absolute paths (never protocol-relative or external URLs).
  if (
    typeof from === 'string' &&
    from.startsWith('/') &&
    !from.startsWith('//') &&
    !from.startsWith('/\\')
  ) {
    return from;
  }
  return roleHome(role);
}
