import {
  Banknote,
  Bell,
  CalendarDays,
  Camera,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  RotateCcw,
  Ticket,
  UserRound,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { MarkPaidModal } from '../../components/AdminBookingModals';
import {
  BookingStatusBadge,
  TicketStatusBadge,
} from '../../components/BookingBadges';
import { ConfirmDialog } from '../../components/Modal';
import {
  Badge,
  Button,
  ErrorBanner,
  PageLoader,
  SuccessBanner,
} from '../../components/ui';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Separator } from '../../components/ui/separator';
import { PageHeader } from '../../layouts/AdminLayout';
import { ApiError, api, apiBlob } from '../../lib/api';
import { formatDateTime, formatINR } from '../../lib/format';
import type { BookingDetail } from '../../lib/types';

export function AdminBookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [markPaidOpen, setMarkPaidOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedNotifId, setCopiedNotifId] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api<BookingDetail>(`/admin/bookings/${id}`)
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

  const reload = useCallback(async () => {
    if (!id) return;
    try {
      const fresh = await api<BookingDetail>(`/admin/bookings/${id}`);
      setBooking(fresh);
    } catch {
      // keep the current data; a manual retry reloads the page
    }
  }, [id]);

  const downloadPdf = async () => {
    if (!booking) return;
    setPdfBusy(true);
    setActionError(null);
    try {
      const blob = await apiBlob(`/bookings/${booking.id}/tickets.pdf`);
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

  const confirmRefund = async () => {
    if (!booking) return;
    setRefundBusy(true);
    setRefundError(null);
    try {
      const fresh = await api<BookingDetail>(`/admin/bookings/${booking.id}/refund`, {
        method: 'POST',
        body: { reason: 'Refunded by admin' },
      });
      setBooking(fresh);
      setRefundOpen(false);
      setNotice(
        `Refund of ${formatINR(fresh.refunds[0]?.amountPaise ?? booking.totalPaise)} processed for ${fresh.bookingCode}.`,
      );
    } catch (err) {
      setRefundError(err instanceof ApiError ? err.message : 'Could not process the refund');
    } finally {
      setRefundBusy(false);
    }
  };

  if (loading && !booking) {
    return (
      <>
        <PageHeader
          eyebrow="Bookings"
          title="Loading booking…"
          backTo={{ to: '/admin/bookings', label: 'Back to bookings' }}
        />
        <PageLoader label="Loading booking…" />
      </>
    );
  }

  if (error || !booking) {
    return (
      <>
        <PageHeader
          eyebrow="Bookings"
          title="Booking unavailable"
          backTo={{ to: '/admin/bookings', label: 'Back to bookings' }}
        />
        <div className="space-y-4">
          <ErrorBanner message={error ?? 'Booking not found'} />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
              <RefreshCw className="size-4" aria-hidden /> Try again
            </Button>
            <Button asChild variant="secondary">
              <Link to="/admin/bookings">Back to bookings</Link>
            </Button>
          </div>
        </div>
      </>
    );
  }

  const anyUsed = booking.tickets.some((t) => t.status === 'USED');
  const canRefund = booking.status === 'CONFIRMED' && !anyUsed;
  const canMarkPaid = booking.status === 'PENDING_PAYMENT';
  const directBookingUrl = booking.accessToken
    ? `${window.location.origin}/bookings/${booking.id}?token=${encodeURIComponent(booking.accessToken)}`
    : null;

  const copyBookingUrl = async () => {
    if (!directBookingUrl) return;
    await navigator.clipboard.writeText(directBookingUrl);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2000);
  };

  const formatWhatsAppMessage = (fallbackBody: string): string => {
    if (!directBookingUrl) return fallbackBody;
    const codes = booking.tickets.map((t) => t.qrToken);
    const passText =
      codes.length === 1
        ? `1 QR pass (${codes[0]})`
        : codes.length > 1
          ? `${codes.length} QR passes (${codes.join(', ')})`
          : `${booking.tickets.length} QR passes`;
    const isConfirmed = booking.status === 'CONFIRMED';
    return [
      isConfirmed
        ? '*Your Spotlight tickets are confirmed!* 🎟️'
        : `*Spotlight Booking Update — ${booking.bookingCode}*`,
      '',
      `Hi *${booking.customer.name}*,`,
      isConfirmed
        ? `Your booking *${booking.bookingCode}* for *${booking.event.title}* is confirmed.`
        : `Here are the details for booking *${booking.bookingCode}* (*${booking.event.title}*).`,
      '',
      `📅 *Date:* ${formatDateTime(booking.event.startsAt)}`,
      `📍 *Venue:* ${booking.event.venueName}, ${booking.event.city}`,
      ...(codes.length > 0 ? [`🎫 *Passes:* ${passText}`] : []),
      '',
      '*View & download your QR pass:*',
      directBookingUrl,
      '',
      '_Show each QR code once at the gate._',
      '*Spotlight Production*',
    ].join('\n');
  };

  const copyWhatsAppText = async (notifId: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedNotifId(notifId);
    window.setTimeout(() => setCopiedNotifId(null), 2000);
  };

  return (
    <>
      <PageHeader
        eyebrow="Bookings"
        title={booking.bookingCode}
        badges={<BookingStatusBadge status={booking.status} />}
        description={
          <>
            <span className="font-medium text-foreground/80">{booking.event.title}</span> ·{' '}
            {formatDateTime(booking.event.startsAt)} · Booked {formatDateTime(booking.createdAt)}
          </>
        }
        backTo={{ to: '/admin/bookings', label: 'Back to bookings' }}
        actions={
          <>
            {canMarkPaid && (
              <Button onClick={() => setMarkPaidOpen(true)}>
                <Banknote className="size-4" aria-hidden /> Mark as paid
              </Button>
            )}
            {directBookingUrl && (
              <Button variant="outline" onClick={() => void copyBookingUrl()}>
                {copiedUrl ? (
                  <Check className="size-4 text-emerald-600" aria-hidden />
                ) : (
                  <Copy className="size-4" aria-hidden />
                )}
                {copiedUrl ? 'Copied link' : 'Copy link'}
              </Button>
            )}
            {booking.tickets.length > 0 && (
              <Button variant="outline" loading={pdfBusy} onClick={() => void downloadPdf()}>
                <Download className="size-4" aria-hidden /> Tickets PDF
              </Button>
            )}
            {canRefund && (
              <Button
                variant="danger"
                onClick={() => {
                  setRefundError(null);
                  setRefundOpen(true);
                }}
              >
                <RotateCcw className="size-4" aria-hidden /> Refund booking
              </Button>
            )}
            <Button variant="outline" size="icon" onClick={() => void reload()} aria-label="Refresh booking" title="Refresh">
              <RefreshCw className="size-4" aria-hidden />
            </Button>
          </>
        }
      />

      <MarkPaidModal
        open={markPaidOpen}
        bookingId={booking.id}
        bookingCode={booking.bookingCode}
        totalPaise={booking.totalPaise}
        onClose={() => setMarkPaidOpen(false)}
        onMarkedPaid={(fresh) => {
          setBooking(fresh);
          setNotice(
            `Booking ${fresh.bookingCode} marked as paid — ${fresh.tickets.length} QR pass${fresh.tickets.length === 1 ? '' : 'es'} issued.`,
          );
        }}
      />

      <div className="space-y-4">
        {notice && <SuccessBanner message={notice} />}
        {actionError && <ErrorBanner message={actionError} />}
        {directBookingUrl && (
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                Direct booking URL
              </p>
              <p className="mt-0.5 truncate font-mono text-xs text-foreground select-all">
                {directBookingUrl}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void copyBookingUrl()}
              >
                {copiedUrl ? (
                  <Check className="size-3.5 text-emerald-600" aria-hidden />
                ) : (
                  <Copy className="size-3.5" aria-hidden />
                )}
                {copiedUrl ? 'Copied' : 'Copy'}
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={directBookingUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-3.5" aria-hidden /> Open
                </a>
              </Button>
            </div>
          </div>
        )}
        {booking.status === 'CONFIRMED' && anyUsed && (
          <div className="rounded-lg bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
            Some tickets have already been scanned at the gate, so this booking can no
            longer be refunded.
          </div>
        )}

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:items-start">
          <div className="min-w-0 space-y-4">
            {/* Tickets */}
            <Card className="gap-0 rounded-xl p-0">
              <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 py-3">
                <CardTitle className="flex items-center gap-2 text-sm font-bold tracking-tight text-foreground">
                  <span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary">
                    <Ticket className="size-3.5" aria-hidden />
                  </span>
                  Tickets &amp; passes
                </CardTitle>
                <span className="text-[11px] text-muted-foreground">
                  {booking.tickets.length} pass{booking.tickets.length === 1 ? '' : 'es'}
                </span>
              </CardHeader>
              {booking.tickets.length === 0 ? (
                <p className="px-4 pb-4 text-xs leading-relaxed text-muted-foreground">
                  No tickets have been issued for this booking yet.
                </p>
              ) : (
                <ul className="px-2 pb-2">
                  {booking.tickets.map((t) => (
                    <li
                      key={t.id}
                      className="flex flex-col gap-2 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-tile sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground">
                          {t.categoryName}{' '}
                          <span className="font-normal text-muted-foreground">
                            · Pass #{t.attendeeIndex} · admits {t.admitCount}
                          </span>
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] break-all text-muted-foreground select-all">
                          {t.qrToken}
                        </p>
                        {t.scannedAt && (
                          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <Camera className="size-3" aria-hidden />
                            Scanned at {t.scannedGate ?? 'gate'}
                            {t.scannedBy ? ` by ${t.scannedBy}` : ''} ·{' '}
                            {formatDateTime(t.scannedAt)}
                          </p>
                        )}
                      </div>
                      <TicketStatusBadge status={t.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Payments & refunds */}
            <Card className="gap-0 rounded-xl p-0">
              <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 py-3">
                <CardTitle className="flex items-center gap-2 text-sm font-bold tracking-tight text-foreground">
                  <span className="grid size-7 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600">
                    <CreditCard className="size-3.5" aria-hidden />
                  </span>
                  Payments &amp; refunds
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 px-4 pb-4">
                {booking.payments.map((p) => (
                  <div key={p.id} className="rounded-xl bg-tile p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground tabular-nums">
                        {formatINR(p.amountPaise)}{' '}
                        <span className="font-normal text-muted-foreground">
                          · {p.provider === 'FREE' ? 'Free booking' : p.provider}
                        </span>
                      </span>
                      <Badge
                        tone={
                          p.status === 'SUCCESS'
                            ? 'success'
                            : p.status === 'REFUNDED'
                              ? 'info'
                              : p.status === 'FAILED'
                                ? 'danger'
                                : 'warning'
                        }
                      >
                        {p.status.toLowerCase()}
                      </Badge>
                    </div>
                    <div className="mt-2 grid gap-1 text-[11px] text-muted-foreground sm:grid-cols-2">
                      <span>Method: {p.method ?? '—'}</span>
                      <span>Payment ID: <span className="font-mono break-all">{p.providerPaymentId ?? '—'}</span></span>
                      <span>Order ID: <span className="font-mono break-all">{p.providerOrderId ?? '—'}</span></span>
                      <span>Created: {formatDateTime(p.createdAt)}</span>
                      {p.verifiedAt && <span>Verified: {formatDateTime(p.verifiedAt)}</span>}
                      {p.failureReason && <span className="text-rose-600">Reason: {p.failureReason}</span>}
                    </div>
                  </div>
                ))}
                {booking.refunds.map((r) => (
                  <div key={r.id} className="rounded-xl bg-tile p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground tabular-nums">
                        Refund {formatINR(r.amountPaise)}
                      </span>
                      <Badge
                        tone={
                          r.status === 'PROCESSED'
                            ? 'success'
                            : r.status === 'FAILED'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {r.status.toLowerCase()}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {r.reason ?? 'No reason provided'} ·{' '}
                      {r.processedAt
                        ? `Processed ${formatDateTime(r.processedAt)}`
                        : `Requested ${formatDateTime(r.createdAt)}`}
                    </p>
                    {r.providerRefundId && (
                      <p className="mt-1 font-mono text-[10px] break-all text-muted-foreground">
                        {r.providerRefundId}
                      </p>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Notifications */}
            <Card className="gap-0 rounded-xl p-0">
              <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 py-3">
                <CardTitle className="flex items-center gap-2 text-sm font-bold tracking-tight text-foreground">
                  <span className="grid size-7 place-items-center rounded-lg bg-sky-500/10 text-sky-600">
                    <Bell className="size-3.5" aria-hidden />
                  </span>
                  Notification outbox
                </CardTitle>
                <span className="text-[11px] text-muted-foreground">
                  {booking.notifications.length} message{booking.notifications.length === 1 ? '' : 's'}
                </span>
              </CardHeader>
              {booking.notifications.length === 0 ? (
                <p className="px-4 pb-4 text-xs text-muted-foreground">
                  No notifications have been queued for this booking.
                </p>
              ) : (
                <ul className="px-2 pb-2">
                  {booking.notifications.map((n) => (
                    <li key={n.id} className="rounded-lg px-2.5 py-2.5 hover:bg-tile">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={n.channel === 'EMAIL' ? 'info' : 'success'}>
                            {n.channel === 'EMAIL' ? (
                              <Mail className="size-3" aria-hidden />
                            ) : (
                              <Phone className="size-3" aria-hidden />
                            )}
                            {n.channel}
                          </Badge>
                          <span className="text-[11px] font-medium text-foreground/80">
                            {n.recipient}
                          </span>
                        </div>
                        <Badge tone={n.status === 'SENT' ? 'success' : n.status === 'FAILED' ? 'danger' : 'warning'}>
                          {n.status.toLowerCase()}
                        </Badge>
                      </div>
                      {n.subject && (
                        <p className="mt-1.5 text-xs font-semibold text-foreground">{n.subject}</p>
                      )}
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                        {n.body}
                      </p>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {n.sentAt ? `Sent ${formatDateTime(n.sentAt)}` : `Queued ${formatDateTime(n.createdAt)}`}
                      </p>
                      {n.channel === 'WHATSAPP' && (() => {
                        const waText = formatWhatsAppMessage(n.body);
                        const digits = n.recipient.replace(/\D/g, '');
                        const waHref = `https://wa.me/${digits}?text=${encodeURIComponent(waText)}`;
                        return (
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void copyWhatsAppText(n.id, waText)}
                            >
                              {copiedNotifId === n.id ? (
                                <Check className="size-3.5 text-emerald-600" aria-hidden />
                              ) : (
                                <Copy className="size-3.5" aria-hidden />
                              )}
                              {copiedNotifId === n.id ? 'Copied' : 'Copy text'}
                            </Button>
                            <Button asChild variant="outline" size="sm">
                              <a href={waHref} target="_blank" rel="noreferrer">
                                <MessageCircle className="size-3.5 text-emerald-600" aria-hidden />
                                Share on WhatsApp
                              </a>
                            </Button>
                          </div>
                        );
                      })()}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* Sidebar */}
          <div className="min-w-0 space-y-4">
            <Card className="gap-0 rounded-xl p-0">
              <CardHeader className="px-4 py-3">
                <CardTitle className="text-sm font-bold tracking-tight text-foreground">
                  Order summary
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 px-4 pb-4 text-xs">
                {booking.items.map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">
                        {item.quantity} × {item.categoryName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Admits {item.admitCount} · {formatINR(item.unitPricePaise)} each
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold text-foreground tabular-nums">
                      {formatINR(item.lineTotalPaise)}
                    </span>
                  </div>
                ))}
                <Separator />
                <div className="space-y-1.5">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatINR(booking.subtotalPaise)}</span>
                  </div>
                  {booking.discountPaise > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span className="font-semibold tabular-nums">
                        −{formatINR(booking.discountPaise)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-black/[0.06] pt-2 text-sm font-bold text-foreground">
                    <span>Total</span>
                    <span className="tabular-nums">{formatINR(booking.totalPaise)}</span>
                  </div>
                  {booking.promoCode && (
                    <p className="text-[11px] text-muted-foreground">
                      Promo code: <span className="font-mono font-semibold">{booking.promoCode}</span>
                    </p>
                  )}
                  {booking.referralCode && (
                    <p className="text-[11px] text-muted-foreground">
                      Referral code: <span className="font-mono font-semibold">{booking.referralCode}</span>
                    </p>
                  )}
                  {booking.notes && (
                    <p className="text-[11px] text-muted-foreground">Notes: {booking.notes}</p>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="gap-0 rounded-xl p-0">
              <CardHeader className="px-4 py-3">
                <CardTitle className="text-sm font-bold tracking-tight text-foreground">
                  Customer
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 px-4 pb-4 text-xs">
                <p className="flex items-center gap-2 font-semibold text-foreground">
                  <UserRound className="size-3.5 text-muted-foreground" aria-hidden />
                  {booking.customer.name}
                </p>
                <p className="flex items-center gap-2 break-all text-muted-foreground">
                  <Mail className="size-3.5 shrink-0" aria-hidden />
                  {booking.customer.email}
                </p>
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="size-3.5 shrink-0" aria-hidden />
                  {booking.customer.phone}
                </p>
              </CardContent>
            </Card>

            <Card className="gap-0 rounded-xl p-0">
              <CardHeader className="px-4 py-3">
                <CardTitle className="text-sm font-bold tracking-tight text-foreground">
                  Event
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 px-4 pb-4 text-xs">
                <Link
                  to={`/admin/events/${booking.event.id}`}
                  className="block font-semibold text-foreground hover:text-spot-700"
                >
                  {booking.event.title}
                </Link>
                <p className="flex items-start gap-2 text-muted-foreground">
                  <CalendarDays className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {formatDateTime(booking.event.startsAt)}
                </p>
                <p className="flex items-start gap-2 text-muted-foreground">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <span>
                    {booking.event.venueName}, {booking.event.venueAddress},{' '}
                    {booking.event.city}
                  </span>
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={refundOpen}
        title={`Refund ${booking.bookingCode}?`}
        message={`${formatINR(booking.totalPaise)} will be refunded to the customer's original payment method and all ${booking.tickets.length} ticket${booking.tickets.length === 1 ? '' : 's'} will be cancelled. This cannot be undone.`}
        confirmLabel="Refund booking"
        danger
        loading={refundBusy}
        error={refundError}
        onConfirm={() => void confirmRefund()}
        onClose={() => {
          if (!refundBusy) setRefundOpen(false);
        }}
      />
    </>
  );
}
