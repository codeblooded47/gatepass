import {
  CalendarDays,
  DoorOpen,
  KeyRound,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCog,
  UserX,
  Users,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  ListSkeleton,
  PageLoader,
  SuccessBanner,
} from '../../components/ui';
import { Card } from '../../components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import { PageHeader } from '../../layouts/AdminLayout';
import { ApiError, api } from '../../lib/api';
import { formatDate, formatDateTime } from '../../lib/format';
import type {
  AdminEventListItem,
  Gate,
  Paginated,
  StaffAssignment,
  StaffMember,
} from '../../lib/types';

const STRONG_PASSWORD =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,72}$/;
const PASSWORD_HINT =
  '10–72 characters with uppercase, lowercase, a number and a symbol.';

type ModalState =
  | { type: 'add' }
  | { type: 'reset'; staff: StaffMember }
  | { type: 'assign'; staff: StaffMember }
  | null;

export function AdminStaffPage() {
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [modal, setModal] = useState<ModalState>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api<StaffMember[]>('/admin/staff')
      .then((res) => {
        if (cancelled) return;
        setStaff(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Could not load staff');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const toggleActive = async (member: StaffMember) => {
    setBusyId(member.id);
    setError(null);
    setNotice(null);
    try {
      await api(`/admin/staff/${member.id}`, {
        method: 'PATCH',
        body: { isActive: !member.isActive },
      });
      setNotice(
        member.isActive
          ? `${member.name} was deactivated and signed out of all devices.`
          : `${member.name} can now sign in again.`,
      );
      setStaff((list) =>
        list?.map((m) => (m.id === member.id ? { ...m, isActive: !m.isActive } : m)) ?? null,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update staff member');
    } finally {
      setBusyId(null);
    }
  };

  const removeAssignment = async (member: StaffMember, assignment: StaffAssignment) => {
    setRemovingId(assignment.id);
    setError(null);
    setNotice(null);
    try {
      await api(`/admin/staff/${member.id}/assignments/${assignment.id}`, {
        method: 'DELETE',
      });
      setStaff((list) =>
        list?.map((m) =>
          m.id === member.id
            ? {
                ...m,
                staffAssignments: m.staffAssignments.filter((a) => a.id !== assignment.id),
              }
            : m,
        ) ?? null,
      );
      setNotice(
        `Removed ${member.name} from ${assignment.gate.name} (${assignment.event.title}).`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove assignment');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Manage"
        title="Staff"
        description="Create gate staff accounts, assign each person to a gate, and revoke access instantly when needed."
        actions={
          <Button onClick={() => setModal({ type: 'add' })}>
            <Plus className="size-4" aria-hidden /> Add staff
          </Button>
        }
      />

      <div className="mb-5 space-y-3">
        {notice && <SuccessBanner message={notice} />}
        {error && <ErrorBanner message={error} />}
      </div>

      {loading && !staff ? (
        <ListSkeleton rows={3} />
      ) : staff && staff.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No staff accounts yet"
          text="Staff sign in with their own accounts and only see the scanner for the gates they're assigned to."
          action={
            <Button onClick={() => setModal({ type: 'add' })}>
              <Plus className="size-4" aria-hidden /> Add first staff member
            </Button>
          }
        />
      ) : staff ? (
        <div className={`space-y-3.5 ${loading ? 'opacity-60' : ''}`}>
          {staff.map((member) => {
            const initials = member.name
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() ?? '')
              .join('');
            const isBusy = busyId === member.id;
            return (
              <Card
                key={member.id}
                className="gap-0 overflow-hidden rounded-xl p-0"
              >
                <div className="flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-start xl:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={`grid size-10 shrink-0 place-items-center rounded-lg text-[13px] font-bold ${
                        member.isActive
                          ? 'bg-primary/10 text-primary'
                          : 'bg-tile text-muted-foreground'
                      }`}
                    >
                      {initials || <UserCog className="size-5" aria-hidden />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold tracking-tight text-foreground">
                          {member.name}
                        </h3>
                        {member.isActive ? (
                          <Badge tone="success">Active</Badge>
                        ) : (
                          <Badge tone="danger">Deactivated</Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs break-all text-muted-foreground sm:break-normal">
                        {member.email}
                        {member.phone ? (
                          <span> · {member.phone}</span>
                        ) : null}
                      </p>
                      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="size-3.5" aria-hidden />
                          Added {formatDate(member.createdAt)}
                        </span>
                        <span>
                          Last sign-in:{' '}
                          {member.lastLoginAt ? formatDateTime(member.lastLoginAt) : 'Never'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 xl:shrink-0 xl:justify-end">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!member.isActive}
                      title={!member.isActive ? 'Activate the account first' : undefined}
                      onClick={() => setModal({ type: 'assign', staff: member })}
                    >
                      <DoorOpen className="size-3.5" aria-hidden /> Assign gate
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setModal({ type: 'reset', staff: member })}
                    >
                      <KeyRound className="size-3.5" aria-hidden /> Reset password
                    </Button>
                    <Button
                      size="sm"
                      variant={member.isActive ? 'danger' : 'secondary'}
                      className={
                        member.isActive
                          ? undefined
                          : 'text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-700'
                      }
                      loading={isBusy}
                      onClick={() => void toggleActive(member)}
                    >
                      {member.isActive ? (
                        <>
                          <UserX className="size-3.5" aria-hidden /> Deactivate
                        </>
                      ) : (
                        <>
                          <UserCheck className="size-3.5" aria-hidden /> Activate
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                <div className="bg-tile px-4 py-3.5 sm:px-5">
                  <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                    <ShieldCheck className="size-3.5 text-spot-600" aria-hidden /> Gate
                    assignments
                  </p>
                  {member.staffAssignments.length === 0 ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Not assigned to any gate yet. Use “Assign gate” to place them on a door.
                    </p>
                  ) : (
                    <ul className="flex flex-wrap gap-2">
                      {member.staffAssignments.map((a) => (
                        <li
                          key={a.id}
                          className={`inline-flex max-w-full items-center gap-1.5 rounded-lg bg-card py-1 pr-1 pl-2.5 text-[11px] text-foreground shadow-hairline ${
                            removingId === a.id ? 'opacity-50' : ''
                          }`}
                        >
                          <span className="min-w-0 py-0.5">
                            <span className="font-semibold">{a.gate.name}</span>
                            <span className="text-muted-foreground"> · {a.event.title}</span>
                            {!a.gate.isActive && (
                              <span className="ml-1.5 font-semibold text-amber-700">
                                (gate disabled)
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            disabled={removingId === a.id}
                            onClick={() => void removeAssignment(member, a)}
                            className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-40"
                            aria-label={`Remove ${member.name} from ${a.gate.name} at ${a.event.title}`}
                            title="Remove assignment"
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : null}

      {modal?.type === 'add' && (
        <AddStaffModal
          onClose={() => setModal(null)}
          onSaved={(name) => {
            setNotice(`${name} was added as staff. Assign them to a gate to get started.`);
            setError(null);
            reload();
          }}
        />
      )}
      {modal?.type === 'reset' && (
        <ResetPasswordModal
          staff={modal.staff}
          onClose={() => setModal(null)}
          onSaved={(name) => {
            setNotice(`${name}'s password was reset and all their sessions were signed out.`);
            setError(null);
          }}
        />
      )}
      {modal?.type === 'assign' && (
        <AssignGateModal
          staff={modal.staff}
          onClose={() => setModal(null)}
          onSaved={(gateName, eventTitle) => {
            setNotice(`${modal.staff.name} can now scan at ${gateName} (${eventTitle}).`);
            setError(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function AddStaffModal({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (phone.trim() && !/^\+?[0-9]{7,15}$/.test(phone.trim())) {
      setError('Phone must be 7–15 digits with an optional + prefix.');
      return;
    }
    if (!STRONG_PASSWORD.test(password)) {
      setError(`Password must be ${PASSWORD_HINT}`);
      return;
    }
    setBusy(true);
    try {
      const created = await api<StaffMember>('/admin/staff', {
        method: 'POST',
        body: {
          name: name.trim(),
          email: email.trim(),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          password,
        },
      });
      onSaved(created.name);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create staff account.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Add staff member"
      description="They'll sign in at the same login page and land on the scanner panel."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <Field label="Full name" htmlFor="staff-name" required>
          <Input
            id="staff-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
            placeholder="e.g. Rohan Verma"
            autoFocus
          />
        </Field>
        <Field label="Email" htmlFor="staff-email" required>
          <Input
            id="staff-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={254}
            required
            placeholder="rohan@spotlight.local"
          />
        </Field>
        <Field label="Phone (optional)" htmlFor="staff-phone">
          <Input
            id="staff-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+919876543210"
          />
        </Field>
        <Field
          label="Temporary password"
          htmlFor="staff-password"
          required
          hint={PASSWORD_HINT}
        >
          <Input
            id="staff-password"
            type="text"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            maxLength={72}
            required
            autoComplete="new-password"
            placeholder="Share it securely with staff"
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 pt-1 min-[440px]:flex-row min-[440px]:justify-end">
          <Button
            variant="secondary"
            className="w-full min-[440px]:w-auto"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button type="submit" loading={busy} className="w-full min-[440px]:w-auto">
            Create staff account
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({
  staff,
  onClose,
  onSaved,
}: {
  staff: StaffMember;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!STRONG_PASSWORD.test(password)) {
      setError(`Password must be ${PASSWORD_HINT}`);
      return;
    }
    setBusy(true);
    try {
      await api(`/admin/staff/${staff.id}`, {
        method: 'PATCH',
        body: { password },
      });
      onSaved(staff.name);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reset password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Reset password for ${staff.name}`}
      description="Their current password stops working immediately and every active session is signed out."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <Field
          label="New temporary password"
          htmlFor="reset-password"
          required
          hint={PASSWORD_HINT}
        >
          <Input
            id="reset-password"
            type="text"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            maxLength={72}
            required
            autoComplete="new-password"
            placeholder="e.g. Gate#Scan2026"
            autoFocus
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 pt-1 min-[440px]:flex-row min-[440px]:justify-end">
          <Button
            variant="secondary"
            className="w-full min-[440px]:w-auto"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button type="submit" loading={busy} className="w-full min-[440px]:w-auto">
            Reset password
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function AssignGateModal({
  staff,
  onClose,
  onSaved,
}: {
  staff: StaffMember;
  onClose: () => void;
  onSaved: (gateName: string, eventTitle: string) => void;
}) {
  const [events, setEvents] = useState<AdminEventListItem[] | null>(null);
  const [gates, setGates] = useState<Gate[] | null>(null);
  const [eventId, setEventId] = useState('');
  const [gateId, setGateId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loadingGates, setLoadingGates] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<Paginated<AdminEventListItem>>('/admin/events?limit=50')
      .then((res) => {
        if (cancelled) return;
        const usable = res.items.filter((e) => e.status !== 'DEACTIVATED');
        setEvents(usable);
        const preferred = usable.find((e) => e.status === 'PUBLISHED') ?? usable[0];
        if (preferred) setEventId(preferred.id);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Could not load events');
        setEvents([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!eventId) {
      setGates([]);
      return;
    }
    let cancelled = false;
    setLoadingGates(true);
    setGateId('');
    api<Gate[]>(`/admin/events/${eventId}/gates`)
      .then((res) => {
        if (cancelled) return;
        setGates(res);
        const firstActive = res.find((g) => g.isActive);
        if (firstActive) setGateId(firstActive.id);
        setLoadingGates(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Could not load gates');
        setGates([]);
        setLoadingGates(false);
      });
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const existingKeys = new Set(
    staff.staffAssignments.map((a) => `${a.eventId}:${a.gateId}`),
  );
  const selectedEvent = events?.find((e) => e.id === eventId);
  const selGate = gates?.find((g) => g.id === gateId);
  const alreadyAssigned = !!(eventId && gateId && existingKeys.has(`${eventId}:${gateId}`));
  const hasActiveGate = !!gates?.some((g) => g.isActive);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!eventId || !gateId) {
      setError('Choose an event and a gate.');
      return;
    }
    setBusy(true);
    try {
      await api(`/admin/staff/${staff.id}/assignments`, {
        method: 'POST',
        body: { eventId, gateId },
      });
      onSaved(selGate?.name ?? 'the gate', selectedEvent?.title ?? 'the event');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not assign gate.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Assign gate for ${staff.name}`}
      description="Staff only see scanner access for the event gates they are assigned to."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error && <ErrorBanner message={error} />}

        {events === null ? (
          <PageLoader label="Loading events…" />
        ) : events.length === 0 ? (
          <p className="rounded-xl bg-tile px-4 py-3 text-[13px] leading-relaxed text-muted-foreground">
            No active or published events yet. Create an event and add gates first.
          </p>
        ) : (
          <>
            <Field label="Event" htmlFor="assign-event" required>
              <Select value={eventId || undefined} onValueChange={setEventId}>
                <SelectTrigger
                  id="assign-event"
                  className="h-10 w-full sm:h-9"
                >
                  <SelectValue placeholder="Choose an event" />
                </SelectTrigger>
                <SelectContent position="popper">
                  {events.map((ev) => (
                    <SelectItem key={ev.id} value={ev.id}>
                      {ev.title} ({ev.status.toLowerCase()})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field
              label="Gate"
              htmlFor="assign-gate"
              required
              hint={
                loadingGates
                  ? 'Loading gates…'
                  : gates && gates.length > 0 && !hasActiveGate
                    ? 'All gates for this event are disabled. Enable or add a gate in the event editor.'
                    : alreadyAssigned
                      ? 'This staff member is already assigned to this gate.'
                      : undefined
              }
            >
              <Select
                value={gateId || undefined}
                onValueChange={setGateId}
                disabled={loadingGates || !gates || gates.length === 0}
              >
                <SelectTrigger
                  id="assign-gate"
                  className="h-10 w-full sm:h-9"
                >
                  <SelectValue
                    placeholder={
                      loadingGates ? 'Loading gates…' : 'Choose a gate'
                    }
                  />
                </SelectTrigger>
                <SelectContent position="popper">
                  {(gates ?? []).map((g) => (
                    <SelectItem key={g.id} value={g.id} disabled={!g.isActive}>
                      {g.name}
                      {!g.isActive ? ' (disabled)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {!loadingGates && gates && gates.length === 0 && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
                This event has no gates yet. Add gates first: open the event
                editor → Gates tab.
              </p>
            )}
          </>
        )}

        <div className="flex flex-col-reverse gap-2 pt-1 min-[440px]:flex-row min-[440px]:justify-end">
          <Button
            variant="secondary"
            className="w-full min-[440px]:w-auto"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            loading={busy}
            disabled={!eventId || !gateId || alreadyAssigned}
            className="w-full min-[440px]:w-auto"
          >
            {alreadyAssigned ? 'Already assigned' : 'Assign to gate'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
