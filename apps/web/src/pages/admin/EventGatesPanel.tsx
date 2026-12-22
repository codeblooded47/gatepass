import { DoorOpen, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog, Modal } from '../../components/Modal';
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  SuccessBanner,
} from '../../components/ui';
import { Card } from '../../components/ui/card';
import { ApiError, api } from '../../lib/api';
import type { AdminEventDetail, Gate } from '../../lib/types';

export function EventGatesPanel({
  event,
  onChanged,
}: {
  event: AdminEventDetail;
  onChanged: () => Promise<void>;
}) {
  const [modal, setModal] = useState<{ gate: Gate | null } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Gate | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const gates = event.gates;

  const toggleActive = async (gate: Gate) => {
    setBusyId(gate.id);
    setError(null);
    setNotice(null);
    try {
      await api(`/admin/gates/${gate.id}`, {
        method: 'PATCH',
        body: { isActive: !gate.isActive },
      });
      setNotice(`“${gate.name}” ${gate.isActive ? 'was disabled' : 'is now active'}.`);
      await onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update gate');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api(`/admin/gates/${toDelete.id}`, { method: 'DELETE' });
      setNotice(`“${toDelete.name}” was deleted.`);
      setToDelete(null);
      await onChanged();
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : 'Could not delete gate');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
          Gates are the entry points at this venue. Assign staff to specific
          gates so every scan is recorded against the right door.
        </p>
        <Button className="w-fit shrink-0" onClick={() => setModal({ gate: null })}>
          <Plus className="size-4" aria-hidden /> Add gate
        </Button>
      </div>

      {notice && <SuccessBanner message={notice} />}
      {error && <ErrorBanner message={error} />}

      {gates.length === 0 ? (
        <EmptyState
          icon={DoorOpen}
          title="No gates configured"
          text="Add gates like Gate A, Gate B or VIP Gate. Staff can then be assigned to scan guests in through each gate."
          action={
            <Button onClick={() => setModal({ gate: null })}>
              <Plus className="size-4" aria-hidden /> Add first gate
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {gates.map((gate) => (
            <Card
              key={gate.id}
              className="flex h-full flex-col gap-0 overflow-hidden rounded-xl p-0"
            >
              <div className="flex flex-1 items-center gap-3 p-4">
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-lg ${
                    gate.isActive
                      ? 'bg-primary/10 text-primary'
                      : 'bg-tile text-muted-foreground'
                  }`}
                >
                  <DoorOpen className="size-[18px]" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold tracking-tight text-foreground">
                    {gate.name}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    {gate.isActive ? (
                      <Badge tone="success">Active</Badge>
                    ) : (
                      <Badge tone="neutral">Disabled</Badge>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 bg-tile px-2.5 py-2">
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-muted-foreground hover:bg-card hover:text-foreground"
                  onClick={() => setModal({ gate })}
                >
                  <Pencil className="size-3.5" aria-hidden /> Rename
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-muted-foreground hover:bg-card hover:text-foreground"
                  loading={busyId === gate.id}
                  onClick={() => void toggleActive(gate)}
                >
                  <Power className="size-3.5" aria-hidden />
                  {gate.isActive ? 'Disable' : 'Enable'}
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="ml-auto size-9 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                  aria-label={`Delete ${gate.name}`}
                  title="Delete gate"
                  onClick={() => {
                    setDeleteError(null);
                    setToDelete(gate);
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {modal && (
        <GateFormModal
          eventId={event.id}
          gate={modal.gate}
          onClose={() => setModal(null)}
          onSaved={async (name, created) => {
            setNotice(created ? `Gate “${name}” was added.` : `Gate renamed to “${name}”.`);
            await onChanged();
          }}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title={`Delete “${toDelete?.name ?? ''}”?`}
        message="Gates with assigned staff, scanned tickets or scan history can't be deleted — disable them instead."
        confirmLabel="Delete gate"
        danger
        loading={deleteBusy}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onClose={() => {
          if (!deleteBusy) setToDelete(null);
        }}
      />
    </div>
  );
}

function GateFormModal({
  eventId,
  gate,
  onClose,
  onSaved,
}: {
  eventId: string;
  gate: Gate | null;
  onClose: () => void;
  onSaved: (name: string, created: boolean) => Promise<void>;
}) {
  const editing = gate !== null;
  const [name, setName] = useState(gate?.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 60) {
      setError('Gate name must be 1–60 characters.');
      return;
    }
    setBusy(true);
    try {
      if (editing) {
        await api(`/admin/gates/${gate.id}`, { method: 'PATCH', body: { name: trimmed } });
      } else {
        await api(`/admin/events/${eventId}/gates`, {
          method: 'POST',
          body: { name: trimmed },
        });
      }
      await onSaved(trimmed, !editing);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save gate.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? `Rename “${gate.name}”` : 'Add gate'}
      description="Choose a clear name guests and staff will recognise, like Gate A or VIP Gate."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <Field label="Gate name" htmlFor="gate-name" required>
          <Input
            id="gate-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder="Gate A"
            autoFocus
            required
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
            {editing ? 'Save name' : 'Add gate'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
