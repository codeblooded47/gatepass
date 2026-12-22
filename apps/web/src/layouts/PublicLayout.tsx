import {
  ChevronDown,
  LayoutDashboard,
  LogIn,
  LogOut,
  ScanLine,
  ShieldCheck,
  Ticket,
  UserRound,
} from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { BrandMark } from '../components/Brand';
import { ThemeToggle } from '../components/ThemeToggle';
import { Button, cx } from '../components/ui';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';

function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'S'
  );
}

export function PublicLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const panelLink =
    user?.role === 'ADMIN'
      ? { to: '/admin/events', label: 'Admin console', icon: LayoutDashboard }
      : user?.role === 'STAFF'
        ? { to: '/staff', label: 'Scanner panel', icon: ScanLine }
        : null;

  const signOut = () => {
    // Full navigation clears all in-memory app state after the session ends.
    void logout().then(() => window.location.assign('/'));
  };

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink-900">
      <header className="sticky top-0 z-40 border-b border-ink-900/[0.06] bg-canvas/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:h-[72px]">
          <div className="flex min-w-0 items-center gap-7">
            <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="Spotlight home">
              <BrandMark className="size-10" />
              <span className="leading-tight">
                <span className="block text-[16px] font-extrabold tracking-tight text-ink-950">
                  Spotlight
                </span>
                <span className="hidden text-[9px] font-bold tracking-[0.2em] text-spot-600 uppercase min-[380px]:block">
                  Live Events
                </span>
              </span>
            </Link>

            <nav className="hidden items-center gap-1 sm:flex" aria-label="Main navigation">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  cx(
                    'rounded-lg px-3 py-2 text-sm font-semibold transition',
                    isActive
                      ? 'bg-spot-100/80 text-spot-700'
                      : 'text-ink-700 hover:bg-ink-900/[0.04] hover:text-ink-950',
                  )
                }
              >
                Events
              </NavLink>
              {panelLink && (
                <Link
                  to={panelLink.to}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-ink-700 transition hover:bg-ink-900/[0.04] hover:text-ink-950"
                >
                  <panelLink.icon className="size-4 text-spot-600" aria-hidden />
                  {panelLink.label}
                </Link>
              )}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-full border border-border bg-card py-1 pr-2 pl-1 text-sm font-semibold text-ink-900 shadow-xs transition hover:border-spot-300 hover:bg-spot-50 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
                    aria-label="Account menu"
                  >
                    <span className="grid size-7 place-items-center rounded-full bg-gradient-to-br from-spot-500 to-spot-700 text-[11px] font-bold text-white">
                      {initialsOf(user.name)}
                    </span>
                    <span className="hidden max-w-32 truncate lg:inline">
                      {user.name.split(/\s+/)[0]}
                    </span>
                    <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60 rounded-xl p-1.5">
                  <DropdownMenuLabel className="px-2 py-2">
                    <span className="block truncate text-sm font-semibold text-ink-900">
                      {user.name}
                    </span>
                    <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground">
                      {user.email}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      className="rounded-lg px-2 py-2"
                      onSelect={() => navigate('/account/bookings')}
                    >
                      <Ticket aria-hidden /> My bookings
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="rounded-lg px-2 py-2"
                      onSelect={() => navigate('/account')}
                    >
                      <UserRound aria-hidden /> My account
                    </DropdownMenuItem>
                    {panelLink && (
                      <DropdownMenuItem
                        className="rounded-lg px-2 py-2"
                        onSelect={() => navigate(panelLink.to)}
                      >
                        <panelLink.icon aria-hidden /> {panelLink.label}
                      </DropdownMenuItem>
                    )}
                    {user.role !== 'CUSTOMER' && (
                      <DropdownMenuItem
                        className="rounded-lg px-2 py-2"
                        onSelect={() => navigate('/account')}
                      >
                        <ShieldCheck aria-hidden /> Security settings
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    className="rounded-lg px-2 py-2"
                    onSelect={signOut}
                  >
                    <LogOut aria-hidden /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button asChild size="sm" className="h-9 rounded-full px-4">
                <Link to="/login">
                  <LogIn className="size-4" aria-hidden />
                  Sign in
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1">
        <Outlet />
      </div>

      <footer className="relative overflow-hidden bg-ink-950 text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 right-[-5%] size-80 rounded-full bg-spot-500/20 blur-3xl"
        />
        <div className="relative mx-auto grid w-full max-w-6xl gap-8 px-5 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr] md:py-14">
          <div>
            <Link to="/" className="flex w-fit items-center gap-2.5">
              <BrandMark className="size-10" />
              <span className="leading-tight">
                <span className="block text-base font-extrabold tracking-tight">Spotlight</span>
                <span className="block text-[9px] font-bold tracking-[0.2em] text-spot-300 uppercase">
                  Live Events
                </span>
              </span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/70">
              Individual QR passes for every guest, verified once at the gate.
            </p>
          </div>

          <div>
            <p className="text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
              Explore
            </p>
            <ul className="mt-3.5 space-y-2.5 text-sm text-white/75">
              <li>
                <Link to="/" className="transition hover:text-white">
                  Upcoming events
                </Link>
              </li>
              <li>
                <Link to="/account/bookings" className="transition hover:text-white">
                  My bookings
                </Link>
              </li>
              <li>
                <Link to="/account" className="transition hover:text-white">
                  My account
                </Link>
              </li>
              <li>
                <Link to="/login" className="transition hover:text-white">
                  Sign in
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="transition hover:text-white">
                  Privacy Policy
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
              Pass types
            </p>
            <ul className="mt-3.5 space-y-2.5 text-sm text-white/75">
              {['Solo pass', 'Couple pass', 'Group pass', 'VIP pass'].map((label) => (
                <li key={label} className="flex items-center gap-2">
                  <Ticket className="size-3.5 text-spot-300" aria-hidden />
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="relative border-t border-white/[0.08]">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-center px-6 py-5 text-xs text-white/60 sm:justify-between">
            <span>© {new Date().getFullYear()} Spotlight Production. All rights reserved.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
