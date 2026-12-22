import {
  Download,
  IndianRupee,
  Percent,
  RefreshCw,
  RotateCcw,
  Ticket,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Badge, Button, ErrorBanner, ListSkeleton } from '../../components/ui';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { PageHeader } from '../../layouts/AdminLayout';
import { ApiError, api } from '../../lib/api';
import { formatDateTime, formatINR } from '../../lib/format';
import type { AdminFinanceData, PaymentStatus } from '../../lib/types';
import { EventStatusBadge } from './shared';

function csvEscape(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function paymentTone(status: PaymentStatus) {
  if (status === 'SUCCESS') return 'success' as const;
  if (status === 'REFUNDED') return 'info' as const;
  if (status === 'FAILED') return 'danger' as const;
  return 'warning' as const;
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
            <p className="mt-1.5 truncate text-[22px] leading-none font-semibold tracking-tight text-foreground tabular-nums">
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

export function AdminFinancePage() {
  const [data, setData] = useState<AdminFinanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api<AdminFinanceData>('/admin/finance')
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Could not load finance data');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const exportCsv = () => {
    if (!data) return;
    const lines = [
      ['Payment ID', 'Booking code', 'Customer', 'Event', 'Amount (INR)', 'Method', 'Status', 'Created at', 'Verified at'].join(','),
      ...data.recentTransactions.map((t) =>
        [
          t.providerPaymentId,
          t.bookingCode,
          t.customerName,
          t.eventTitle,
          (t.amountPaise / 100).toFixed(2),
          t.method ?? '',
          t.status,
          t.createdAt,
          t.verifiedAt ?? '',
        ]
          .map(csvEscape)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spotlight-transactions.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader
        eyebrow="Finance"
        title="Finance & reports"
        description="Revenue collected across events, discounts given, refunds and recent payment transactions."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv} disabled={!data || data.recentTransactions.length === 0}>
              <Download className="size-4" aria-hidden /> Export CSV
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setReloadKey((k) => k + 1)}
              aria-label="Refresh finance data"
              title="Refresh"
            >
              <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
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
        <ListSkeleton rows={4} />
      ) : data ? (
        <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <MetricCard
              label="Net revenue"
              value={formatINR(data.summary.confirmedRevenuePaise)}
              helper={`${data.summary.confirmedBookings} confirmed booking${data.summary.confirmedBookings === 1 ? '' : 's'}`}
              icon={Wallet}
              tone="bg-emerald-500/10 text-emerald-600"
            />
            <MetricCard
              label="Gross collected"
              value={formatINR(data.summary.collectedPaise)}
              helper={`incl. ${formatINR(data.summary.refundedPaise)} refunded`}
              icon={IndianRupee}
              tone="bg-primary/10 text-primary"
            />
            <MetricCard
              label="Refunds"
              value={formatINR(data.summary.refundedPaise)}
              helper={`${data.summary.refundedBookings} refunded booking${data.summary.refundedBookings === 1 ? '' : 's'}`}
              icon={RotateCcw}
              tone="bg-rose-500/10 text-rose-600"
            />
            <MetricCard
              label="Discounts given"
              value={formatINR(data.summary.discountsPaise)}
              helper={`${data.summary.ticketsSold} ticket${data.summary.ticketsSold === 1 ? '' : 's'} sold`}
              icon={Percent}
              tone="bg-amber-500/10 text-amber-600"
            />
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] xl:items-start">
            {/* Revenue by event */}
            <Card className="min-w-0 gap-0 rounded-xl p-0">
              <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 py-3">
                <div>
                  <CardTitle className="text-sm font-bold tracking-tight text-foreground">
                    Revenue by event
                  </CardTitle>
                  <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                    Confirmed bookings only — refunded orders are excluded
                  </p>
                </div>
                <Ticket className="size-4 text-muted-foreground" aria-hidden />
              </CardHeader>
              {data.byEvent.length === 0 ? (
                <p className="px-4 pb-4 text-xs text-muted-foreground">
                  No events have been created yet.
                </p>
              ) : (
                <ul className="px-2 pb-2">
                  {data.byEvent.map((e) => (
                    <li
                      key={e.eventId}
                      className="rounded-lg px-2.5 py-2.5 transition-colors hover:bg-tile"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/admin/events/${e.eventId}`}
                              className="truncate text-xs font-semibold text-foreground hover:text-spot-700"
                            >
                              {e.title}
                            </Link>
                            <EventStatusBadge status={e.status} />
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatDateTime(e.startsAt)}
                          </p>
                        </div>
                        <div className="grid shrink-0 grid-cols-3 gap-x-4 gap-y-0.5 text-right text-[11px] sm:min-w-[260px]">
                          <div>
                            <p className="text-[9px] font-semibold tracking-wider text-muted-foreground uppercase">
                              Tickets
                            </p>
                            <p className="font-semibold text-foreground">{e.ticketsSold}</p>
                          </div>
                          <div>
                            <p className="text-[9px] font-semibold tracking-wider text-muted-foreground uppercase">
                              Revenue
                            </p>
                            <p className="font-bold text-foreground tabular-nums">
                              {formatINR(e.revenuePaise)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[9px] font-semibold tracking-wider text-muted-foreground uppercase">
                              Refunds
                            </p>
                            <p
                              className={`font-semibold tabular-nums ${e.refundedPaise > 0 ? 'text-rose-600' : 'text-muted-foreground'}`}
                            >
                              {formatINR(e.refundedPaise)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <div className="min-w-0 space-y-4">
              {/* Recent transactions */}
              <Card className="min-w-0 gap-0 rounded-xl p-0">
                <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <CardTitle className="text-sm font-bold tracking-tight text-foreground">
                      Recent transactions
                    </CardTitle>
                    <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                      Latest Razorpay orders and payments
                    </p>
                  </div>
                </CardHeader>
                {data.recentTransactions.length === 0 ? (
                  <p className="px-4 pb-4 text-xs text-muted-foreground">
                    No payment transactions yet.
                  </p>
                ) : (
                  <ul className="px-2 pb-2">
                    {data.recentTransactions.slice(0, 12).map((t) => (
                      <li
                        key={t.id}
                        className="flex items-start justify-between gap-3 rounded-lg px-2.5 py-2.5 hover:bg-tile"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {t.customerName}{' '}
                            <span className="font-mono text-[10px] font-normal text-muted-foreground">
                              · {t.bookingCode}
                            </span>
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            {t.eventTitle} · {t.method ?? t.status.toLowerCase()}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] break-all text-muted-foreground/80">
                            {t.providerPaymentId ?? t.providerOrderId ?? '—'}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs font-bold text-foreground tabular-nums">
                            {formatINR(t.amountPaise)}
                          </p>
                          <div className="mt-1 flex justify-end">
                            <Badge tone={paymentTone(t.status)}>{t.status.toLowerCase()}</Badge>
                          </div>
                          <p className="mt-1 text-[10px] text-muted-foreground">
                            {formatDateTime(t.createdAt)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {/* Refunds */}
              <Card className="min-w-0 gap-0 rounded-xl p-0">
                <CardHeader className="px-4 py-3">
                  <CardTitle className="text-sm font-bold tracking-tight text-foreground">
                    Refund history
                  </CardTitle>
                </CardHeader>
                {data.refunds.length === 0 ? (
                  <p className="px-4 pb-4 text-xs text-muted-foreground">
                    No refunds have been issued.
                  </p>
                ) : (
                  <ul className="px-2 pb-2">
                    {data.refunds.slice(0, 10).map((r) => (
                      <li
                        key={r.id}
                        className="flex items-start justify-between gap-3 rounded-lg px-2.5 py-2.5 hover:bg-tile"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {r.customerName}{' '}
                            <span className="font-mono text-[10px] font-normal text-muted-foreground">
                              · {r.bookingCode}
                            </span>
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {r.reason ?? 'No reason provided'}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs font-bold text-foreground tabular-nums">
                            {formatINR(r.amountPaise)}
                          </p>
                          <div className="mt-1 flex justify-end">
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
                          <p className="mt-1 text-[10px] text-muted-foreground">
                            {formatDateTime(r.processedAt ?? r.createdAt)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
