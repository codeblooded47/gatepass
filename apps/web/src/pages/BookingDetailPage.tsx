import {
  ArrowLeft,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock3,
  Download,
  MapPin,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Users,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import {
  BookingStatusBadge,
  TicketStatusBadge,
} from '../components/BookingBadges';
import { ConfirmDialog } from '../components/Modal';
import { TicketQr } from '../components/TicketQr';
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  PageLoader,
  SuccessBanner,
} from '../components/ui';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../components/ui/card';
import { Separator } from '../components/ui/separator';
import { ApiError, api, apiBlob } from '../lib/api';
import { formatDateTime, formatINR } from '../lib/format';
import type { BookingDetail, BookingTicket } from '../lib/types';

export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const justPaid = params.get('paid') === '1';
  const bookingToken = params.get('token') ?? undefined;
  const tokenHeaders = bookingToken ? { 'x-booking-token': bookingToken } : undefined;

  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api<BookingDetail>(`/bookings/${id}`, { headers: tokenHeaders })
      .then((res) => {
        if (cancelled) return;
        setBooking(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Could not load this booking');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const fresh = await api<BookingDetail>(`/bookings/${id}`, { headers: tokenHeaders });
      setBooking(fresh);
    } catch {
      // keep the current view; the next manual retry will reload
    }
  }, [id]);

  const downloadPdf = async () => {
    if (!booking) return;
    setPdfBusy(true);
    setActionError(null);
    try {
      const blob = await apiBlob(`/bookings/${booking.id}/tickets.pdf`, {
        headers: tokenHeaders,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const firstCode = booking.tickets[0]?.qrToken;
      const lastCode = booking.tickets[booking.tickets.length - 1]?.qrToken;
      a.download =
        booking.tickets.length === 1 && firstCode
          ? `spotlight-ticket-${firstCode}.pdf`
          : firstCode && lastCode
            ? `spotlight-tickets-${firstCode}-${lastCode}.pdf`
            : `spotlight-tickets-${booking.bookingCode}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not download the PDF');
    } finally {
      setPdfBusy(false);
    }
  };

  const confirmCancel = async () => {
    if (!booking) return;
    setCancelBusy(true);
    setActionError(null);
    try {
      const fresh = await api<BookingDetail>(`/bookings/${booking.id}/cancel`, {
        method: 'POST',
        headers: tokenHeaders,
      });
      setBooking(fresh);
      setCancelOpen(false);
      setNotice(
        fresh.status === 'REFUNDED'
          ? 'Your booking was cancelled and the refund has been initiated.'
          : 'Your booking was cancelled and the held seats were released.',
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not cancel this booking');
      setCancelOpen(false);
    } finally {
      setCancelBusy(false);
    }
  };

  if (loading && !booking) {
    return (
      <main className="mx-auto w-full max-w-5xl px-5 sm:px-6">
        <PageLoader label="Loading booking…" />
      </main>
    );
  }

  if (error || !booking) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 sm:py-20">
        <ErrorBanner message={error ?? 'Booking not found'} />
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw className="size-4" aria-hidden /> Try again
          </Button>
          <Button asChild variant="ghost">
            <Link to="/account/bookings">
              <ArrowLeft className="size-4" aria-hidden /> My bookings
            </Link>
          </Button>
        </div>
      </main>
    );
  }

  const activeTickets = booking.tickets.filter((t) => t.status === 'ACTIVE');
  const anyUsed = booking.tickets.some((t) => t.status === 'USED');
  const eventStarted = new Date(booking.event.startsAt).getTime() <= Date.now();
  const canCancelPending =
    Boolean(user) &&
    (booking.status === 'PENDING_PAYMENT' || booking.status === 'PAYMENT_FAILED');
  const canCancelConfirmed =
    Boolean(user) &&
    booking.status === 'CONFIRMED' &&
    !anyUsed &&
    !eventStarted;
  const isGuestCancelable =
    !user &&
    ((booking.status === 'CONFIRMED' && !anyUsed && !eventStarted) ||
      booking.status === 'PENDING_PAYMENT' ||
      booking.status === 'PAYMENT_FAILED');

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6 sm:py-10">
      <Link
        to={user ? '/account/bookings' : '/'}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition hover:text-ink-950"
      >
        <ArrowLeft className="size-4" aria-hidden /> {user ? 'My bookings' : 'All events'}
      </Link>

      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-bold tracking-[0.18em] text-spot-600 uppercase">
              Booking {booking.bookingCode}
            </p>
            <BookingStatusBadge status={booking.status} />
          </div>
          <h1 className="mt-1.5 text-[1.65rem] leading-tight font-extrabold tracking-tight text-ink-950 sm:text-3xl">
            {booking.event.title}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 shrink-0 text-spot-600" aria-hidden />
              {formatDateTime(booking.event.startsAt)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4 shrink-0 text-spot-600" aria-hidden />
              {booking.event.venueName}, {booking.event.city}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {booking.tickets.length > 0 &&
            (booking.status === 'CONFIRMED' || booking.status === 'REFUNDED') && (
              <Button variant="secondary" size="sm" loading={pdfBusy} onClick={() => void downloadPdf()}>
                <Download className="size-4" aria-hidden /> PDF tickets
              </Button>
            )}
          {(canCancelPending || canCancelConfirmed) && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setActionError(null);
                setCancelOpen(true);
              }}
            >
              <XCircle className="size-4" aria-hidden />
              {canCancelPending ? 'Cancel booking' : 'Cancel & refund'}
            </Button>
          )}
          {isGuestCancelable && (
            <Link
              to="/login"
              className="inline-flex h-8 items-center rounded-lg border border-border bg-white px-3 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              Sign in to manage / cancel
            </Link>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            aria-label="Refresh booking"
            title="Refresh"
            onClick={() => void refresh()}
          >
            <RefreshCw className="size-4" aria-hidden />
          </Button>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        {justPaid && booking.status === 'CONFIRMED' && (
          <SuccessBanner message="Payment successful — your QR tickets are ready. Show each pass at the gate." />
        )}
        {notice && <SuccessBanner message={notice} />}
        {actionError && <ErrorBanner message={actionError} />}
        {booking.status === 'PENDING_PAYMENT' && (
          <div className="flex flex-col gap-3 rounded-lg bg-amber-500/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-amber-800 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Payment is still pending. Your seats are held for 15 minutes — complete
              checkout to receive your tickets.
            </span>
            <Button asChild size="sm" className="w-fit shrink-0">
              <Link to={`/events/${booking.event.slug}`}>Back to event</Link>
            </Button>
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start">
        {/* Tickets */}
        <div className="min-w-0 space-y-5">
          {booking.tickets.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title={
                booking.status === 'REFUNDED'
                  ? 'Tickets refunded'
                  : booking.status === 'CANCELLED' || booking.status === 'EXPIRED'
                    ? 'No tickets were issued'
                    : 'Tickets will appear here once payment succeeds'
              }
              text={
                booking.status === 'REFUNDED'
                  ? 'This booking was refunded. The passes have been cancelled and the seats released.'
                  : 'Complete the payment to generate one unique QR pass per attendee.'
              }
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold tracking-tight text-ink-950">
                  Your tickets
                </h2>
                <p className="text-xs text-muted-foreground">
                  {activeTickets.length} of {booking.tickets.length} ready to scan
                </p>
              </div>
              {booking.status === 'REFUNDED' && (
                <div className="rounded-xl border border-border bg-muted/50 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                  These passes were refunded and are no longer valid for entry.
                </div>
              )}
              <div className="space-y-4">
                {booking.tickets.map((t) => (
                  <TicketCard key={t.id} ticket={t} booking={booking} />
                ))}
              </div>
            </>
          )}

          <div className="flex items-start gap-3 rounded-2xl border border-spot-200/70 bg-spot-50/70 p-4 text-xs leading-relaxed text-ink-800/75">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-spot-600" aria-hidden />
            <p>
              Every attendee has a unique QR pass that can be scanned only once at the
              gate. Screenshots are fine for entry, but a pass that has already been used
              will be rejected. Download the PDF tickets for offline access.
            </p>
          </div>
        </div>

        {/* Summary sidebar */}
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24">
          <Card className="gap-0 overflow-hidden rounded-2xl border-border p-0 shadow-sm">
            <CardHeader className="border-b border-border bg-muted/30 px-5 py-4">
              <CardTitle className="text-sm font-extrabold tracking-tight text-ink-950">
                Payment summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 px-5 py-4 text-sm">
              {booking.items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink-950">
                      {item.quantity} × {item.categoryName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Admits {item.admitCount} · {formatINR(item.unitPricePaise)} each
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold text-ink-900 tabular-nums">
                    {formatINR(item.lineTotalPaise)}
                  </span>
                </div>
              ))}
              <Separator />
              <div className="space-y-1.5 text-[13px]">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="font-medium text-ink-900 tabular-nums">
                    {formatINR(booking.subtotalPaise)}
                  </span>
                </div>
                {booking.discountPaise > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>
                      Discount
                      {booking.promoCode ? ` (${booking.promoCode})` : ''}
                    </span>
                    <span className="font-semibold tabular-nums">
                      −{formatINR(booking.discountPaise)}
                    </span>
                  </div>
                )}
                <div className="flex items-baseline justify-between border-t border-border pt-2.5 text-base font-extrabold text-ink-950">
                  <span>Total paid</span>
                  <span className="tabular-nums">{formatINR(booking.totalPaise)}</span>
                </div>
              </div>
            </CardContent>
            <CardFooter className="flex-col items-stretch gap-2 border-t border-border bg-muted/25 px-5 py-4 text-xs text-muted-foreground">
              <div className="flex justify-between gap-2">
                <span>Booked</span>
                <span className="text-right font-medium text-ink-900">
                  {formatDateTime(booking.createdAt)}
                </span>
              </div>
              {booking.paidAt && (
                <div className="flex justify-between gap-2">
                  <span>Paid</span>
                  <span className="text-right font-medium text-ink-900">
                    {formatDateTime(booking.paidAt)}
                  </span>
                </div>
              )}
              {booking.payments[0] && (
                <div className="flex justify-between gap-2">
                  <span>Payment</span>
                  <span className="text-right font-medium text-ink-900 capitalize">
                    {booking.payments[0].provider === 'FREE'
                      ? 'Free booking'
                      : booking.payments[0].method === 'test'
                        ? 'Test bypass'
                        : (booking.payments[0].method ?? 'Razorpay')}
                  </span>
                </div>
              )}
              {booking.tickets.length > 0 && (
                <div className="flex justify-between gap-2">
                  <span>Passes</span>
                  <span className="font-medium text-ink-900">
                    {booking.tickets.length} QR ticket{booking.tickets.length === 1 ? '' : 's'}
                  </span>
                </div>
              )}
            </CardFooter>
          </Card>

          {booking.refunds.length > 0 && (
            <Card className="gap-0 rounded-2xl border-border p-0 shadow-sm">
              <CardHeader className="px-5 py-4">
                <CardTitle className="text-sm font-extrabold tracking-tight text-ink-950">
                  Refunds
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 px-5 pb-5 text-xs">
                {booking.refunds.map((r) => (
                  <div key={r.id} className="rounded-xl bg-muted/50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink-950 tabular-nums">
                        {formatINR(r.amountPaise)}
                      </span>
                      <Badge tone={r.status === 'PROCESSED' ? 'success' : r.status === 'FAILED' ? 'danger' : 'warning'}>
                        {r.status.toLowerCase()}
                      </Badge>
                    </div>
                    {r.reason && <p className="mt-1.5 text-muted-foreground">{r.reason}</p>}
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {r.processedAt
                        ? `Processed ${formatDateTime(r.processedAt)}`
                        : `Requested ${formatDateTime(r.createdAt)}`}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <div className="rounded-2xl border border-border bg-white/70 p-4 text-xs leading-relaxed text-muted-foreground">
            <p className="font-semibold text-ink-900">Need help at the venue?</p>
            <p className="mt-1">
              Show your booking code{' '}
              <span className="font-mono font-semibold text-ink-900">
                {booking.bookingCode}
              </span>{' '}
              to any gate staff member.
            </p>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        title={
          canCancelPending
            ? 'Cancel this booking?'
            : 'Cancel booking and request a refund?'
        }
        message={
          canCancelPending
            ? 'The held seats will be released immediately. Any unfinished payment will be abandoned.'
            : `Your ${booking.tickets.length} ticket${booking.tickets.length === 1 ? '' : 's'} will be cancelled and ${formatINR(booking.totalPaise)} will be refunded to your original payment method. This cannot be undone.`
        }
        confirmLabel={canCancelPending ? 'Cancel booking' : 'Cancel & refund'}
        danger
        loading={cancelBusy}
        error={actionError}
        onConfirm={() => void confirmCancel()}
        onClose={() => {
          if (!cancelBusy) setCancelOpen(false);
        }}
      />
    </main>
  );
}

function TicketCard({
  ticket,
  booking,
}: {
  ticket: BookingTicket;
  booking: BookingDetail;
}) {
  const isActive = ticket.status === 'ACTIVE';
  return (
    <Card className="gap-0 overflow-hidden rounded-2xl border-border p-0 shadow-sm">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5">
        <div className="relative mx-auto shrink-0 sm:mx-0">
          <div className="rounded-2xl border border-border bg-white p-2 shadow-xs">
            <TicketQr
              token={ticket.qrUrl ?? ticket.qrToken}
              size={164}
              className={isActive ? undefined : 'opacity-35 grayscale'}
            />
          </div>
          {!isActive && (
            <span className="absolute inset-0 grid place-items-center">
              <span className="rounded-full bg-ink-950/85 px-3 py-1 text-[10px] font-bold tracking-wider text-white uppercase">
                {ticket.status === 'USED' ? 'Checked in' : ticket.status.toLowerCase()}
              </span>
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-base font-extrabold tracking-tight text-ink-950">
              {ticket.categoryName}
            </p>
            <TicketStatusBadge status={ticket.status} />
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <QrCode className="size-3.5" aria-hidden />
              Pass #{ticket.attendeeIndex}
            </span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-3.5" aria-hidden />
              Admits {ticket.admitCount}
            </span>
          </p>

          {ticket.scannedAt ? (
            <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-muted/60 px-2.5 py-1.5 text-[11px] leading-relaxed text-muted-foreground">
              <Camera className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>
                Scanned at {ticket.scannedGate ?? 'the gate'}
                {ticket.scannedBy ? ` by ${ticket.scannedBy}` : ''} on{' '}
                {formatDateTime(ticket.scannedAt)}
              </span>
            </p>
          ) : isActive ? (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
              <CheckCircle2 className="size-3.5" aria-hidden /> Valid for one entry — show
              this QR at the gate
            </p>
          ) : null}

          <div className="mt-3 rounded-lg bg-muted/50 px-2.5 py-2">
            <p className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
              <Clock3 className="size-3" aria-hidden /> Manual pass code
            </p>
            <p className="mt-1 font-mono text-[10px] leading-relaxed break-all text-ink-800 select-all">
              {ticket.qrToken}
            </p>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {booking.event.venueName} · {booking.event.venueAddress}, {booking.event.city}
          </p>
        </div>
      </div>
    </Card>
  );
}
