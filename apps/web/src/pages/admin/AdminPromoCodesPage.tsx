import { Pencil, Plus, Power, Tag, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ConfirmDialog, Modal } from '../../components/Modal';
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  ListSkeleton,
  SuccessBanner,
  Textarea,
} from '../../components/ui';
import { Card } from '../../components/ui/card';
import { Checkbox } from '../../components/ui/checkbox';
import { Label } from '../../components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import { PageHeader } from '../../layouts/AdminLayout';
import { ApiError, api } from '../../lib/api';
import { formatDate, toDateTimeLocal } from '../../lib/format';
import type {
  AdminEventListItem,
  DiscountType,
  Paginated,
  PromoCode,
} from '../../lib/types';
import { paiseToRupeeInput, parseRupeesToPaise } from './shared';

export function AdminPromoCodesPage() {
  const [promos, setPromos] = useState<PromoCode[] | null>(null);
  const [events, setEvents] = useState<AdminEventListItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [modal, setModal] = useState<{ promo: PromoCode | null } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<PromoCode | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let cancelled = false;
    api<PromoCode[]>('/admin/promo-codes')
      .then((res) => {
        if (cancelled) return;
        setPromos(res);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Could not load promo codes');
      });
    api<Paginated<AdminEventListItem>>('/admin/events?limit=50')
      .then((res) => {
        if (!cancelled) setEvents(res.items);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const toggleActive = async (promo: PromoCode) => {
    setBusyId(promo.id);
    setError(null);
    setNotice(null);
    try {
      await api<PromoCode>(`/admin/promo-codes/${promo.id}`, {
        method: 'PATCH',
        body: { isActive: !promo.isActive },
      });
      setNotice(
        promo.isActive
          ? `Promo code ${promo.code} is now paused.`
          : `Promo code ${promo.code} is now active.`,
      );
      reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update promo code');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api(`/admin/promo-codes/${toDelete.id}`, { method: 'DELETE' });
      setNotice(`Promo code ${toDelete.code} was deleted.`);
      setToDelete(null);
      reload();
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : 'Could not delete promo code');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Manage"
        title="Promo codes"
        description="Create discount codes for one event or all events, with usage caps and validity windows."
        actions={
          <Button onClick={() => setModal({ promo: null })}>
            <Plus className="size-4" aria-hidden /> New promo code
          </Button>
        }
      />

      <div className="mb-5 space-y-3">
        {notice && <SuccessBanner message={notice} />}
        {error && <ErrorBanner message={error} />}
      </div>

      {promos === null && !error ? (
        <ListSkeleton rows={3} />
      ) : promos && promos.length === 0 ? (
        <EmptyState
          icon={Tag}
          title="No promo codes yet"
          text="Offer a percentage or flat discount to fill more seats. Codes are case-insensitive and automatically stored in uppercase."
          action={
            <Button onClick={() => setModal({ promo: null })}>
              <Plus className="size-4" aria-hidden /> Create promo code
            </Button>
          }
        />
      ) : promos ? (
        <div className="space-y-3.5">
          {promos.map((promo) => {
            const expired =
              !!promo.validUntil && new Date(promo.validUntil).getTime() < Date.now();
            const usagePct =
              promo.maxUses && promo.maxUses > 0
                ? Math.min(100, Math.round((promo.usedCount / promo.maxUses) * 100))
                : null;
            return (
              <Card key={promo.id} className="gap-0 rounded-xl p-0">
                <div className="p-4 sm:p-5">
                  <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-lg bg-ink-950 px-2 py-1 font-mono text-xs font-bold tracking-wider text-cream-100">
                          {promo.code}
                        </span>
                        <Badge tone={promo.discountType === 'PERCENT' ? 'violet' : 'info'}>
                          {promo.discountType === 'PERCENT'
                            ? `${promo.discountValue}% off`
                            : `₹${promo.discountValue / 100} off`}
                        </Badge>
                        {promo.isActive ? (
                          <Badge tone={expired ? 'warning' : 'success'}>
                            {expired ? 'Expired' : 'Active'}
                          </Badge>
                        ) : (
                          <Badge tone="neutral">Paused</Badge>
                        )}
                      </div>
                      {promo.description && (
                        <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted-foreground">
                          {promo.description}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setModal({ promo })}
                      >
                        <Pencil className="size-3.5" aria-hidden /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busyId === promo.id}
                        onClick={() => void toggleActive(promo)}
                      >
                        <Power className="size-3.5" aria-hidden />
                        {promo.isActive ? 'Pause' : 'Activate'}
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className="ml-auto size-9 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600 sm:ml-0"
                        aria-label={`Delete promo code ${promo.code}`}
                        title="Delete promo code"
                        onClick={() => {
                          setDeleteError(null);
                          setToDelete(promo);
                        }}
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </Button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-black/[0.06] pt-4 text-sm lg:grid-cols-4">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                        Usage
                      </p>
                      <p className="mt-1 text-[13px] font-bold text-foreground">
                        {promo.usedCount}
                        {promo.maxUses ? ` / ${promo.maxUses}` : ''}{' '}
                        <span className="font-medium text-muted-foreground">redeemed</span>
                      </p>
                      {usagePct !== null && (
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#ededed]">
                          <div
                            className={`h-full rounded-full ${usagePct >= 100 ? 'bg-rose-500' : 'bg-primary'}`}
                            style={{ width: `${usagePct}%` }}
                          />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                        Rules
                      </p>
                      <p className="mt-1 text-xs text-foreground/80">
                        {promo.minOrderPaise
                          ? `Min order ₹${promo.minOrderPaise / 100}`
                          : 'No minimum order'}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                        {promo.discountType === 'PERCENT' && promo.maxDiscountPaise
                          ? `Capped at ₹${promo.maxDiscountPaise / 100}`
                          : promo.maxUsesPerCustomer
                            ? `${promo.maxUsesPerCustomer} per customer`
                            : 'No per-customer cap'}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                        Valid
                      </p>
                      <p className="mt-1 text-xs text-foreground/80">
                        {promo.validFrom ? formatDate(promo.validFrom) : 'Now'} —{' '}
                        {promo.validUntil ? formatDate(promo.validUntil) : 'No end date'}
                      </p>
                      {promo.maxUsesPerCustomer && promo.discountType === 'PERCENT' && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Limit {promo.maxUsesPerCustomer} per customer
                        </p>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                        Applies to
                      </p>
                      <p className="mt-1 truncate text-xs text-foreground/80" title={promo.event?.title}>
                        {promo.event ? promo.event.title : 'All events'}
                      </p>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : null}

      {modal && (
        <PromoFormModal
          promo={modal.promo}
          events={events}
          onClose={() => setModal(null)}
          onSaved={(code, created) => {
            setNotice(
              created
                ? `Promo code ${code} was created.`
                : `Promo code ${code} was updated.`,
            );
            setError(null);
            reload();
          }}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title={`Delete promo code ${toDelete?.code ?? ''}?`}
        message="Codes that have already been redeemed can't be deleted — pause them instead. This action cannot be undone."
        confirmLabel="Delete code"
        danger
        loading={deleteBusy}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onClose={() => {
          if (!deleteBusy) setToDelete(null);
        }}
      />
    </>
  );
}

function PromoFormModal({
  promo,
  events,
  onClose,
  onSaved,
}: {
  promo: PromoCode | null;
  events: AdminEventListItem[];
  onClose: () => void;
  onSaved: (code: string, created: boolean) => void;
}) {
  const editing = promo !== null;
  const [code, setCode] = useState(promo?.code ?? '');
  const [description, setDescription] = useState(promo?.description ?? '');
  const [discountType, setDiscountType] = useState<DiscountType>(
    promo?.discountType ?? 'PERCENT',
  );
  const [value, setValue] = useState(
    promo
      ? promo.discountType === 'PERCENT'
        ? String(promo.discountValue)
        : paiseToRupeeInput(promo.discountValue)
      : '',
  );
  const [maxDiscount, setMaxDiscount] = useState(
    promo?.maxDiscountPaise ? paiseToRupeeInput(promo.maxDiscountPaise) : '',
  );
  const [minOrder, setMinOrder] = useState(
    promo?.minOrderPaise ? paiseToRupeeInput(promo.minOrderPaise) : '',
  );
  const [maxUses, setMaxUses] = useState(promo?.maxUses ? String(promo.maxUses) : '');
  const [maxPerCustomer, setMaxPerCustomer] = useState(
    promo?.maxUsesPerCustomer ? String(promo.maxUsesPerCustomer) : '',
  );
  const [validFrom, setValidFrom] = useState(toDateTimeLocal(promo?.validFrom));
  const [validUntil, setValidUntil] = useState(toDateTimeLocal(promo?.validUntil));
  const [eventId, setEventId] = useState(promo?.eventId ?? '');
  const [isActive, setIsActive] = useState(promo?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onTypeChange = (next: DiscountType) => {
    setDiscountType(next);
    setValue('');
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const upperCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(upperCode)) {
      setError('Code must be 3–24 characters using letters, numbers, - or _.');
      return;
    }

    let discountValue: number;
    if (discountType === 'PERCENT') {
      if (!/^\d+$/.test(value.trim())) {
        setError('Percent discount must be a whole number between 1 and 100.');
        return;
      }
      discountValue = Number(value.trim());
      if (discountValue < 1 || discountValue > 100) {
        setError('Percent discount must be between 1 and 100.');
        return;
      }
    } else {
      const paise = parseRupeesToPaise(value);
      if (paise === null || paise < 1) {
        setError('Flat discount must be a valid rupee amount greater than 0.');
        return;
      }
      discountValue = paise;
    }

    let maxDiscountPaise: number | null = null;
    if (discountType === 'PERCENT' && maxDiscount.trim()) {
      maxDiscountPaise = parseRupeesToPaise(maxDiscount);
      if (maxDiscountPaise === null) {
        setError('Max discount cap must be a valid rupee amount.');
        return;
      }
    }
    let minOrderPaise: number | null = null;
    if (minOrder.trim()) {
      minOrderPaise = parseRupeesToPaise(minOrder);
      if (minOrderPaise === null) {
        setError('Minimum order must be a valid rupee amount.');
        return;
      }
    }
    let parsedMaxUses: number | null = null;
    if (maxUses.trim()) {
      parsedMaxUses = Number(maxUses.trim());
      if (!Number.isInteger(parsedMaxUses) || parsedMaxUses < 1 || parsedMaxUses > 1_000_000) {
        setError('Total uses must be a whole number between 1 and 1,000,000.');
        return;
      }
    }
    let parsedMaxPerCustomer: number | null = null;
    if (maxPerCustomer.trim()) {
      parsedMaxPerCustomer = Number(maxPerCustomer.trim());
      if (
        !Number.isInteger(parsedMaxPerCustomer) ||
        parsedMaxPerCustomer < 1 ||
        parsedMaxPerCustomer > 1000
      ) {
        setError('Uses per customer must be a whole number between 1 and 1000.');
        return;
      }
    }

    const fromIso = validFrom ? new Date(validFrom) : null;
    const untilIso = validUntil ? new Date(validUntil) : null;
    if (fromIso && Number.isNaN(fromIso.getTime())) {
      setError('“Valid from” date is invalid.');
      return;
    }
    if (untilIso && Number.isNaN(untilIso.getTime())) {
      setError('“Valid until” date is invalid.');
      return;
    }
    if (fromIso && untilIso && untilIso <= fromIso) {
      setError('“Valid until” must be after “Valid from”.');
      return;
    }

    const body = {
      code: upperCode,
      description: description.trim() || null,
      discountType,
      discountValue,
      maxDiscountPaise,
      minOrderPaise,
      maxUses: parsedMaxUses,
      maxUsesPerCustomer: parsedMaxPerCustomer,
      validFrom: fromIso ? fromIso.toISOString() : null,
      validUntil: untilIso ? untilIso.toISOString() : null,
      isActive,
      eventId: eventId || null,
    };

    setBusy(true);
    try {
      if (editing) {
        await api<PromoCode>(`/admin/promo-codes/${promo.id}`, {
          method: 'PATCH',
          body,
        });
      } else {
        await api<PromoCode>('/admin/promo-codes', { method: 'POST', body });
      }
      onSaved(upperCode, !editing);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save promo code.');
    } finally {
      setBusy(false);
    }
  };

  const eventItems = [
    ...events.map((ev) => ({ id: ev.id, title: ev.title })),
    ...(editing && promo.event && !events.some((e) => e.id === promo.eventId)
      ? [{ id: promo.eventId ?? '', title: promo.event.title }]
      : []),
  ];

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={editing ? `Edit promo code ${promo.code}` : 'New promo code'}
      description="Customers enter this code at checkout to unlock the discount."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error && <ErrorBanner message={error} />}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Code"
            htmlFor="promo-code"
            required
            hint="3–24 characters: letters, numbers, - or _. Stored uppercase."
          >
            <Input
              id="promo-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={24}
              placeholder="EARLYBIRD20"
              className="font-mono tracking-wider uppercase"
              autoFocus
              required
            />
          </Field>
          <Field label="Applies to" htmlFor="promo-event">
            <Select
              value={eventId || 'ALL'}
              onValueChange={(value) => setEventId(value === 'ALL' ? '' : value)}
            >
              <SelectTrigger
                id="promo-event"
                className="h-10 w-full sm:h-9"
              >
                <SelectValue placeholder="All events" />
              </SelectTrigger>
              <SelectContent position="popper" className="max-h-72">
                <SelectItem value="ALL">All events</SelectItem>
                {eventItems.map((ev) => (
                  <SelectItem key={ev.id} value={ev.id}>
                    {ev.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field
            label="Description (optional)"
            htmlFor="promo-desc"
            className="sm:col-span-2"
          >
            <Textarea
              id="promo-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={200}
              placeholder="e.g. 20% off for the first 100 bookings"
            />
          </Field>
          <Field label="Discount type" htmlFor="promo-type" required>
            <Select
              value={discountType}
              onValueChange={(value) => onTypeChange(value as DiscountType)}
            >
              <SelectTrigger
                id="promo-type"
                className="h-10 w-full sm:h-9"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value="PERCENT">Percentage off</SelectItem>
                <SelectItem value="FIXED">Flat amount off (₹)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field
            label={discountType === 'PERCENT' ? 'Percent off' : 'Amount off (₹)'}
            htmlFor="promo-value"
            required
            hint={
              discountType === 'PERCENT'
                ? 'Whole number between 1 and 100.'
                : 'Fixed rupees off the order total.'
            }
          >
            <Input
              id="promo-value"
              inputMode={discountType === 'PERCENT' ? 'numeric' : 'decimal'}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={discountType === 'PERCENT' ? '20' : '200'}
              required
            />
          </Field>
          {discountType === 'PERCENT' && (
            <Field
              label="Max discount cap (₹, optional)"
              htmlFor="promo-cap"
              hint="Caps how much a single booking can save."
            >
              <Input
                id="promo-cap"
                inputMode="decimal"
                value={maxDiscount}
                onChange={(e) => setMaxDiscount(e.target.value)}
                placeholder="500"
              />
            </Field>
          )}
          <Field
            label="Minimum order (₹, optional)"
            htmlFor="promo-min"
            hint="Booking total must reach this amount."
          >
            <Input
              id="promo-min"
              inputMode="decimal"
              value={minOrder}
              onChange={(e) => setMinOrder(e.target.value)}
              placeholder="1000"
            />
          </Field>
          <Field
            label="Total uses (optional)"
            htmlFor="promo-max-uses"
            hint="Leave empty for unlimited redemptions."
          >
            <Input
              id="promo-max-uses"
              type="number"
              min={1}
              step={1}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              placeholder="100"
            />
          </Field>
          <Field
            label="Uses per customer (optional)"
            htmlFor="promo-max-customer"
            hint="Leave empty for no per-customer cap."
          >
            <Input
              id="promo-max-customer"
              type="number"
              min={1}
              max={1000}
              step={1}
              value={maxPerCustomer}
              onChange={(e) => setMaxPerCustomer(e.target.value)}
              placeholder="1"
            />
          </Field>
          <Field label="Valid from (optional)" htmlFor="promo-from">
            <Input
              id="promo-from"
              type="datetime-local"
              value={validFrom}
              onChange={(e) => setValidFrom(e.target.value)}
            />
          </Field>
          <Field label="Valid until (optional)" htmlFor="promo-until">
            <Input
              id="promo-until"
              type="datetime-local"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
            />
          </Field>
        </div>

        <div className="flex items-start gap-3 rounded-xl bg-tile p-3.5">
          <Checkbox
            id="promo-active"
            checked={isActive}
            onCheckedChange={(checked) => setIsActive(checked === true)}
            className="mt-0.5 bg-card"
          />
          <div>
            <Label htmlFor="promo-active" className="cursor-pointer text-sm font-bold text-ink-950">
              Active
            </Label>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Customers can redeem this code while it’s active and within its validity window.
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
          <Button type="submit" loading={busy} className="w-full min-[440px]:w-auto">
            {editing ? 'Save promo code' : 'Create promo code'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
