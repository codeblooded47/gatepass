import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Radio,
  ScrollText,
  Share2,
  ShieldCheck,
  Ticket,
  TicketPercent,
  UserRound,
  Wallet,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { BrandMark } from '../components/Brand';
import { ThemeToggle } from '../components/ThemeToggle';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '../components/ui/sheet';
import { cn } from '@/lib/utils';

const NAV: Array<{ to: string; label: string; icon: LucideIcon; end?: boolean }> = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/events', label: 'Events', icon: CalendarDays },
  { to: '/admin/bookings', label: 'Bookings', icon: Ticket },
  { to: '/admin/qr-generator', label: 'QR generator', icon: QrCode },
  { to: '/admin/live', label: 'Live check-in', icon: Radio },
  { to: '/admin/finance', label: 'Finance', icon: Wallet },
  { to: '/admin/staff', label: 'Staff', icon: Users },
  { to: '/admin/promo-codes', label: 'Promo codes', icon: TicketPercent },
  { to: '/admin/referrals', label: 'Referrals', icon: Share2 },
  { to: '/admin/users', label: 'Users & roles', icon: ShieldCheck },
  { to: '/admin/activity', label: 'Activity logs', icon: ScrollText },
];

function sectionLabel(pathname: string): string {
  if (pathname === '/admin' || pathname === '/admin/') return 'Overview';
  if (pathname.startsWith('/admin/events')) return 'Events';
  if (pathname.startsWith('/admin/bookings')) return 'Bookings';
  if (pathname.startsWith('/admin/qr-generator')) return 'QR generator';
  if (pathname.startsWith('/admin/live')) return 'Live check-in';
  if (pathname.startsWith('/admin/finance')) return 'Finance';
  if (pathname.startsWith('/admin/staff')) return 'Staff';
  if (pathname.startsWith('/admin/promo-codes')) return 'Promo codes';
  if (pathname.startsWith('/admin/referrals')) return 'Referrals';
  if (pathname.startsWith('/admin/users')) return 'Users & roles';
  if (pathname.startsWith('/admin/activity')) return 'Activity logs';
  return 'Console';
}

function initialsOf(name: string | undefined): string {
  if (!name) return 'A';
  return (
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'A'
  );
}

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return cn(
    'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[12.5px] transition-colors',
    isActive
      ? 'bg-muted font-semibold text-foreground'
      : 'font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground',
  );
}

function NavIcon({ icon: Icon, isActive }: { icon: LucideIcon; isActive: boolean }) {
  return (
    <Icon
      className={cn(
        'size-4 shrink-0 transition-colors',
        isActive ? 'text-spot-600' : 'text-muted-foreground',
      )}
      aria-hidden
    />
  );
}

