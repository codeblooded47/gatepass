import {
  ArrowRight,
  CalendarDays,
  Clock3,
  CreditCard,
  MapPin,
  QrCode,
  Search,
  SearchX,
  ShieldCheck,
  Ticket,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Badge, Button, EmptyState, ErrorBanner, cx } from '../components/ui';
import { buttonVariants } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';
import { parseApiError } from '../lib/api';
import { formatDate, formatINR, formatTimeOnly } from '../lib/format';
import type { Paginated, PublicEvent } from '../lib/types';

function dateParts(iso: string): { day: string; month: string; weekday: string } {
  const d = new Date(iso);
  return {
    day: new Intl.DateTimeFormat('en-IN', { day: '2-digit' }).format(d),
    month: new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(d).toUpperCase(),
    weekday: new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(d),
  };
}

export function EventsHomePage() {
  const [params, setParams] = useSearchParams();
  const initialQuery = params.get('q') ?? '';
  const [input, setInput] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [data, setData] = useState<Paginated<PublicEvent> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const t = window.setTimeout(() => {
      const nextQuery = input.trim();
      setQuery(nextQuery);
      const next = new URLSearchParams(params);
      if (nextQuery) next.set('q', nextQuery);
      else next.delete('q');
      setParams(next, { replace: true });
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ limit: '24' });
    if (query) qs.set('search', query);
    fetch(`/api/events?${qs.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw await parseApiError(res);
        return (await res.json()) as Paginated<PublicEvent>;
      })
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if ((err as { name?: string }).name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Could not load events');
        setLoading(false);
      });
    return () => controller.abort();
  }, [query, reloadKey]);

  const applySearch = (value: string) => {
    const nextQuery = value.trim();
    setInput(value);
    setQuery(nextQuery);
    const next = new URLSearchParams(params);
    if (nextQuery) next.set('q', nextQuery);
    else next.delete('q');
    setParams(next, { replace: true });
  };

  const featured =
    !query && data && data.items.length > 0
      ? data.items.find((e) => e.isFeatured) ?? data.items[0]
      : undefined;
  const listed = featured
    ? (data?.items ?? []).filter((e) => e.id !== featured.id)
    : (data?.items ?? []);

  return (
    <main className="overflow-x-clip">
      {/* Above-the-fold Hero — action button always visible on mobile & desktop */}
      <section className="relative overflow-hidden bg-ink-950 text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-44 left-1/2 h-[28rem] w-[52rem] -translate-x-1/2 rounded-full bg-spot-500/25 blur-[110px]"
        />

        <div className="relative mx-auto w-full max-w-6xl px-4 pt-6 pb-8 sm:px-6 sm:pt-12 sm:pb-14 lg:py-16">
          {featured ? (
            <div className="grid items-center gap-6 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
              {/* Mobile shows artwork compactly above details or beside on desktop */}
              <div className="order-2 min-w-0 lg:order-1">
                <p className="text-[11px] font-bold tracking-[0.18em] text-spot-300 uppercase">
                  {featured.category ?? 'Featured Event'}
                </p>

                <h1 className="mt-3.5 text-[2rem] leading-[1.06] font-extrabold tracking-[-0.03em] text-balance sm:mt-4 sm:text-5xl lg:text-[3.5rem]">
                  {featured.title}
                </h1>

                {featured.tagline && (
                  <p className="mt-2.5 max-w-xl line-clamp-2 text-[14px] leading-relaxed text-white/70 sm:mt-3.5 sm:line-clamp-3 sm:text-[16px]">
                    {featured.tagline}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] font-medium text-white/80 sm:mt-5 sm:text-sm">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="size-4 shrink-0 text-spot-300" aria-hidden />
                    {formatDate(featured.startsAt)} · {formatTimeOnly(featured.startsAt)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-4 shrink-0 text-spot-300" aria-hidden />
                    {featured.venueName}, {featured.city}
                  </span>
                </div>

                {/* Primary CTA — right in view without scrolling */}
                <div className="mt-5 flex flex-col gap-3 sm:mt-7 sm:flex-row sm:items-center sm:gap-4">
                  <Link
                    to={`/events/${featured.slug}`}
                    className={cx(
                      buttonVariants({ size: 'lg' }),
                      'group h-12 w-full rounded-xl bg-spot-500 px-6 text-[15px] font-bold text-white shadow-lg shadow-spot-500/30 transition hover:bg-spot-400 sm:w-auto sm:px-7',
                    )}
                  >
                    <Ticket className="size-4" aria-hidden />
                    {featured.fromPricePaise !== null
                      ? `Book tickets · From ${formatINR(featured.fromPricePaise)}`
                      : 'View event details'}
                    <ArrowRight
                      className="size-4 transition group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </Link>
                  <span className="text-center text-xs font-medium text-white/65 sm:text-left">
                    No account required · Instant QR pass
                  </span>
                </div>
              </div>

              {/* Hero Artwork Card */}
              <Link
                to={`/events/${featured.slug}`}
                className="group order-1 block overflow-hidden rounded-2xl border border-white/10 shadow-2xl shadow-black/40 lg:order-2"
              >
                <EventArtwork
                  event={featured}
                  className="aspect-[16/9] w-full transition duration-500 group-hover:scale-[1.02] lg:aspect-[4/3]"
                />
              </Link>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl py-6 text-center sm:py-10">
              <p className="text-[11px] font-bold tracking-[0.18em] text-spot-300 uppercase">
                Live music · Comedy · Culture
              </p>
              <h1 className="mt-3 text-[2.1rem] leading-[1.05] font-extrabold tracking-[-0.03em] text-balance sm:text-5xl">
                Upcoming events
              </h1>
              <p className="mx-auto mt-3 max-w-xl text-[14.5px] leading-relaxed text-white/70 sm:text-base">
                Browse shows and book Solo, Couple, Group, or VIP passes online.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Search + More Events */}
      <section className="relative z-10 mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <form
          className="mb-8 flex items-center gap-2 rounded-2xl border border-border bg-card p-1.5 shadow-sm transition focus-within:border-spot-400 focus-within:ring-[3px] focus-within:ring-spot-500/15 sm:mb-10 sm:p-2"
          onSubmit={(e) => {
            e.preventDefault();
            applySearch(input);
          }}
          role="search"
        >
          <Search className="ml-2.5 size-4 shrink-0 text-muted-foreground sm:size-5" aria-hidden />
          <input
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search events, cities, venues…"
            aria-label="Search events"
            maxLength={80}
            className="h-10 min-w-0 flex-1 bg-transparent px-1 text-[14px] text-foreground outline-none placeholder:text-muted-foreground sm:text-[15px] [&::-webkit-search-cancel-button]:hidden"
          />
          {input && (
            <button
              type="button"
              onClick={() => applySearch('')}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
          <Button type="submit" size="sm" className="h-10 shrink-0 rounded-xl px-4 sm:px-5">
            Search
          </Button>
        </form>

        {error && (
          <div className="mb-8 rounded-2xl border border-rose-200 bg-card p-4 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-4">
            <ErrorBanner message={error} />
            <Button
              variant="secondary"
              size="sm"
              className="mt-3 shrink-0 sm:mt-0"
              onClick={() => setReloadKey((k) => k + 1)}
            >
              Try again
            </Button>
          </div>
        )}

        {loading && !data && <EventsSkeleton />}

        {!loading && data && data.items.length === 0 && (
          <EmptyState
            icon={SearchX}
            title={query ? `No events match “${query}”` : 'No upcoming events yet'}
            text={
              query
                ? 'Try a different city, venue or event name — or clear the search to see everything on sale.'
                : 'New shows are being announced soon. Check back shortly.'
            }
            action={
              query ? (
                <Button variant="secondary" onClick={() => applySearch('')}>
                  <X className="size-4" aria-hidden /> Clear search
                </Button>
              ) : undefined
            }
          />
        )}

        {data && listed.length > 0 && (
          <section aria-labelledby="events-heading" className={cx(loading && 'opacity-60 transition-opacity')}>
            <SectionHeading
              id="events-heading"
              eyebrow={query ? 'Search results' : 'More upcoming'}
              title={query ? `Events matching “${query}”` : 'Also on stage'}
              meta={`${listed.length} event${listed.length === 1 ? '' : 's'}`}
            />
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {listed.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          </section>
        )}

        {/* Compact 3-step booking summary */}
        <section
          aria-label="How booking works"
          className="mt-10 grid gap-6 border-t border-border pt-8 sm:mt-14 sm:grid-cols-3 sm:gap-8"
        >
          <FeatureTile
            icon={Ticket}
            title="1. Pick your passes"
            text="Live availability across Solo, Couple, Group, and VIP tiers."
          />
          <FeatureTile
            icon={CreditCard}
            title="2. Pay with Razorpay"
            text="UPI, cards, or netbanking in a single checkout."
          />
          <FeatureTile
            icon={QrCode}
            title="3. Scan at the gate"
            text="One unique QR pass per attendee, valid for a single entry."
          />
        </section>
      </section>
    </main>
  );
}

function FeatureTile({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof Ticket;
  title: string;
  text: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-spot-50 text-spot-600 dark:bg-spot-500/15 dark:text-spot-300">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <h3 className="text-sm font-bold text-ink-950">{title}</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
          {text}
        </p>
      </div>
    </div>
  );
}

function SectionHeading({
  id,
  eyebrow,
  title,
  meta,
}: {
  id?: string;
  eyebrow: string;
  title: string;
  meta?: string;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4 sm:mb-6">
      <div className="min-w-0">
        <p className="text-[11px] font-bold tracking-[0.18em] text-spot-600 uppercase">
          {eyebrow}
        </p>
        <h2
          id={id}
          className="mt-1 text-xl font-extrabold tracking-tight text-ink-950 sm:text-2xl"
        >
          {title}
        </h2>
      </div>
      {meta && (
        <span className="shrink-0 text-xs font-medium text-muted-foreground">
          {meta}
        </span>
      )}
    </div>
  );
}

function EventArtwork({
  event,
  className,
}: {
  event: PublicEvent;
  className?: string;
}) {
  if (event.bannerUrl) {
    return (
      <div className={cx('relative overflow-hidden bg-ink-900', className)}>
        <img src={event.bannerUrl} alt={event.title} className="size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950/60 via-transparent to-transparent" />
      </div>
    );
  }

  const { day, month, weekday } = dateParts(event.startsAt);
  return (
    <div
      className={cx(
        'relative isolate overflow-hidden bg-gradient-to-br from-ink-950 via-[#2a1550] to-spot-700 text-white',
        className,
      )}
    >
      <div
        aria-hidden
        className="absolute -top-16 -right-12 size-56 rounded-full bg-spot-400/30 blur-3xl"
      />

      <div className="relative flex size-full flex-col justify-between p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <Badge tone="neutral" className="border-white/15 bg-white/10 text-[10px] tracking-[0.14em] text-spot-100 uppercase">
            <ShieldCheck className="size-3 text-spot-300" aria-hidden />
            {event.category ?? 'Live Event'}
          </Badge>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="rounded-2xl border border-white/15 bg-white/[0.1] px-3.5 py-2.5 shadow-xl shadow-black/25 backdrop-blur-md sm:px-4 sm:py-3">
            <p className="text-[9px] font-bold tracking-[0.2em] text-spot-200 uppercase sm:text-[10px]">
              {weekday}
            </p>
            <p className="mt-0.5 text-4xl leading-none font-extrabold tracking-tight text-cream-100 sm:text-5xl">
              {day}
            </p>
            <p className="mt-1 text-[10px] font-bold tracking-[0.24em] text-white/75 uppercase sm:text-[11px]">
              {month}
            </p>
          </div>
          <div className="min-w-0 text-right">
            <p className="truncate text-xs font-bold text-white/90 sm:text-sm">{event.venueName}</p>
            <p className="mt-0.5 text-[11px] text-white/60 sm:text-xs">{event.city}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function PriceTag({ paise }: { paise: number | null }) {
  if (paise === null) {
    return <span className="text-sm font-medium text-muted-foreground">Sold out</span>;
  }
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">From</span>
      <span className="text-lg font-extrabold tracking-tight text-ink-950 tabular-nums sm:text-xl">
        {formatINR(paise)}
      </span>
    </span>
  );
}

function EventCard({ event }: { event: PublicEvent }) {
  return (
    <Link
      to={`/events/${event.slug}`}
      className="group block h-full rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-offset-2"
    >
      <Card className="surface-card h-full gap-0 overflow-hidden rounded-2xl p-0 transition duration-300 group-hover:-translate-y-0.5 group-hover:shadow-xl group-hover:shadow-ink-950/[0.08]">
        <EventArtwork event={event} className="aspect-[16/9] w-full" />
        <CardContent className="flex flex-1 flex-col p-4 sm:p-5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-spot-600">
            <CalendarDays className="size-3.5" aria-hidden />
            {formatDate(event.startsAt)}
          </p>
          <h3 className="mt-1.5 text-base leading-snug font-bold tracking-tight text-ink-950 transition group-hover:text-spot-700 sm:text-lg">
            {event.title}
          </h3>
          {event.tagline && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {event.tagline}
            </p>
          )}
          <p className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground sm:text-sm">
            <MapPin className="size-3.5 shrink-0 text-ink-900/35" aria-hidden />
            <span className="truncate">
              {event.venueName} · {event.city}
            </span>
          </p>
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3.5">
            <PriceTag paise={event.fromPricePaise} />
            <span className="inline-flex items-center gap-1 text-xs font-bold text-ink-950 transition group-hover:text-spot-600 sm:text-sm">
              Book now
              <ArrowRight className="size-4" aria-hidden />
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function EventsSkeleton() {
  return (
    <div aria-hidden>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((n) => (
          <div key={n} className="overflow-hidden rounded-2xl border border-border bg-card">
            <Skeleton className="aspect-[16/9] rounded-none" />
            <div className="space-y-2.5 p-4">
              <Skeleton className="h-3.5 w-24 rounded-full" />
              <Skeleton className="h-5 w-4/5 rounded-md" />
              <Skeleton className="h-4 w-2/3 rounded-md" />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-6 flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Clock3 className="size-3.5" aria-hidden /> Loading events…
      </div>
    </div>
  );
}
