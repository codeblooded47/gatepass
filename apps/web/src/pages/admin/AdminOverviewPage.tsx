import {
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  Plus,
  Radio,
  Receipt,
  RefreshCw,
  Ticket,
  TicketPercent,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { BookingStatusBadge } from '../../components/BookingBadges';
import { Badge, Button, ErrorBanner } from '../../components/ui';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Skeleton } from '../../components/ui/skeleton';
import { PageHeader } from '../../layouts/AdminLayout';
import { ApiError, api } from '../../lib/api';
import { formatDateTime, formatINR } from '../../lib/format';
import type { AdminDashboardData } from '../../lib/types';
import { EventStatusBadge } from './shared';

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

function actionTone(action: string): Tone {
  if (
    action.includes('failed') ||
    action.includes('locked') ||
    action.includes('reuse_detected') ||
    action.includes('deleted')
  ) {
    return 'danger';
  }
  if (action.includes('deactivated') || action.includes('unassigned')) return 'warning';
  if (action.startsWith('auth.login') || action === 'auth.register') return 'info';
  if (action.includes('published') || action.includes('created') || action.includes('assigned') || action.includes('confirmed')) {
    return 'success';
  }
  return 'neutral';
}

function MetricCard({
  label,
  value,
  helper,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  helper: string;
  icon: LucideIcon;
  tone: string;
}) {
  return (
    <Card className="min-w-0 gap-0 rounded-xl p-0">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
              {label}
            </p>
            <p className="mt-1.5 truncate text-2xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
              {value}
            </p>
          </div>
          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}>
            <Icon size={15} aria-hidden />
          </div>
        </div>
        <p className="mt-2.5 truncate text-[10px] font-medium text-muted-foreground">{helper}</p>
      </CardContent>
    </Card>
  );
}

const QUICK_ACTIONS: Array<{
  label: string;
  hint: string;
  to: string;
  icon: LucideIcon;
}> = [
  { label: 'Create an event', hint: 'Draft a new show', to: '/admin/events/new', icon: CalendarPlus },
  { label: 'Bookings', hint: 'Orders, tickets & refunds', to: '/admin/bookings', icon: Receipt },
  { label: 'Live check-in', hint: 'Gate scans in real time', to: '/admin/live', icon: Radio },
  { label: 'Finance & reports', hint: 'Revenue & refunds', to: '/admin/finance', icon: Wallet },
];

