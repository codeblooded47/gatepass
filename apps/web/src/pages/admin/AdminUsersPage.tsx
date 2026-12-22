import {
  Check,
  Copy,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { Modal } from '../../components/Modal';
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  ListSkeleton,
  SuccessBanner,
} from '../../components/ui';
import { Card } from '../../components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { PageHeader } from '../../layouts/AdminLayout';
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { Role } from '../../lib/types';

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

interface InviteResult {
  user: AdminUserRow;
  tempPassword: string;
  emailSent: boolean;
}

export function AdminUsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | Role>('ALL');
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteRole, setInviteRole] = useState<'ADMIN' | 'STAFF'>('ADMIN');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [invited, setInvited] = useState<InviteResult | null>(null);
  const [copiedPw, setCopiedPw] = useState(false);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (roleFilter !== 'ALL') qs.set('role', roleFilter);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    api<AdminUserRow[]>(`/admin/users${suffix}`)
      .then((res) => {
        if (cancelled) return;
        setUsers(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Could not load users');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [search, roleFilter, reloadKey]);

  const adminsCount = users.filter((u) => u.role === 'ADMIN').length;
  const staffCount = users.filter((u) => u.role === 'STAFF').length;
  const customersCount = users.filter((u) => u.role === 'CUSTOMER').length;

  const updateUser = async (
    row: AdminUserRow,
    patch: { role?: Role; isActive?: boolean },
  ) => {
    setBusyId(row.id);
    setError(null);
    try {
      const updated = await api<AdminUserRow>(`/admin/users/${row.id}`, {
        method: 'PATCH',
        body: patch,
      });
      setUsers((prev) => prev.map((u) => (u.id === row.id ? updated : u)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update user');
    } finally {
      setBusyId(null);
    }
  };

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    setInviteBusy(true);
    try {
      const res = await api<InviteResult>('/admin/users/invite', {
        method: 'POST',
        body: {
          name: inviteName.trim(),
          email: inviteEmail.trim(),
          phone: invitePhone.trim() || undefined,
          role: inviteRole,
        },
      });
      setInvited(res);
      setInviteName('');
      setInviteEmail('');
      setInvitePhone('');
      reload();
    } catch (err) {
      setInviteError(err instanceof ApiError ? err.message : 'Could not invite user');
    } finally {
      setInviteBusy(false);
    }
  };

  const closeInvite = () => {
    if (inviteBusy) return;
    setInviteOpen(false);
    setInviteError(null);
    setInvited(null);
    setCopiedPw(false);
  };

  return (
    <>
      <PageHeader
        title="Users & roles"
        description="Invite teammates to the admin panel and manage access permissions."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
              <RefreshCw className={loading ? 'size-3.5 animate-spin' : 'size-3.5'} />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setInvited(null);
                setInviteError(null);
                setInviteOpen(true);
              }}
            >
              <UserPlus className="size-3.5" />
              Invite user
            </Button>
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Showing</p>
          <p className="mt-1 text-xl font-semibold tracking-tight">{users.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Admins</p>
          <p className="mt-1 text-xl font-semibold tracking-tight">{adminsCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Staff</p>
          <p className="mt-1 text-xl font-semibold tracking-tight">{staffCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Customers</p>
          <p className="mt-1 text-xl font-semibold tracking-tight">{customersCount}</p>
        </Card>
      </div>

      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or email…"
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'ADMIN', 'STAFF', 'CUSTOMER'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={
                roleFilter === r
                  ? 'rounded-lg bg-foreground px-3 py-1.5 text-xs font-semibold text-background'
                  : 'rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground'
              }
            >
              {r === 'ALL' ? 'All' : r.charAt(0) + r.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-4">
            <ListSkeleton rows={5} />
          </div>
        ) : users.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No users match your filter"
            text="Try clearing the search or invite a new teammate."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last login</TableHead>
                  <TableHead className="text-right">Access</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((row) => {
                  const isSelf = row.id === me?.id;
                  const rowBusy = busyId === row.id;
                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground">
                            {row.name}{' '}
                            {isSelf && (
                              <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                You
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-muted-foreground">{row.email}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <select
                          value={row.role}
                          disabled={isSelf || rowBusy}
                          onChange={(e) =>
                            void updateUser(row, { role: e.target.value as Role })
                          }
                          className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-semibold text-foreground outline-none disabled:opacity-60"
                        >
                          <option value="ADMIN">Admin</option>
                          <option value="STAFF">Staff</option>
                          <option value="CUSTOMER">Customer</option>
                        </select>
                      </TableCell>
                      <TableCell>
                        <Badge tone={row.isActive ? 'success' : 'neutral'}>
                          {row.isActive ? 'Active' : 'Disabled'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {row.lastLoginAt ? formatDateTime(row.lastLoginAt) : 'Never'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant={row.isActive ? 'outline' : 'secondary'}
                          size="sm"
                          disabled={isSelf || rowBusy}
                          onClick={() =>
                            void updateUser(row, { isActive: !row.isActive })
                          }
                        >
                          {row.isActive ? 'Disable' : 'Enable'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <Modal
        open={inviteOpen}
        onClose={closeInvite}
        title="Invite team member"
        description="Creates an Admin or Staff account and emails them a temporary password via Spotlight SMTP."
      >
        {invited ? (
          <div className="space-y-4">
            <SuccessBanner
              message={
                invited.emailSent
                  ? `Invite emailed to ${invited.user.email} (${invited.user.role}).`
                  : `Account created for ${invited.user.email}, but email failed to send — share the temporary password below manually.`
              }
            />
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase">
                Temporary password
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <code className="font-mono text-sm font-bold text-foreground">
                  {invited.tempPassword}
                </code>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(invited.tempPassword)
                      .then(() => {
                        setCopiedPw(true);
                        window.setTimeout(() => setCopiedPw(false), 1500);
                      });
                  }}
                >
                  {copiedPw ? (
                    <Check className="size-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  {copiedPw ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>
            <Button className="w-full" onClick={closeInvite}>
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleInvite} className="space-y-4">
            {inviteError && <ErrorBanner message={inviteError} />}
            <Field label="Full name" htmlFor="inv-name" required>
              <Input
                id="inv-name"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Priya Sharma"
                required
              />
            </Field>
            <Field label="Email address" htmlFor="inv-email" required>
              <Input
                id="inv-email"
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="priya@example.com"
                required
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Phone (optional)" htmlFor="inv-phone">
                <Input
                  id="inv-phone"
                  type="tel"
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </Field>
              <Field label="Role & permissions" htmlFor="inv-role" required>
                <select
                  id="inv-role"
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(e.target.value === 'STAFF' ? 'STAFF' : 'ADMIN')
                  }
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm font-medium text-foreground outline-none"
                >
                  <option value="ADMIN">Admin (full console access)</option>
                  <option value="STAFF">Staff (QR scanner only)</option>
                </select>
              </Field>
            </div>
            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={closeInvite}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" loading={inviteBusy}>
                <UserPlus className="size-4" />
                Send invite
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
