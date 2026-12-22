import { ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { BrandMark } from '../components/Brand';
import { Button } from '../components/ui';
import type { Role } from '../lib/types';
import { roleHome, useAuth } from './AuthContext';

function FullPageLoader() {
  return (
    <div className="grid min-h-dvh place-items-center bg-ink-950 px-6 text-white">
      <div className="flex flex-col items-center gap-4">
        <BrandMark className="size-12" />
        <div className="flex items-center gap-2.5 text-sm text-white/55">
          <span className="size-4 animate-spin rounded-full border-2 border-white/20 border-t-spot-400" />
          Checking your session…
        </div>
      </div>
    </div>
  );
}

/**
 * Route guard: requires an authenticated user whose role is in `allow`.
 * Unauthenticated visitors are sent to /login with a return path.
 */
export function RequireRole({
  allow,
  children,
}: {
  allow: Role[];
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageLoader />;
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }
  if (!allow.includes(user.role)) {
    return (
      <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-ink-950 px-5 py-12 text-center text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 left-1/2 size-[28rem] -translate-x-1/2 rounded-full bg-spot-500/25 blur-[100px]"
        />
        <div aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-40" />
        <div className="relative max-w-sm">
          <BrandMark className="mx-auto size-12" />
          <span className="mx-auto mt-7 grid size-13 place-items-center rounded-2xl border border-rose-400/20 bg-rose-500/15 text-rose-300">
            <ShieldAlert className="size-6" aria-hidden />
          </span>
          <p className="mt-4 text-[11px] font-bold tracking-[0.2em] text-spot-300 uppercase">
            403 · Forbidden
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-balance">
            This area is restricted
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-white/55">
            Your account ({user.role.toLowerCase()}) doesn’t have access to this
            panel. If you believe this is a mistake, contact an administrator.
          </p>
          <div className="mt-7 flex flex-col justify-center gap-2.5 min-[380px]:flex-row">
            <Button asChild size="lg">
              <Link to={roleHome(user.role)}>Go to my panel</Link>
            </Button>
            <Button
              asChild
              variant="ghost"
              size="lg"
              className="border border-white/15 text-white hover:bg-white/10 hover:text-white"
            >
              <Link to="/">Browse events</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
