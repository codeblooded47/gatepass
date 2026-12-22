import { Pencil, Plus, Power, Ticket, Trash2 } from 'lucide-react';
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
  Textarea,
} from '../../components/ui';
import { Card } from '../../components/ui/card';
import { Checkbox } from '../../components/ui/checkbox';
import { Label } from '../../components/ui/label';
import { ApiError, api } from '../../lib/api';
import { formatINR } from '../../lib/format';
import type { AdminEventDetail, TicketCategoryAdmin } from '../../lib/types';
import { paiseToRupeeInput, parseRupeesToPaise } from './shared';

export function EventCategoriesPanel({
  event,
  onChanged,
}: {
  event: AdminEventDetail;
  onChanged: () => Promise<void>;
}) {
  const [modal, setModal] = useState<{
    category: TicketCategoryAdmin | null;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<TicketCategoryAdmin | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const categories = event.ticketCategories;

  const toggleActive = async (cat: TicketCategoryAdmin) => {
    setBusyId(cat.id);
    setError(null);
    setNotice(null);
    try {
      await api(`/admin/ticket-categories/${cat.id}`, {
        method: 'PATCH',
        body: { isActive: !cat.isActive },
      });
      setNotice(
        cat.isActive
          ? `“${cat.name}” is now hidden from customers.`
          : `“${cat.name}” is now on sale.`,
      );
      await onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update category');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api(`/admin/ticket-categories/${toDelete.id}`, { method: 'DELETE' });
      setNotice(`“${toDelete.name}” was deleted.`);
      setToDelete(null);
      await onChanged();
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : 'Could not delete category');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
          Ticket categories define pricing and how many guests each pass admits.
          Add at least one active category before publishing the event.
        </p>
        <Button className="w-fit shrink-0" onClick={() => setModal({ category: null })}>
          <Plus className="size-4" aria-hidden /> Add category
        </Button>
      </div>

      {notice && <SuccessBanner message={notice} />}
      {error && <ErrorBanner message={error} />}

      {categories.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title="No ticket categories yet"
          text="Create categories like Solo, Couple, Group or VIP — each with its own price, admit count and capacity."
          action={
            <Button onClick={() => setModal({ category: null })}>
              <Plus className="size-4" aria-hidden /> Add first category
            </Button>
          }
        />
      ) : (
        <div className="space-y-3.5">
          {categories.map((cat) => {
            const pct =
              cat.capacity > 0
                ? Math.min(100, Math.round((cat.soldCount / cat.capacity) * 100))
                : 0;
            return (
              <Card
                key={cat.id}
                className="gap-0 rounded-xl p-0"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex flex-col gap-3.5 min-[540px]:flex-row min-[540px]:items-start min-[540px]:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="mr-1 text-sm font-bold tracking-tight text-foreground">
                          {cat.name}
                        </h3>
                        {cat.isActive ? (
                          <Badge tone="success">On sale</Badge>
                        ) : (
                          <Badge tone="neutral">Hidden</Badge>
                        )}
                        <Badge tone="spot">
                          Admits {cat.admitCount}
                          {cat.admitCount > 1 ? ' guests' : ' guest'}
                        </Badge>
                      </div>
                      {cat.description && (
                        <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-muted-foreground">
                          {cat.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setModal({ category: cat })}
                      >
                        <Pencil className="size-3.5" aria-hidden /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busyId === cat.id}
                        onClick={() => void toggleActive(cat)}
                      >
                        <Power className="size-3.5" aria-hidden />
                        {cat.isActive ? 'Hide' : 'Put on sale'}
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className="size-9 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                        aria-label={`Delete ${cat.name}`}
                        title="Delete category"
                        onClick={() => {
                          setDeleteError(null);
                          setToDelete(cat);
                        }}
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </Button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-black/[0.06] pt-4 sm:grid-cols-4">
                    <Stat label="Price" value={formatINR(cat.pricePaise)} />
                    <Stat label="Max per booking" value={`${cat.maxPerBooking} passes`} />
                    <Stat label="Sort order" value={String(cat.sortOrder)} />
                    <div className="col-span-2 sm:col-span-1">
                      <p className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                        Sold / capacity
                      </p>
                      <p className="mt-1 text-[13px] font-bold text-foreground">
                        {cat.soldCount} / {cat.capacity}{' '}
                        <span className="font-medium text-muted-foreground">
                          ({pct}% sold)
                        </span>
                      </p>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#ededed]">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 100 ? 'bg-rose-500' : 'bg-primary'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {modal && (
        <CategoryFormModal
          eventId={event.id}
          category={modal.category}
          onClose={() => setModal(null)}
          onSaved={async (saved, created) => {
            setNotice(
              created ? `“${saved}” was added to this event.` : `“${saved}” was updated.`,
            );
            await onChanged();
          }}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title={`Delete “${toDelete?.name ?? ''}”?`}
        message="Categories that have ever sold tickets can't be deleted — hide them instead. This action cannot be undone."
        confirmLabel="Delete category"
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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-1 text-[13px] font-bold text-foreground">{value}</p>
    </div>
  );
}

function CategoryFormModal({
  eventId,
  category,
  onClose,
  onSaved,
}: {
  eventId: string;
  category: TicketCategoryAdmin | null;
  onClose: () => void;
  onSaved: (name: string, created: boolean) => Promise<void>;
}) {
  const editing = category !== null;
  const [name, setName] = useState(category?.name ?? '');
  const [description, setDescription] = useState(category?.description ?? '');
  const [price, setPrice] = useState(category ? paiseToRupeeInput(category.pricePaise) : '');
  const [admitCount, setAdmitCount] = useState(String(category?.admitCount ?? 1));
  const [capacity, setCapacity] = useState(String(category?.capacity ?? 100));
  const [maxPerBooking, setMaxPerBooking] = useState(
    String(category?.maxPerBooking ?? 6),
  );
  const [sortOrder, setSortOrder] = useState(String(category?.sortOrder ?? 0));
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      setError('Name must be 2–60 characters.');
      return;
    }
    const pricePaise = parseRupeesToPaise(price);
    if (pricePaise === null) {
      setError('Price must be a valid rupee amount (e.g. 499 or 499.50).');
      return;
    }
    const admit = Number(admitCount);
    if (!Number.isInteger(admit) || admit < 1 || admit > 20) {
      setError('Admits must be a whole number between 1 and 20.');
      return;
    }
    const cap = Number(capacity);
    const sold = category?.soldCount ?? 0;
    if (!Number.isInteger(cap) || cap < 1 || cap > 200_000) {
      setError('Capacity must be a whole number between 1 and 200,000.');
      return;
    }
    if (cap < sold) {
      setError(`Capacity can't be lower than the ${sold} already sold.`);
      return;
    }
    const maxPer = Number(maxPerBooking);
    if (!Number.isInteger(maxPer) || maxPer < 1 || maxPer > 50) {
      setError('Max per booking must be a whole number between 1 and 50.');
      return;
    }
    const order = Number(sortOrder);
    if (!Number.isInteger(order) || order < 0 || order > 1000) {
      setError('Sort order must be a whole number between 0 and 1000.');
      return;
    }

    const body = {
      name: trimmedName,
      description: description.trim() || null,
      pricePaise,
      admitCount: admit,
      capacity: cap,
      maxPerBooking: maxPer,
      sortOrder: order,
      isActive,
    };

    setBusy(true);
    try {
      if (editing) {
        await api(`/admin/ticket-categories/${category.id}`, {
          method: 'PATCH',
          body,
        });
      } else {
        await api(`/admin/events/${eventId}/ticket-categories`, {
          method: 'POST',
          body,
        });
      }
      await onSaved(trimmedName, !editing);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save category.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={editing ? `Edit “${category.name}”` : 'Add ticket category'}
      description="Guests see this name and price on the event page."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error && <ErrorBanner message={error} />}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category name" htmlFor="cat-name" required>
            <Input
              id="cat-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              placeholder="e.g. Couple, VIP Solo"
              required
            />
          </Field>
          <Field
            label="Price per pass (₹)"
            htmlFor="cat-price"
            required
            hint="Total price for the pass, not per guest."
          >
            <Input
              id="cat-price"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="999"
              required
            />
          </Field>
          <Field
            label="Description"
            htmlFor="cat-desc"
            className="sm:col-span-2"
            hint="Optional — e.g. “Entry for two attendees”."
          >
            <Textarea
              id="cat-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={300}
              placeholder="Entry for two attendees"
            />
          </Field>
          <Field
            label="Admits (guests per pass)"
            htmlFor="cat-admit"
            required
            hint="Solo = 1, Couple = 2, Group = 5."
          >
            <Input
              id="cat-admit"
              type="number"
              min={1}
              max={20}
              step={1}
              value={admitCount}
              onChange={(e) => setAdmitCount(e.target.value)}
              required
            />
          </Field>
          <Field
            label="Capacity (passes available)"
            htmlFor="cat-capacity"
            required
            hint={
              category
                ? `${category.soldCount} already sold — capacity can't go below this.`
                : 'Maximum number of passes that can be sold.'
            }
          >
            <Input
              id="cat-capacity"
              type="number"
              min={Math.max(1, category?.soldCount ?? 1)}
              max={200000}
              step={1}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              required
            />
          </Field>
          <Field
            label="Max passes per booking"
            htmlFor="cat-max"
            required
            hint="Booking limit per customer per order."
          >
            <Input
              id="cat-max"
              type="number"
              min={1}
              max={50}
              step={1}
              value={maxPerBooking}
              onChange={(e) => setMaxPerBooking(e.target.value)}
              required
            />
          </Field>
          <Field label="Sort order" htmlFor="cat-sort" hint="Lower numbers appear first.">
            <Input
              id="cat-sort"
              type="number"
              min={0}
              max={1000}
              step={1}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
            />
          </Field>
        </div>

        <div className="flex items-start gap-3 rounded-xl bg-tile p-3.5">
          <Checkbox
            id="cat-active"
            checked={isActive}
            onCheckedChange={(checked) => setIsActive(checked === true)}
            className="mt-0.5 bg-card"
          />
          <div>
            <Label htmlFor="cat-active" className="cursor-pointer text-sm font-bold text-ink-950">
              Visible and on sale
            </Label>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Hidden categories stay saved but can’t be booked.
            </p>
          </div>
        </div>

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
            className="w-full min-[440px]:w-auto"
          >
            {editing ? 'Save category' : 'Add category'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
