import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  DoorOpen,
  MapPin,
  Mic2,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Tag,
  Ticket,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { CheckoutModal } from '../components/CheckoutModal';
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  PageLoader,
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
import { formatDate, formatDateTime, formatINR } from '../lib/format';
import type {
  BookingQuote,
  PublicEvent,
  PublicTicketCategory,
} from '../lib/types';
import { cn } from '@/lib/utils';

export function EventDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [qty, setQty] = useState<Record<string, number>>({});
  const [promoInput, setPromoInput] = useState('');
  const [referralInput, setReferralInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [appliedReferral, setAppliedReferral] = useState('');
  const [quote, setQuote] = useState<BookingQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setNotFound(false);
    fetch(`/api/events/${encodeURIComponent(slug)}`, { signal: controller.signal })
      .then(async (res) => {
        if (res.status === 404) {
          setNotFound(true);
          return null;
        }
        if (!res.ok) {
          const err = await res.json().catch(() => null);
          throw new Error(
            (err as { message?: string } | null)?.message ?? 'Could not load this event',
          );
        }
        return (await res.json()) as PublicEvent;
      })
      .then((data) => {
        if (data) setEvent(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if ((err as { name?: string }).name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Could not load this event');
        setLoading(false);
      });
    return () => controller.abort();
  }, [slug, reloadKey]);

  const selectedItems = useMemo(
    () =>
      Object.entries(qty)
        .filter(([, q]) => q > 0)
        .map(([categoryId, quantity]) => ({ categoryId, quantity })),
    [qty],
  );
  const itemsKey = selectedItems.map((i) => `${i.categoryId}:${i.quantity}`).join(',');

  // Re-price the selection (and validate applied codes) whenever it changes.
  useEffect(() => {
    if (!event || selectedItems.length === 0) {
      setQuote(null);
      setQuoteError(null);
      setQuoteLoading(false);
      return;
    }
    let cancelled = false;
    setQuoteLoading(true);
    setQuoteError(null);
    const timer = window.setTimeout(() => {
      api<BookingQuote>('/bookings/quote', {
        method: 'POST',
        body: {
          eventId: event.id,
          items: selectedItems,
          promoCode: appliedPromo || undefined,
          referralCode: appliedReferral || undefined,
        },
      })
        .then((res) => {
          if (cancelled) return;
          setQuote(res);
          setQuoteError(null);
          setQuoteLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setQuote(null);
          setQuoteError(
            err instanceof ApiError ? err.message : 'Could not price your selection',
          );
          setQuoteLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, event?.id, itemsKey, appliedPromo, appliedReferral]);

  const refreshEventSilently = () => {
    if (!slug) return;
    fetch(`/api/events/${encodeURIComponent(slug)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PublicEvent | null) => {
        if (data) setEvent(data);
      })
      .catch(() => undefined);
  };

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-5xl px-5 sm:px-6">
        <PageLoader label="Loading event…" />
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
        <EmptyState
          icon={Ticket}
          title="Event not found"
          text="This event may have been unpublished, renamed or is no longer on sale."
          action={
            <Button asChild variant="ink">
              <Link to="/">
                <ArrowLeft className="size-4" aria-hidden /> Browse all events
              </Link>
            </Button>
          }
        />
      </main>
    );
  }

  if (error || !event) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
        <ErrorBanner message={error ?? 'Could not load this event'} />
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw className="size-4" aria-hidden /> Try again
          </Button>
          <Button asChild variant="ghost">
            <Link to="/">
              <ArrowLeft className="size-4" aria-hidden /> Back to events
            </Link>
          </Button>
        </div>
      </main>
    );
  }

  const categoryById = new Map(event.ticketCategories.map((c) => [c.id, c]));
  const localSubtotal = selectedItems.reduce((sum, item) => {
    const cat = categoryById.get(item.categoryId);
    return sum + (cat ? cat.pricePaise * item.quantity : 0);
  }, 0);
  const passesSelected = selectedItems.reduce((sum, item) => sum + item.quantity, 0);
  const seatsSelected = selectedItems.reduce((sum, item) => {
    const cat = categoryById.get(item.categoryId);
    return sum + (cat ? cat.admitCount * item.quantity : 0);
  }, 0);
  const showingQuote = !!quote && !quoteLoading && !quoteError;
  const displaySubtotal = showingQuote ? quote.subtotalPaise : localSubtotal;
  const displayDiscount = showingQuote ? quote.discountPaise : 0;
  const displayTotal = showingQuote ? quote.totalPaise : localSubtotal;
  const canPay = passesSelected > 0 && showingQuote && !!quote && !authLoading;

  const setCategoryQty = (cat: PublicTicketCategory, next: number) => {
    const max = Math.min(cat.maxPerBooking, cat.remaining);
    const clamped = Math.max(0, Math.min(max, next));
    setQty((q) => ({ ...q, [cat.id]: clamped }));
  };

  const applyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    setPromoInput(code);
    setAppliedPromo(code);
  };
  const applyReferral = () => {
    const code = referralInput.trim().toUpperCase();
    setReferralInput(code);
    setAppliedReferral(code);
  };

  return (
    <main className="pb-28 lg:pb-20">
      {/* Hero */}
      <section className="relative overflow-hidden bg-ink-950 text-white">
        {event.bannerUrl ? (
          <>
            <img
              src={event.bannerUrl}
              alt={event.title}
              className="absolute inset-0 size-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/75 to-ink-950/35" />
          </>
        ) : (
          <>
            <div
              aria-hidden
              className="pointer-events-none absolute -top-44 left-1/2 h-[28rem] w-[48rem] -translate-x-1/2 rounded-full bg-spot-500/25 blur-[110px]"
            />
          </>
        )}

        <div className="relative mx-auto w-full max-w-5xl px-4 pt-5 pb-8 sm:px-6 sm:pt-9 sm:pb-14">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/75 transition hover:text-white"
          >
            <ArrowLeft className="size-4" aria-hidden /> All events
          </Link>

          {event.category && (
            <p className="mt-5 text-[11px] font-bold tracking-[0.18em] text-spot-300 uppercase sm:mt-8">
              {event.category}
            </p>
          )}

          <h1 className="mt-2.5 max-w-4xl text-[1.95rem] leading-[1.06] font-extrabold tracking-[-0.03em] text-balance sm:mt-3 sm:text-5xl lg:text-6xl">
            {event.title}
          </h1>
          {event.tagline && (
            <p className="mt-2.5 max-w-2xl line-clamp-2 text-[14px] leading-relaxed text-white/75 sm:mt-3.5 sm:line-clamp-none sm:text-lg">
              {event.tagline}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[13px] font-medium text-white/85 sm:mt-6 sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 shrink-0 text-spot-300" aria-hidden />
              {formatDateTime(event.startsAt)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4 shrink-0 text-spot-300" aria-hidden />
              {event.venueName}, {event.city}
            </span>
          </div>

          {/* Above-the-fold CTA on mobile & tablet */}
          <div className="mt-5 flex items-center gap-3 lg:hidden">
            <Button
              size="lg"
              className="h-11 w-full rounded-xl bg-spot-500 font-bold text-white shadow-lg shadow-spot-500/30 hover:bg-spot-400 sm:w-auto"
              onClick={() => {
                if (canPay) {
                  setCheckoutOpen(true);
                } else {
                  document.getElementById('passes')?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
            >
              <Ticket className="size-4" aria-hidden />
              {passesSelected > 0
                ? `Proceed to pay ${formatINR(displayTotal)}`
                : event.fromPricePaise !== null
                  ? `Book tickets · From ${formatINR(event.fromPricePaise)}`
                  : 'Choose your pass'}
            </Button>
          </div>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-10">
        {/* Ticket picker — first on mobile so passes are one tap from the hero. */}
        <aside id="passes" className="order-1 min-w-0 scroll-mt-20 lg:sticky lg:top-24 lg:order-2">
          <Card className="gap-0 overflow-hidden rounded-2xl border-border p-0 shadow-[0_18px_50px_-24px_rgba(18,10,36,0.28)]">
            <CardHeader className="gap-1.5 border-b border-white/[0.08] bg-ink-950 px-5 py-5 text-white">
              <CardTitle className="flex items-center gap-2 text-base font-bold tracking-tight">
                <span className="grid size-8 place-items-center rounded-lg bg-spot-500/25 text-spot-200">
                  <Ticket className="size-4" aria-hidden />
                </span>
                Choose your pass
              </CardTitle>
              <CardDescription className="text-xs leading-relaxed text-white/65">
                One QR pass per guest, valid for a single entry.
              </CardDescription>
            </CardHeader>

            <div className="divide-y divide-border">
              {event.ticketCategories.length === 0 && (
                <p className="px-5 py-6 text-sm leading-relaxed text-muted-foreground">
                  Ticket categories for this event are being finalised. Check back soon.
                </p>
              )}
              {event.ticketCategories.map((cat) => (
                <CategoryRow
                  key={cat.id}
                  category={cat}
                  qty={qty[cat.id] ?? 0}
                  onQty={(next) => setCategoryQty(cat, next)}
                />
              ))}
            </div>

            {event.ticketCategories.length > 0 && (
              <div className="space-y-3.5 border-t border-border px-5 py-4">
                {/* Promo code */}
                <div>
                  <div className="flex gap-2">
                    <div className="relative min-w-0 flex-1">
                      <Tag
                        className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
                        aria-hidden
                      />
                      <Input
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                        placeholder="Promo code"
                        aria-label="Promo code"
                        maxLength={24}
                        className="pl-8 font-mono text-xs tracking-wider uppercase"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-10 shrink-0 px-3.5 sm:h-9"
                      disabled={appliedPromo === promoInput.trim().toUpperCase()}
                      onClick={applyPromo}
                    >
                      Apply
                    </Button>
                  </div>
                  {appliedPromo && (
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 font-semibold',
                          quote?.promo?.code === appliedPromo
                            ? 'text-emerald-700'
                            : quoteError
                              ? 'text-rose-600'
                              : 'text-muted-foreground',
                        )}
                      >
                        Code {appliedPromo}
                        {quote?.promo?.code === appliedPromo
                          ? ` · −${formatINR(quote.promo.discountPaise)}`
                          : ''}
                      </span>
                      <button
                        type="button"
                        className="cursor-pointer font-semibold text-muted-foreground underline-offset-2 hover:text-ink-950 hover:underline"
                        onClick={() => {
                          setAppliedPromo('');
                          setPromoInput('');
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>

                {/* Referral code */}
                <div>
                  <div className="flex gap-2">
                    <Input
                      value={referralInput}
                      onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
                      placeholder="Referral code (optional)"
                      aria-label="Referral code"
                      maxLength={24}
                      className="font-mono text-xs tracking-wider uppercase"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-10 shrink-0 px-3.5 sm:h-9"
                      disabled={
                        !referralInput.trim() ||
                        appliedReferral === referralInput.trim().toUpperCase()
                      }
                      onClick={applyReferral}
                    >
                      Apply
                    </Button>
                  </div>
                  {appliedReferral && (
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 font-semibold',
                          quote?.referral?.code === appliedReferral
                            ? 'text-emerald-700'
                            : quoteError
                              ? 'text-rose-600'
                              : 'text-muted-foreground',
                        )}
                      >
                        Referral {appliedReferral}
                        {quote?.referral?.code === appliedReferral && quote.referral
                          ? ` · −${formatINR(quote.referral.discountPaise)}`
                          : ''}
                      </span>
                      <button
                        type="button"
                        className="cursor-pointer font-semibold text-muted-foreground underline-offset-2 hover:text-ink-950 hover:underline"
                        onClick={() => {
                          setAppliedReferral('');
                          setReferralInput('');
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>

                {quoteError && (
                  <p
                    role="alert"
                    className="rounded-lg bg-rose-500/10 px-3 py-2 text-[11px] leading-relaxed font-medium text-rose-700"
                  >
                    {quoteError}
                  </p>
                )}

                <div className="space-y-1.5 border-t border-border pt-3.5 text-[13px]">
                  <div className="flex justify-between text-muted-foreground">
                    <span>
                      Subtotal
                      {passesSelected > 0
                        ? ` · ${passesSelected} pass${passesSelected === 1 ? '' : 'es'} (${seatsSelected} guest${seatsSelected === 1 ? '' : 's'})`
                        : ''}
                    </span>
                    <span className="font-medium text-ink-900 tabular-nums">
                      {formatINR(displaySubtotal)}
                    </span>
                  </div>
                  {displayDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span className="font-semibold tabular-nums">
                        −{formatINR(displayDiscount)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between border-t border-border pt-2 text-base font-extrabold text-ink-950">
                    <span>Total</span>
                    <span className="tabular-nums">{formatINR(displayTotal)}</span>
                  </div>
                </div>
              </div>
            )}

            <CardFooter className="flex-col items-stretch gap-2.5 border-t border-border bg-muted/40 px-5 py-4">
              <>
                  <Button
                    size="lg"
                    className="w-full"
                    disabled={!canPay}
                    loading={quoteLoading}
                    onClick={() => setCheckoutOpen(true)}
                  >
                    <Ticket className="size-4" aria-hidden />
                    {passesSelected === 0
                      ? 'Select a pass to continue'
                      : quoteError
                        ? 'Fix the discount code to continue'
                        : `Proceed to pay ${formatINR(displayTotal)}`}
                  </Button>
                  <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                    {user
                      ? 'UPI, cards and netbanking via Razorpay.'
                      : 'No account needed — pay with UPI, cards or netbanking via Razorpay.'}
                  </p>
              </>
            </CardFooter>
          </Card>
        </aside>

        {/* Details */}
        <div className="order-2 min-w-0 space-y-8 lg:order-1">
          <section>
            <h2 className="text-xl font-extrabold tracking-tight text-ink-950">
              About this event
            </h2>
            <p className="mt-3 text-[15px] leading-[1.75] whitespace-pre-line text-ink-800/75">
              {event.description}
            </p>
          </section>

          {event.artists && event.artists.length > 0 && (
            <>
              <Separator />
              <section>
                <h2 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-ink-950">
                  <Mic2 className="size-5 text-spot-600" aria-hidden /> Line-up
                </h2>
                <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-card">
                  {event.artists.map((artist, i) => (
                    <li
                      key={`${artist.name}-${i}`}
                      className="flex items-center gap-3 px-4 py-3"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-cream-100 to-spot-200 text-xs font-extrabold text-ink-950">
                        {artist.name
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((p) => p[0]?.toUpperCase() ?? '')
                          .join('')}
                      </span>
                      <div className="min-w-0">
                        <span className="block truncate text-sm font-bold text-ink-950">
                          {artist.name}
                        </span>
                        {artist.role && (
                          <span className="block truncate text-xs text-muted-foreground">
                            {artist.role}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}

          <Separator />

          <section>
            <h2 className="text-xl font-extrabold tracking-tight text-ink-950">
              Venue &amp; timing
            </h2>
            <Card className="mt-4 gap-0 rounded-2xl border-border p-0 shadow-xs">
              <CardContent className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2 sm:p-6">
                <InfoRow
                  icon={<MapPin className="size-4" aria-hidden />}
                  label="Venue"
                  value={`${event.venueName}\n${event.venueAddress}, ${event.city}`}
                />
                <InfoRow
                  icon={<CalendarDays className="size-4" aria-hidden />}
                  label="Date"
                  value={formatDate(event.startsAt)}
                />
                <InfoRow
                  icon={<Clock3 className="size-4" aria-hidden />}
                  label="Show starts"
                  value={formatDateTime(event.startsAt)}
                />
                {event.doorsOpenAt ? (
                  <InfoRow
                    icon={<DoorOpen className="size-4" aria-hidden />}
                    label="Doors open"
                    value={formatDateTime(event.doorsOpenAt)}
                  />
                ) : (
                  <InfoRow
                    icon={<DoorOpen className="size-4" aria-hidden />}
                    label="Doors open"
                    value="30–60 minutes before showtime"
                  />
                )}
              </CardContent>
            </Card>
          </section>

          <div className="flex flex-col gap-3 rounded-2xl border border-spot-200/70 bg-spot-50/70 p-4 text-sm text-ink-800/75 min-[420px]:flex-row min-[420px]:items-start">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-spot-600" aria-hidden />
            <p className="leading-relaxed">
              Book with confidence. Payments are processed over encrypted connections, and
              every pass is checked against the gate scanner before entry.
            </p>
          </div>
        </div>
      </div>

      {quote && showingQuote && (
        <CheckoutModal
          open={checkoutOpen}
          onClose={() => {
            setCheckoutOpen(false);
            refreshEventSilently();
          }}
          onPaid={(bookingId, accessToken) => {
            setCheckoutOpen(false);
            if (user) {
              navigate(`/account/bookings/${bookingId}?paid=1`);
            } else if (accessToken) {
              navigate(`/bookings/${bookingId}?token=${encodeURIComponent(accessToken)}&paid=1`);
            } else {
              navigate(`/bookings/${bookingId}?paid=1`);
            }
          }}
          user={user}
          event={{ id: event.id, title: event.title, slug: event.slug }}
          items={selectedItems}
          quote={quote}
          promoCode={appliedPromo || null}
          referralCode={appliedReferral || null}
        />
      )}

      {/* Sticky mobile bottom action bar — CTA always within thumb reach */}
      {event.ticketCategories.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(24,16,40,0.08)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
            <div className="min-w-0">
              {passesSelected > 0 ? (
                <>
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {passesSelected} pass{passesSelected === 1 ? '' : 'es'} selected
                  </p>
                  <p className="text-lg leading-tight font-extrabold tracking-tight text-ink-950 tabular-nums">
                    {formatINR(displayTotal)}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-[11px] font-medium text-muted-foreground">Tickets from</p>
                  <p className="text-lg leading-tight font-extrabold tracking-tight text-ink-950 tabular-nums">
                    {event.fromPricePaise !== null ? formatINR(event.fromPricePaise) : '—'}
                  </p>
                </>
              )}
            </div>
            <Button
              size="lg"
              className="h-11 shrink-0 rounded-xl px-5 font-bold"
              loading={quoteLoading && passesSelected > 0}
              disabled={passesSelected > 0 && Boolean(quoteError)}
              onClick={() => {
                if (canPay) {
                  setCheckoutOpen(true);
                } else {
                  document.getElementById('passes')?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
            >
              <Ticket className="size-4" aria-hidden />
              {passesSelected > 0 ? 'Proceed to pay' : 'Select passes'}
            </Button>
          </div>
        </div>
      )}
    </main>
  );
}

function CategoryRow({
  category,
  qty,
  onQty,
}: {
  category: PublicTicketCategory;
  qty: number;
  onQty: (next: number) => void;
}) {
  const max = Math.min(category.maxPerBooking, category.remaining);
  const soldOut = category.isSoldOut || max <= 0;
  return (
    <div className="px-5 py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-ink-950">{category.name}</p>
            {category.isSoldOut ? (
              <Badge tone="danger">Sold out</Badge>
            ) : category.remaining <= 20 ? (
              <Badge tone="warning">Only {category.remaining} left</Badge>
            ) : null}
          </div>
          {category.description && (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {category.description}
            </p>
          )}
          <p className="mt-2 inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-muted-foreground">
            <Users className="size-3.5 shrink-0" aria-hidden />
            Admits {category.admitCount} · max {category.maxPerBooking} per booking
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-base font-extrabold tracking-tight text-ink-950 tabular-nums">
            {formatINR(category.pricePaise)}
          </p>
          <p
            className={cn(
              'mt-0.5 text-[11px] font-medium',
              category.isSoldOut ? 'text-rose-600' : 'text-emerald-600',
            )}
          >
            {category.isSoldOut ? 'Unavailable' : `${category.remaining} left`}
          </p>
        </div>
      </div>

      {!soldOut && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-[11px] font-medium text-muted-foreground">
            {qty > 0
              ? `${qty} pass${qty === 1 ? '' : 'es'} selected`
              : 'Add passes to your order'}
          </span>
          <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-white p-1">
            <button
              type="button"
              onClick={() => onQty(qty - 1)}
              disabled={qty <= 0}
              aria-label={`Remove one ${category.name} pass`}
              className="grid size-8 cursor-pointer place-items-center rounded-lg text-ink-800 transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Minus className="size-4" aria-hidden />
            </button>
            <span
              aria-live="polite"
              className="w-7 text-center text-sm font-bold text-ink-950 tabular-nums"
            >
              {qty}
            </span>
            <button
              type="button"
              onClick={() => onQty(qty + 1)}
              disabled={qty >= max}
              aria-label={`Add one ${category.name} pass`}
              className="grid size-8 cursor-pointer place-items-center rounded-lg text-ink-800 transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Plus className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-spot-100 text-spot-600">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-bold tracking-[0.16em] text-muted-foreground uppercase">
          {label}
        </p>
        <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-ink-900/85">
          {value}
        </p>
      </div>
    </div>
  );
}
