import {
  ArrowRight,
  CalendarDays,
  Check,
  Copy,
  Gift,
  MapPin,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { BookingStatusBadge } from '../components/BookingBadges';
import {
  Button,
  EmptyState,
  ErrorBanner,
  ListSkeleton,
} from '../components/ui';
import { Card, CardContent } from '../components/ui/card';
import { ApiError, api } from '../lib/api';
import { formatDateTime, formatINR } from '../lib/format';
import type { BookingSummary, ReferralInfo } from '../lib/types';

export function BookingsPage() {
  const [bookings, setBookings] = useState<BookingSummary[] | null>(null);
  const [referral, setReferral] = useState<ReferralInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      api<BookingSummary[]>('/bookings/mine'),
      api<ReferralInfo>('/referrals/me').catch(() => null),
    ])
      .then(([list, ref]) => {
        if (cancelled) return;
        setBookings(list);
        setReferral(ref);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Could not load your bookings');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const copyCode = async () => {
    if (!referral) return;
    try {
      await navigator.clipboard.writeText(referral.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard permissions may be blocked — the code is still selectable.
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-[0.18em] text-spot-600 uppercase">
            My account
          </p>
          <h1 className="mt-1.5 text-[1.7rem] leading-tight font-extrabold tracking-tight text-ink-950 sm:text-3xl">
            My bookings
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Your passes, QR tickets and payment history in one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary" size="sm">
            <Link to="/account">
              <ShieldCheck className="size-4" aria-hidden /> Account &amp; security
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/">
              Browse events <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        </div>
      </div>

      {error && (
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <ErrorBanner message={error} />
          <Button variant="secondary" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </Button>
        </div>
      )}

      {referral && (
        <Card className="relative mt-6 gap-0 overflow-hidden rounded-2xl border-0 bg-ink-950 p-0 text-white shadow-lg shadow-ink-950/15">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-20 -right-16 size-64 rounded-full bg-spot-500/35 blur-3xl"
          />
          <div aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-40" />
          <CardContent className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-spot-400/20 text-spot-200">
                <Gift className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold tracking-[0.18em] text-spot-300 uppercase">
                  Invite friends
                </p>
                <p className="mt-1 text-[15px] font-bold">
                  Give {referral.rewardPercent}% off — share your referral code
                </p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-white/50">
                  Friends enter this code at checkout to unlock {referral.rewardPercent}% off
                  their first booking. You’ve referred{' '}
                  <span className="font-semibold text-white/80">
                    {referral.usesCount} booking{referral.usesCount === 1 ? '' : 's'}
                  </span>{' '}
                  so far.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <code className="rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5 font-mono text-sm font-bold tracking-wider text-cream-100 select-all">
                {referral.code}
              </code>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void copyCode()}
                className="h-10 border border-white/15 text-white hover:bg-white/10 hover:text-white"
                aria-label="Copy referral code"
              >
                {copied ? (
                  <>
                    <Check className="size-4" aria-hidden /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-4" aria-hidden /> Copy
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <section className="mt-7">
        {loading && !bookings ? (
          <ListSkeleton rows={3} />
        ) : bookings && bookings.length === 0 ? (
          <EmptyState
            icon={Ticket}
            title="No bookings yet"
            text="When you book a show, your QR tickets and payment details will appear here."
            action={
              <Button asChild>
                <Link to="/">
                  Find an event <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
            }
          />
        ) : bookings ? (
          <div className={`space-y-3.5 ${loading ? 'opacity-60' : ''}`}>
            {bookings.map((b) => (
              <Link
                key={b.id}
                to={`/account/bookings/${b.id}`}
                className="block rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
              >
                <Card className="surface-card gap-0 rounded-2xl p-0 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-ink-950/[0.08]">
                  <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <BookingStatusBadge status={b.status} />
                        <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                          {b.bookingCode}
                        </span>
                      </div>
                      <h2 className="mt-2 text-base leading-snug font-extrabold tracking-tight text-ink-950">
                        {b.event.title}
                      </h2>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays className="size-3.5 shrink-0 text-spot-600" aria-hidden />
                          {formatDateTime(b.event.startsAt)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="size-3.5 shrink-0 text-spot-600" aria-hidden />
                          {b.event.venueName}, {b.event.city}
                        </span>
                      </p>
                      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-800/75">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="size-3.5 text-muted-foreground" aria-hidden />
                          {b.items
                            .map((i) => `${i.quantity} × ${i.categoryName}`)
                            .join(' · ')}
                        </span>
                        {b.ticketsCount > 0 && (
                          <span>
                            {b.ticketsCount} QR pass{b.ticketsCount === 1 ? '' : 'es'}
                            {b.ticketsUsed > 0 ? ` · ${b.ticketsUsed} scanned` : ''}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center justify-between gap-4 border-t border-ink-900/[0.07] pt-3 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                      <div className="text-left sm:text-right">
                        <p className="text-base font-extrabold tracking-tight text-ink-950 tabular-nums">
                          {formatINR(b.totalPaise)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Booked {formatDateTime(b.createdAt)}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-spot-700">
                        View tickets <ArrowRight className="size-3.5" aria-hidden />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        ) : null}
      </section>
    </main>
  );
}