function UserChip({ name, email }: { name?: string; email?: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-tile px-2.5 py-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/15 text-[11px] font-bold text-spot-700">
        {initialsOf(name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs leading-tight font-bold text-foreground">{name}</p>
        <p className="mt-0.5 truncate text-[10px] leading-tight text-muted-foreground">{email}</p>
      </div>
    </div>
  );
}

export function AdminLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [navOpen, setNavOpen] = useState(false);

  const signOut = () => {
    // Full navigation clears all in-memory app state after the session ends.
    void logout().then(() => window.location.assign('/login'));
  };

  return (
    <div className="admin-shell min-h-dvh text-foreground lg:flex lg:gap-3 lg:p-3">
      {/* Desktop sidebar — floating, borderless card */}
      <aside className="sticky top-3 hidden h-[calc(100dvh-1.5rem)] w-[240px] shrink-0 flex-col overflow-hidden rounded-3xl bg-card shadow-hairline lg:flex">
        <Link to="/admin/events" className="flex h-16 shrink-0 items-center gap-3 px-4">
          <BrandMark className="size-9 shrink-0" />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-semibold tracking-tight text-foreground">
              Spotlight
            </span>
            <span className="mt-0.5 block text-[10px] leading-none font-semibold tracking-widest text-muted-foreground uppercase">
              Admin console
            </span>
          </span>
        </Link>

        <nav className="flex-1 overflow-y-auto px-2.5 py-1" aria-label="Admin navigation">
          <p className="px-2.5 pt-2 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground/70 uppercase">
            Manage
          </p>
          <div className="space-y-0.5">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navLinkClass}>
                {({ isActive }) => (
                  <>
                    <NavIcon icon={item.icon} isActive={isActive} />
                    {item.label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="shrink-0 p-3">
          <UserChip name={user?.name} email={user?.email} />
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <Link
              to="/"
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-tile text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowUpRight className="size-3.5" aria-hidden /> View site
            </Link>
            <button
              type="button"
              onClick={signOut}
              className="flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-tile text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-rose-500/10 hover:text-rose-600"
            >
              <LogOut className="size-3.5" aria-hidden /> Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        {/* Floating top bar */}
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 bg-card px-4 shadow-hairline sm:px-5 lg:top-3 lg:rounded-2xl">
          <div className="flex min-w-0 items-center gap-1.5">
            <Sheet open={navOpen} onOpenChange={setNavOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  className="-ml-2 grid size-9 cursor-pointer place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
                  aria-label="Open admin navigation"
                >
                  <Menu className="size-5" aria-hidden />
                </button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-[260px] gap-0 border-0 bg-card p-0 text-foreground sm:max-w-[260px]"
              >
                <SheetHeader className="h-16 shrink-0 flex-row items-center gap-3 space-y-0 px-4 pr-12 text-left">
                  <BrandMark className="size-9 shrink-0" />
                  <SheetTitle className="min-w-0 leading-tight">
                    <span className="block truncate text-sm font-semibold tracking-tight text-foreground">
                      Spotlight
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-none font-semibold tracking-widest text-muted-foreground uppercase">
                      Admin console
                    </span>
                  </SheetTitle>
                  <SheetDescription className="sr-only">
                    Navigate the Spotlight admin console
                  </SheetDescription>
                </SheetHeader>

                <nav className="flex-1 overflow-y-auto px-2.5 py-1" aria-label="Admin navigation">
                  <p className="px-2.5 pt-2 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground/70 uppercase">
                    Manage
                  </p>
                  <div className="space-y-0.5">
                    {NAV.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        onClick={() => setNavOpen(false)}
                        className={navLinkClass}
                      >
                        {({ isActive }) => (
                          <>
                            <NavIcon icon={item.icon} isActive={isActive} />
                            {item.label}
                          </>
                        )}
                      </NavLink>
                    ))}
                  </div>
                </nav>

                <div className="shrink-0 p-3">
                  <UserChip name={user?.name} email={user?.email} />
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    <Link
                      to="/"
                      onClick={() => setNavOpen(false)}
                      className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-tile text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <ArrowUpRight className="size-3.5" aria-hidden /> View site
                    </Link>
                    <button
                      type="button"
                      onClick={signOut}
                      className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-tile text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-rose-500/10 hover:text-rose-600"
                    >
                      <LogOut className="size-3.5" aria-hidden /> Sign out
                    </button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>

            {/* Mobile brand */}
            <Link to="/admin/events" className="flex min-w-0 items-center gap-2 lg:hidden">
              <BrandMark className="size-7 shrink-0" />
              <span className="truncate text-sm font-semibold tracking-tight">
                Spotlight <span className="font-normal text-muted-foreground">Admin</span>
              </span>
            </Link>

            {/* Desktop breadcrumb */}
            <div className="hidden min-w-0 items-center gap-2 lg:flex">
              <span className="text-xs font-semibold text-foreground">Spotlight</span>
              <span className="text-muted-foreground/40" aria-hidden>
                /
              </span>
              <span className="truncate text-xs font-medium text-muted-foreground">
                {sectionLabel(location.pathname)}
              </span>
              <span className="ml-1 rounded-full bg-primary/10 px-2 py-0.5 text-[9px] font-bold tracking-wider text-spot-700 uppercase">
                Admin
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <ThemeToggle className="size-8 rounded-lg border-0 bg-tile" />
            <Link
              to="/"
              className="hidden h-8 items-center gap-1.5 rounded-lg bg-tile px-2.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex"
            >
              <ArrowUpRight className="size-3.5" aria-hidden /> View site
            </Link>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg pr-2 pl-1 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
                  aria-label="Admin account menu"
                >
                  <span className="grid size-6 place-items-center rounded-full bg-primary/15 text-[10px] font-bold text-spot-700">
                    {initialsOf(user?.name)}
                  </span>
                  <span className="hidden max-w-32 truncate md:inline">
                    {user?.name ?? 'Admin'}
                  </span>
                  <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 rounded-xl p-1.5">
                <DropdownMenuLabel className="px-2 py-2">
                  <span className="block truncate text-xs font-semibold text-foreground">
                    {user?.name}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] font-normal text-muted-foreground">
                    {user?.email}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    className="rounded-lg px-2 py-2 text-xs"
                    onSelect={() => navigate('/account')}
                  >
                    <UserRound aria-hidden /> Account &amp; security
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="rounded-lg px-2 py-2 text-xs"
                    onSelect={() => navigate('/')}
                  >
                    <ShieldCheck aria-hidden /> View public site
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  className="rounded-lg px-2 py-2 text-xs"
                  onSelect={signOut}
                >
                  <LogOut aria-hidden /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 px-4 pt-4 pb-8 sm:px-5 lg:px-1 lg:pt-4 lg:pb-2">
          <div className="mx-auto w-full max-w-[1400px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  badges,
  description,
  actions,
  backTo,
}: {
  eyebrow?: string;
  title: string;
  badges?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  backTo?: { to: string; label: string };
}) {
  return (
    <div className="mb-5">
      {backTo && (
        <Link
          to={backTo.to}
          className="mb-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden /> {backTo.label}
        </Link>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && (
            <p className="text-[10px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
              {eyebrow}
            </p>
          )}
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="text-xl leading-tight font-bold tracking-tight break-words text-foreground sm:text-[22px]">
              {title}
            </h1>
            {badges}
          </div>
          {description && (
            <div className="mt-1 max-w-2xl text-xs leading-relaxed break-words text-muted-foreground sm:text-[13px]">
              {description}
            </div>
          )}
        </div>
        {actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
    </div>
  );
}