export function AdminOverviewPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api<AdminDashboardData>('/admin/dashboard')
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Could not load the overview');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const ticketsSold = data ? data.tickets.active + data.tickets.used : 0;

  return (
    <>
      <PageHeader
        eyebrow="Dashboard"
        title="Overview"
        description="Monitor revenue, bookings, check-ins and recent activity across every event."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => setReloadKey((k) => k + 1)}
              loading={loading}
            >
              <RefreshCw className="size-4" aria-hidden /> Refresh
            </Button>
            <Button onClick={() => navigate('/admin/events/new')}>
              <Plus className="size-4" aria-hidden /> New event
            </Button>
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      {!data && !error ? (
        <OverviewSkeleton />
      ) : data ? (
        <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          {/* Metric cards */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <MetricCard
              label="Net revenue"
              value={formatINR(data.revenue.confirmedRevenuePaise)}
              helper={`${data.bookings.confirmed} confirmed · ${formatINR(data.revenue.refundedPaise)} refunded`}
              icon={Wallet}
              tone="bg-emerald-500/10 text-emerald-600"
            />
            <MetricCard
              label="Tickets sold"
              value={String(ticketsSold)}
              helper={`${data.tickets.used} checked in · ${data.tickets.checkInPercent}%`}
              icon={Ticket}
              tone="bg-primary/10 text-primary"
            />
            <MetricCard
              label="Bookings"
              value={String(data.bookings.confirmed)}
              helper={`${data.bookings.pending} pending · ${data.bookings.total} total`}
              icon={Receipt}
              tone="bg-sky-500/10 text-sky-600"
            />
            <MetricCard
              label="Events"
              value={String(data.events.total)}
              helper={`${data.events.published} published · ${data.events.draft} draft`}
              icon={CalendarDays}
              tone="bg-amber-500/10 text-amber-600"
            />
          </div>

          {/* Analytics charts */}
          <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-3">
            <BookingStatusChart bookings={data.bookings} />
            <RevenueBreakdownChart revenue={data.revenue} tickets={data.tickets} />
            <EventPerformanceChart events={data.events.upcoming} />
          </div>

          <div className="mt-4 grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4">
              {/* Upcoming events */}
              <Card className="min-w-0 gap-0 rounded-xl p-0">
                <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <CardTitle className="text-sm font-bold tracking-tight text-foreground">
                      Events
                    </CardTitle>
                    <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                      Upcoming and recently created shows
                    </p>
                  </div>
                  <Button asChild variant="secondary" size="sm">
                    <Link to="/admin/events">
                      View all <ChevronRight className="size-3.5" aria-hidden />
                    </Link>
                  </Button>
                </CardHeader>
                {data.events.upcoming.length === 0 ? (
                  <div className="mx-4 mb-4 flex flex-col items-center rounded-xl bg-tile px-4 py-8 text-center">
                    <span className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
                      <CalendarPlus className="size-5" aria-hidden />
                    </span>
                    <p className="mt-3 text-xs font-semibold text-foreground">No events yet</p>
                    <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-muted-foreground">
                      Create your first event, add ticket categories and gates, then publish it.
                    </p>
                    <Button size="sm" className="mt-3.5" onClick={() => navigate('/admin/events/new')}>
                      <Plus className="size-3.5" aria-hidden /> Create event
                    </Button>
                  </div>
                ) : (
                  <ul className="px-1.5 pb-1.5">
                    {data.events.upcoming.map((event) => (
                      <li key={event.id}>
                        <Link
                          to={`/admin/events/${event.id}`}
                          className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-tile"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-foreground">
                              {event.title}
                            </p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                <CalendarDays className="size-3" aria-hidden />
                                {formatDateTime(event.startsAt)}
                              </span>
                              <span className="hidden sm:inline" aria-hidden>
                                ·
                              </span>
                              <span className="hidden truncate sm:inline">
                                {event.venueName}, {event.city}
                              </span>
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <div className="hidden text-right sm:block">
                              <p className="text-[11px] font-semibold text-foreground">
                                {event.ticketsCount} tickets
                              </p>
                              <p className="text-[10px] text-muted-foreground">
                                {event.bookingsCount} bookings
                              </p>
                            </div>
                            <EventStatusBadge status={event.status} />
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {/* Recent bookings */}
              <Card className="min-w-0 gap-0 rounded-xl p-0">
                <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <CardTitle className="text-sm font-bold tracking-tight text-foreground">
                      Recent bookings
                    </CardTitle>
                    <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                      Latest customer orders across all events
                    </p>
                  </div>
                  <Button asChild variant="secondary" size="sm">
                    <Link to="/admin/bookings">
                      View all <ChevronRight className="size-3.5" aria-hidden />
                    </Link>
                  </Button>
                </CardHeader>
                {data.recentBookings.length === 0 ? (
                  <p className="px-4 pb-4 text-[11px] leading-relaxed text-muted-foreground">
                    No bookings yet. They will appear here as soon as customers check out.
                  </p>
                ) : (
                  <ul className="px-1.5 pb-1.5">
                    {data.recentBookings.map((b) => (
                      <li key={b.id}>
                        <Link
                          to={`/admin/bookings/${b.id}`}
                          className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-tile"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-foreground">
                              {b.customerName}{' '}
                              <span className="font-mono text-[10px] font-normal text-muted-foreground">
                                · {b.bookingCode}
                              </span>
                            </p>
                            <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                              {b.eventTitle} · {b.ticketsCount} ticket
                              {b.ticketsCount === 1 ? '' : 's'} · {formatDateTime(b.createdAt)}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-[11px] font-bold text-foreground tabular-nums">
                              {formatINR(b.totalPaise)}
                            </span>
                            <BookingStatusBadge status={b.status} />
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            <div className="min-w-0 space-y-4">
              {/* Quick actions */}
              <Card className="min-w-0 gap-0 rounded-xl p-0">
                <CardHeader className="px-4 py-3">
                  <CardTitle className="text-sm font-bold tracking-tight text-foreground">
                    Quick actions
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2 px-3 pb-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                  {QUICK_ACTIONS.map((action) => (
                    <Link
                      key={action.to}
                      to={action.to}
                      className="flex items-center justify-between gap-2 rounded-xl bg-tile px-3 py-2.5 text-left transition-colors hover:bg-[#ececec]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-card text-spot-600 shadow-hairline">
                          <action.icon className="size-3.5" aria-hidden />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[11px] font-semibold text-foreground">
                            {action.label}
                          </span>
                          <span className="block truncate text-[10px] text-muted-foreground">
                            {action.hint}
                          </span>
                        </span>
                      </span>
                      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  ))}
                </CardContent>
              </Card>

              {/* Recent activity */}
              <Card className="min-w-0 gap-0 rounded-xl p-0">
                <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <CardTitle className="text-sm font-bold tracking-tight text-foreground">
                      Recent activity
                    </CardTitle>
                    <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                      Latest admin and staff actions
                    </p>
                  </div>
                  <Button asChild variant="secondary" size="sm">
                    <Link to="/admin/activity">
                      View all <ChevronRight className="size-3.5" aria-hidden />
                    </Link>
                  </Button>
                </CardHeader>
                {data.recentActivity.length === 0 ? (
                  <p className="px-4 pb-4 text-[11px] leading-relaxed text-muted-foreground">
                    No activity recorded yet. Sign-ins and admin changes will show up here.
                  </p>
                ) : (
                  <ul className="px-2 pb-2">
                    {data.recentActivity.map((log) => (
                      <li
                        key={log.id}
                        className="flex items-start justify-between gap-3 rounded-lg px-2 py-2"
                      >
                        <div className="min-w-0">
                          <Badge tone={actionTone(log.action)} className="font-mono">
                            {log.action}
                          </Badge>
                          <p className="mt-1 truncate text-[11px] font-medium text-foreground/80">
                            {log.actor ? log.actor.name : 'Unauthenticated'}
                            {log.actor ? (
                              <span className="font-normal text-muted-foreground">
                                {' '}
                                · {log.actor.role}
                              </span>
                            ) : null}
                          </p>
                        </div>
                        <span className="shrink-0 pt-0.5 text-[10px] whitespace-nowrap text-muted-foreground">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <div className="flex items-center gap-2 rounded-xl bg-tile px-3.5 py-3 text-[11px] text-muted-foreground">
                <TicketPercent className="size-3.5 shrink-0 text-spot-600" aria-hidden />
                {data.promos.active} active promo code{data.promos.active === 1 ? '' : 's'} ·{' '}
                {data.promos.redemptions} redemption{data.promos.redemptions === 1 ? '' : 's'} ·{' '}
                {data.staff.active} active staff
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function OverviewSkeleton() {
  return (
    <div aria-hidden>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl bg-card p-4 shadow-hairline">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-2.5 w-16" />
                <Skeleton className="h-7 w-12" />
              </div>
              <Skeleton className="size-8 rounded-lg" />
            </div>
            <Skeleton className="mt-3 h-2.5 w-24" />
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="space-y-3 rounded-xl bg-card p-4 shadow-hairline">
          <Skeleton className="h-4 w-24" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between gap-3 py-1.5">
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-2/5" />
                <Skeleton className="h-2.5 w-3/5" />
              </div>
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
          ))}
        </div>
        <div className="space-y-4">
          <div className="grid gap-2 rounded-xl bg-card p-4 shadow-hairline sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 rounded-xl" />
            ))}
          </div>
          <div className="space-y-3 rounded-xl bg-card p-4 shadow-hairline">
            <Skeleton className="h-4 w-28" />
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function BookingStatusChart({ bookings }: { bookings: AdminDashboardData['bookings'] }) {
  const segments = [
    { label: 'Confirmed', value: bookings.confirmed, color: '#10b981' },
    { label: 'Pending', value: bookings.pending, color: '#f59e0b' },
    { label: 'Refunded', value: bookings.refunded, color: '#6366f1' },
    { label: 'Cancelled', value: bookings.cancelled, color: '#f43f5e' },
    { label: 'Expired', value: bookings.expired, color: '#94a3b8' },
  ];
  const total = Math.max(
    1,
    segments.reduce((s, x) => s + x.value, 0),
  );
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <Card className="min-w-0 gap-0 rounded-xl p-0">
      <CardHeader className="px-4 pt-4 pb-2">
        <CardTitle className="text-sm font-bold tracking-tight text-foreground">
          Bookings breakdown
        </CardTitle>
        <p className="text-[10px] font-medium text-muted-foreground">
          Distribution across statuses
        </p>
      </CardHeader>
      <CardContent className="flex items-center gap-4 px-4 pb-4">
        <div className="relative size-28 shrink-0">
          <svg viewBox="0 0 110 110" className="size-full -rotate-90" aria-hidden>
            <circle
              cx="55"
              cy="55"
              r={r}
              fill="none"
              stroke="currentColor"
              strokeWidth="12"
              className="text-muted"
            />
            {segments.map((seg) => {
              if (seg.value === 0) return null;
              const len = (seg.value / total) * c;
              const dashOffset = -offset;
              offset += len;
              return (
                <circle
                  key={seg.label}
                  cx="55"
                  cy="55"
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="12"
                  strokeDasharray={`${len} ${c - len}`}
                  strokeDashoffset={dashOffset}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg leading-none font-bold text-foreground tabular-nums">
              {bookings.total}
            </span>
            <span className="mt-0.5 text-[9px] font-medium text-muted-foreground uppercase">
              Total
            </span>
          </div>
        </div>
        <ul className="min-w-0 flex-1 space-y-1.5">
          {segments.map((seg) => (
            <li key={seg.label} className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="truncate">{seg.label}</span>
              </span>
              <span className="font-semibold text-foreground tabular-nums">{seg.value}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function RevenueBreakdownChart({
  revenue,
  tickets,
}: {
  revenue: AdminDashboardData['revenue'];
  tickets: AdminDashboardData['tickets'];
}) {
  const maxVal = Math.max(
    1,
    revenue.collectedPaise,
    revenue.confirmedRevenuePaise,
    revenue.discountsPaise,
    revenue.refundedPaise,
  );
  const bars = [
    { label: 'Net revenue', value: revenue.confirmedRevenuePaise, color: 'bg-emerald-500' },
    { label: 'Gross collected', value: revenue.collectedPaise, color: 'bg-primary' },
    { label: 'Discounts given', value: revenue.discountsPaise, color: 'bg-sky-500' },
    { label: 'Refunded', value: revenue.refundedPaise, color: 'bg-rose-500' },
  ];

  return (
    <Card className="min-w-0 gap-0 rounded-xl p-0">
      <CardHeader className="px-4 pt-4 pb-2">
        <CardTitle className="text-sm font-bold tracking-tight text-foreground">
          Revenue summary
        </CardTitle>
        <p className="text-[10px] font-medium text-muted-foreground">
          Check-in rate: {tickets.checkInPercent}% ({tickets.used}/{tickets.active + tickets.used})
        </p>
      </CardHeader>
      <CardContent className="space-y-2.5 px-4 pb-4">
        {bars.map((bar) => (
          <div key={bar.label}>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="font-medium text-muted-foreground">{bar.label}</span>
              <span className="font-semibold text-foreground tabular-nums">
                {formatINR(bar.value)}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full ${bar.color} transition-all`}
                style={{ width: `${Math.max(bar.value > 0 ? 4 : 0, (bar.value / maxVal) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function EventPerformanceChart({
  events,
}: {
  events: AdminDashboardData['events']['upcoming'];
}) {
  const top = [...events]
    .sort((a, b) => b.ticketsCount - a.ticketsCount)
    .slice(0, 5);
  const maxTickets = Math.max(1, ...top.map((e) => e.ticketsCount));

  return (
    <Card className="min-w-0 gap-0 rounded-xl p-0">
      <CardHeader className="px-4 pt-4 pb-2">
        <CardTitle className="text-sm font-bold tracking-tight text-foreground">
          Top events by tickets
        </CardTitle>
        <p className="text-[10px] font-medium text-muted-foreground">
          Live ticket counts per show
        </p>
      </CardHeader>
      <CardContent className="space-y-2.5 px-4 pb-4">
        {top.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">No events yet.</p>
        ) : (
          top.map((ev) => (
            <div key={ev.id}>
              <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-medium text-foreground">{ev.title}</span>
                <span className="shrink-0 font-semibold text-muted-foreground tabular-nums">
                  {ev.ticketsCount} tkt · {ev.bookingsCount} bkg
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-spot-500 transition-all"
                  style={{
                    width: `${Math.max(ev.ticketsCount > 0 ? 6 : 0, (ev.ticketsCount / maxTickets) * 100)}%`,
                  }}
                />
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
