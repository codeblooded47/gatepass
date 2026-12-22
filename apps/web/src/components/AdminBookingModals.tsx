import { Banknote, CheckCircle2, Minus, Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from './Modal';
import { Button, ErrorBanner, Field, Input, Spinner, Textarea } from './ui';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { ApiError, api } from '../lib/api';
import { formatINR } from '../lib/format';
import type { AdminEventListItem, BookingDetail } from '../lib/types';

export type OfflinePaymentMode =
  | 'CASH'
  | 'UPI'
  | 'BANK_TRANSFER'
  | 'CARD'
  | 'OTHER';

export const PAYMENT_MODE_OPTIONS: Array<{
  value: OfflinePaymentMode;
  label: string;
}> = [
  { value: 'CASH', label: 'Cash collected' },
  { value: 'UPI', label: 'UPI (offline)' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  { value: 'CARD', label: 'Card / POS' },
  { value: 'OTHER', label: 'Other / manual' },
];

interface AdminEventCategory {
  id: string;
  name: string;
  pricePaise: number;
  admitCount: number;
  capacity: number;
  soldCount: number;
  isActive: boolean;
}

interface AdminEventDetail {
  id: string;
  title: string;
  ticketCategories: AdminEventCategory[];
}

export function MarkPaidModal({
  open,
  bookingId,
  bookingCode,
  totalPaise,
  onClose,
  onMarkedPaid,
}: {
  open: boolean;
  bookingId: string;
  bookingCode: string;
  totalPaise: number;
  onClose: () => void;
  onMarkedPaid: (booking: BookingDetail) => void;
}) {
  const [paymentMode, setPaymentMode] = useState<OfflinePaymentMode>('CASH');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPaymentMode('CASH');
      setReference('');
      setError(null);
    }
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const fresh = await api<BookingDetail>(
        `/admin/bookings/${bookingId}/mark-paid`,
        {
          method: 'POST',
          body: {
            paymentMode,
            paymentReference: reference.trim() || undefined,
          },
        },
      );
      onMarkedPaid(fresh);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not mark booking as paid.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title="Mark booking as paid"
      description={`Confirm ${bookingCode} (${formatINR(totalPaise)}) and issue its QR passes immediately.`}
    >
      <form onSubmit={submit} className="space-y-4">
        {error && <ErrorBanner message={error} />}

        <Field label="Payment mode">
          <Select
            value={paymentMode}
            onValueChange={(v) => setPaymentMode(v as OfflinePaymentMode)}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {PAYMENT_MODE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Reference / note (optional)">
          <Input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g. Cash collected by Asim / UPI ref #1234"
            maxLength={120}
          />
        </Field>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? (
              <Spinner className="size-4" />
            ) : (
              <CheckCircle2 className="size-4" aria-hidden />
            )}
            Confirm paid
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function AdminCreateBookingModal({
  open,
  events,
  onClose,
  onCreated,
}: {
  open: boolean;
  events: AdminEventListItem[];
  onClose: () => void;
  onCreated: (booking: BookingDetail) => void;
}) {
  const [eventId, setEventId] = useState('');
  const [categories, setCategories] = useState<AdminEventCategory[]>([]);
  const [loadingEvent, setLoadingEvent] = useState(false);
  const [qty, setQty] = useState<Record<string, number>>({});

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [notes, setNotes] = useState('');

  const [markAsPaid, setMarkAsPaid] = useState(true);
  const [paymentMode, setPaymentMode] = useState<OfflinePaymentMode>('CASH');
  const [paymentReference, setPaymentReference] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setQty({});
    if (!eventId && events.length > 0) {
      setEventId(events[0].id);
    }
  }, [open, events, eventId]);

  useEffect(() => {
    if (!open || !eventId) return;
    let cancelled = false;
    setLoadingEvent(true);
    setCategories([]);
    setQty({});
    api<AdminEventDetail>(`/admin/events/${eventId}`)
      .then((res) => {
        if (cancelled) return;
        setCategories(res.ticketCategories.filter((c) => c.isActive));
        setLoadingEvent(false);
      })
      .catch(() => {
        if (cancelled) return;
        setCategories([]);
        setLoadingEvent(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, eventId]);

  const items = Object.entries(qty)
    .filter(([, q]) => q > 0)
    .map(([categoryId, quantity]) => ({ categoryId, quantity }));

  const subtotalPaise = items.reduce((sum, item) => {
    const cat = categories.find((c) => c.id === item.categoryId);
    return sum + (cat ? cat.pricePaise * item.quantity : 0);
  }, 0);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!eventId) {
      setError('Select an event.');
      return;
    }
    if (items.length === 0) {
      setError('Select at least one pass.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await api<BookingDetail>('/admin/bookings', {
        method: 'POST',
        body: {
          eventId,
          items,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim(),
          promoCode: promoCode.trim().toUpperCase() || undefined,
          notes: notes.trim() || undefined,
          markAsPaid,
          paymentMode,
          paymentReference: paymentReference.trim() || undefined,
        },
      });
      setCustomerName('');
      setCustomerEmail('');
      setCustomerPhone('');
      setPromoCode('');
      setNotes('');
      setPaymentReference('');
      setQty({});
      onCreated(created);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not create booking.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title="Create manual booking"
      description="Create a walk-in or offline booking and optionally mark it paid immediately."
    >
      <form onSubmit={submit} className="max-h-[72dvh] space-y-4 overflow-y-auto pr-1">
        {error && <ErrorBanner message={error} />}

        <Field label="Event">
          <Select value={eventId} onValueChange={setEventId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Choose an event" />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-64">
              {events.map((ev) => (
                <SelectItem key={ev.id} value={ev.id}>
                  {ev.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">Passes</p>
          {loadingEvent ? (
            <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
              <Spinner className="size-4" /> Loading categories…
            </div>
          ) : categories.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No active ticket categories for this event.
            </p>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {categories.map((cat) => {
                const remaining = Math.max(0, cat.capacity - cat.soldCount);
                const count = qty[cat.id] ?? 0;
                return (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">
                        {cat.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatINR(cat.pricePaise)} · Admits {cat.admitCount} ·{' '}
                        {remaining} left
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        disabled={count <= 0}
                        onClick={() =>
                          setQty((prev) => ({
                            ...prev,
                            [cat.id]: Math.max(0, count - 1),
                          }))
                        }
                        aria-label={`Remove ${cat.name}`}
                      >
                        <Minus className="size-3.5" aria-hidden />
                      </Button>
                      <span className="w-6 text-center font-mono text-sm font-bold tabular-nums">
                        {count}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        disabled={count >= remaining}
                        onClick={() =>
                          setQty((prev) => ({
                            ...prev,
                            [cat.id]: Math.min(remaining, count + 1),
                          }))
                        }
                        aria-label={`Add ${cat.name}`}
                      >
                        <Plus className="size-3.5" aria-hidden />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Customer name">
            <Input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Full name"
              required
            />
          </Field>
          <Field label="Phone number">
            <Input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="+919876543210"
              required
            />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Email address">
            <Input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="guest@example.com"
              required
            />
          </Field>
          <Field label="Promo code (optional)">
            <Input
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder="PROMO"
              className="font-mono uppercase"
            />
          </Field>
        </div>

        <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-3">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-foreground">
            <input
              type="checkbox"
              checked={markAsPaid}
              onChange={(e) => setMarkAsPaid(e.target.checked)}
              className="size-4 accent-primary"
            />
            Mark as paid &amp; issue QR passes immediately
          </label>

          {markAsPaid && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Payment mode">
                <Select
                  value={paymentMode}
                  onValueChange={(v) => setPaymentMode(v as OfflinePaymentMode)}
                >
                  <SelectTrigger className="w-full bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {PAYMENT_MODE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Reference (optional)">
                <Input
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="Receipt / UPI ref"
                  maxLength={120}
                />
              </Field>
            </div>
          )}
        </div>

        <Field label="Notes (optional)">
          <Textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Internal note about this booking"
            maxLength={500}
          />
        </Field>

        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
          <div className="text-sm font-bold text-foreground tabular-nums">
            Subtotal: {formatINR(subtotalPaise)}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || items.length === 0}>
              {busy ? (
                <Spinner className="size-4" />
              ) : (
                <Banknote className="size-4" aria-hidden />
              )}
              {markAsPaid ? 'Create & mark paid' : 'Create pending'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
