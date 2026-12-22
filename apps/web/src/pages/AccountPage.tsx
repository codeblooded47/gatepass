import {
  ArrowUpRight,
  CalendarDays,
  KeyRound,
  LogOut,
  Mail,
  MonitorSmartphone,
  Phone,
  ShieldCheck,
  Ticket,
  UserRound,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { roleHome, useAuth } from '../auth/AuthContext';
import { ConfirmDialog } from '../components/Modal';
import {
  Badge,
  Button,
  ErrorBanner,
  Field,
  Input,
  SuccessBanner,
} from '../components/ui';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../components/ui/card';
import { Separator } from '../components/ui/separator';
import { ApiError, api } from '../lib/api';
import { formatDateTime } from '../lib/format';

const STRONG_PASSWORD =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,72}$/;

export function AccountPage() {
  const { user, logout, clearSession } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [signOutAllOpen, setSignOutAllOpen] = useState(false);
  const [signOutAllBusy, setSignOutAllBusy] = useState(false);
  const [signOutAllError, setSignOutAllError] = useState<string | null>(null);

  if (!user) return null;

  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const onChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    if (!STRONG_PASSWORD.test(newPassword)) {
      setError(
        'New password must be 10–72 characters with uppercase, lowercase, a number and a symbol.',
      );
      return;
    }
    if (newPassword === currentPassword) {
      setError('New password must be different from your current password.');
      return;
    }
    setBusy(true);
    try {
      await api<{ success: boolean; message: string }>('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      // Every session (including this one) was revoked by the server.
      // Hard navigation avoids the route guard racing this redirect and
      // resets all in-memory app state.
      clearSession();
      window.location.replace('/login?notice=password-changed');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change password.');
    } finally {
      setBusy(false);
    }
  };

  const onSignOutAll = async () => {
    setSignOutAllBusy(true);
    setSignOutAllError(null);
    try {
      await api<{ success: boolean }>('/auth/logout-all', { method: 'POST' });
      clearSession();
      window.location.replace('/login?notice=signed-out');
    } catch (err) {
      setSignOutAllError(err instanceof ApiError ? err.message : 'Could not sign out.');
      setSignOutAllBusy(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-[0.18em] text-spot-600 uppercase">
            My account
          </p>
          <h1 className="mt-1.5 text-[1.7rem] leading-tight font-extrabold tracking-tight text-ink-950 sm:text-3xl">
            Account &amp; security
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Manage your profile, password and active sessions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="secondary" className="w-fit">
            <Link to="/account/bookings">
              <Ticket className="size-4" aria-hidden /> My bookings
            </Link>
          </Button>
          {user.role !== 'CUSTOMER' ? (
            <Button asChild variant="ink" className="w-fit">
              <Link to={roleHome(user.role)}>
                <ShieldCheck className="size-4" aria-hidden />
                {user.role === 'ADMIN' ? 'Admin console' : 'Staff scanner'}
                <ArrowUpRight className="size-3.5 opacity-60" aria-hidden />
              </Link>
            </Button>
          ) : (
            <Button asChild variant="secondary" className="w-fit">
              <Link to="/">
                Browse events <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            </Button>
          )}
        </div>
      </div>

      <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start sm:mt-8 sm:gap-6">
        {/* Profile */}
        <Card className="gap-0 overflow-hidden rounded-2xl border-border p-0 shadow-sm">
          <div className="relative h-24 overflow-hidden bg-ink-950">
            <div
              aria-hidden
              className="absolute -top-16 -right-10 size-52 rounded-full bg-spot-500/40 blur-3xl"
            />
            <div aria-hidden className="dot-grid absolute inset-0 opacity-60" />
          </div>
          <CardContent className="px-5 pb-5 sm:px-6 sm:pb-6">
            <div className="relative z-10 -mt-9 flex items-end justify-between gap-3">
              <span className="grid size-18 shrink-0 place-items-center rounded-2xl border-4 border-card bg-gradient-to-br from-spot-500 to-spot-700 text-xl font-extrabold text-white shadow-md">
                {initials || <UserRound className="size-7" aria-hidden />}
              </span>
              <Badge
                tone={
                  user.role === 'ADMIN' ? 'violet' : user.role === 'STAFF' ? 'info' : 'spot'
                }
                className="mb-1 px-2.5 py-0.5 text-[11px] tracking-wide"
              >
                {user.role}
              </Badge>
            </div>

            <div className="mt-4 min-w-0">
              <h2 className="truncate text-lg font-extrabold tracking-tight text-ink-950">
                {user.name}
              </h2>
              <p className="truncate text-sm text-muted-foreground">{user.email}</p>
            </div>

            <Separator className="my-5" />

            <dl className="space-y-3.5 text-sm">
              <Row icon={<Mail className="size-3.5" aria-hidden />} label="Email">
                <span className="truncate">{user.email}</span>
              </Row>
              <Row icon={<Phone className="size-3.5" aria-hidden />} label="Phone">
                <span>{user.phone ?? 'Not added'}</span>
              </Row>
              <Row icon={<CalendarDays className="size-3.5" aria-hidden />} label="Last sign-in">
                <span>{formatDateTime(user.lastLoginAt)}</span>
              </Row>
              <Row icon={<UserRound className="size-3.5" aria-hidden />} label="Member since">
                <span>{formatDateTime(user.createdAt)}</span>
              </Row>
            </dl>
          </CardContent>
          <CardFooter className="border-t border-border bg-muted/30 px-5 py-4 sm:px-6">
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => {
                void logout().then(() => window.location.assign('/'));
              }}
            >
              <LogOut className="size-4" aria-hidden /> Sign out
            </Button>
          </CardFooter>
        </Card>

        {/* Security */}
        <div className="min-w-0 space-y-5 sm:space-y-6">
          <Card className="gap-0 rounded-2xl border-border shadow-sm">
            <CardHeader className="gap-1.5 px-5 pt-5 sm:px-6 sm:pt-6">
              <CardTitle className="flex items-center gap-2.5 text-base font-extrabold tracking-tight text-ink-950">
                <span className="grid size-8 place-items-center rounded-lg bg-spot-100 text-spot-600">
                  <KeyRound className="size-4" aria-hidden />
                </span>
                Change password
              </CardTitle>
              <CardDescription className="text-[13px] leading-relaxed">
                Changing your password signs you out of every device, including
                this one.
              </CardDescription>
            </CardHeader>

            <CardContent className="px-5 pt-5 sm:px-6">
              <form onSubmit={onChangePassword} className="space-y-4" noValidate>
                {error && <ErrorBanner message={error} />}
                {success && <SuccessBanner message={success} />}
                <Field label="Current password" htmlFor="current-password" required>
                  <Input
                    id="current-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    maxLength={72}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label="New password"
                    htmlFor="new-password"
                    required
                    hint="10–72 characters with upper, lower, number and symbol."
                  >
                    <Input
                      id="new-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      maxLength={72}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </Field>
                  <Field label="Confirm new password" htmlFor="confirm-password" required>
                    <Input
                      id="confirm-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      maxLength={72}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </Field>
                </div>
                <Button type="submit" loading={busy} className="w-full sm:w-auto">
                  Update password
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="gap-0 rounded-2xl border-border shadow-sm">
            <CardContent className="p-5 sm:p-6">
              <div className="flex flex-col gap-4 min-[420px]:flex-row min-[420px]:items-start min-[420px]:justify-between">
                <div className="flex items-start gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-rose-50 text-rose-600">
                    <MonitorSmartphone className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold tracking-tight text-ink-950">
                      Active sessions
                    </h2>
                    <p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted-foreground">
                      Signed in somewhere you don’t recognise? Sign out of all
                      devices, including this one, then set a new password.
                    </p>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full shrink-0 border-rose-200 bg-rose-50/60 text-rose-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 min-[420px]:w-auto"
                  onClick={() => {
                    setSignOutAllError(null);
                    setSignOutAllOpen(true);
                  }}
                >
                  Sign out of all devices
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={signOutAllOpen}
        title="Sign out of all devices?"
        message="Every active session for your account will be revoked immediately. You will need to sign in again."
        confirmLabel="Sign out everywhere"
        danger
        loading={signOutAllBusy}
        error={signOutAllError}
        onConfirm={() => void onSignOutAll()}
        onClose={() => {
          if (!signOutAllBusy) setSignOutAllOpen(false);
        }}
      />
    </main>
  );
}

function Row({
  icon,
  label,
  children,
}: {
  icon?: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground">
        {icon}
        {label}
      </dt>
      <dd className="min-w-0 truncate text-right font-medium text-ink-900">{children}</dd>
    </div>
  );
}
