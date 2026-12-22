import {
  Activity,
  CalendarDays,
  Clock3,
  DoorOpen,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Ticket,
  UserCheck,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ScanResultBadge } from '../../components/BookingBadges';
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  PageLoader,
} from '../../components/ui';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import { Switch } from '../../components/ui/switch';
import { PageHeader } from '../../layouts/AdminLayout';
import { ApiError, api } from '../../lib/api';
import { formatDateTime, formatTimeOnly } from '../../lib/format';
import type { AdminLiveData } from '../../lib/types';

export function AdminLivePage() {
  const [selectedId, setSelectedId] = useState('');
  const [data, setData] = useState<AdminLiveData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const query = selectedId ? `?eventId=${selectedId}` : '';
    api<AdminLiveData>(`/admin/live${query}`)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setUpdatedAt(new Date());
        setLoading(false);
        if (!selectedId && res.selectedEvent) setSelectedId(res.selectedEvent.id);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Could not load live check-in data');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, reloadKey]);

  // Poll quietly every 5 seconds while auto-refresh is on.
  const activeEventId = data?.selectedEvent?.id ?? '';
  useEffect(() => {
    if (!autoRefresh || !activeEventId) return;
    const timer = window.setInterval(() => {
      api<AdminLiveData>(`/admin/live?eventId=${activeEventId}`)
        .then((res) => {
          setData(res);
          setUpdatedAt(new Date());
        })
        .catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, activeEventId]);

  const stats = data?.stats;
  const selectedEvent = data?.selectedEvent ?? null;

  return (
    <>
      <PageHeader
        eyebrow="Entry monitoring"
        title="Live check-in"
        description="Watch guests arrive in real time — passes scanned per gate, remaining tickets and the latest gate activity."
        actions={
          <>
            {data && data.events.length > 0 && (
              <Select value={activeEventId || undefined} onValueChange={setSelectedId}>
                <SelectTrigger
                  className="w-full min-w-0 sm:w-60"
                  aria-label="Choose event to monitor"
                >
                  <SelectValue placeholder="Choose an event" />
                </SelectTrigger>
                <SelectContent position="popper" className="max-h-72">
                  {data.events.map((ev) => (
                    <SelectItem key={ev.id} value={ev.id}>
                      {ev.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setReloadKey((k) => k + 1)}
              loading={loading}
            >
              <RefreshCw className="size-4" aria-hidden /> Refresh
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
        <PageLoader label="Loading live check-in…" />
      ) : data && !selectedEvent ? (
        <EmptyState
          icon={CalendarDays}
          title="No published events to monitor"
          text="Publish an event with gates and assign staff to start scanning tickets."
          action={
            <Button asChild>
              <Link to="/admin/events">Manage events</Link>
            </Button>
          }
        />
      ) : data && selectedEvent && stats ? (
        <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          {/* Event context bar */}
          <div className="mb-4 flex flex-col gap-3 rounded-xl bg-card px-4 py-3 shadow-hairline sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-xs font-bold text-foreground">
                  {selectedEvent.title}
                </p>
                <Badge tone="success">
                  <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
                  Live monitoring
                </Badge>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-3.5" aria-hidden />
                  {formatDateTime(selectedEvent.startsAt)}
                </span>
                <span>
                  {selectedEvent.venueName}, {selectedEvent.city}
                </span>
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <label
                htmlFor="live-auto-refresh"
                className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-muted-foreground"
              >
                <Switch
                  id="live-auto-refresh"
                  checked={autoRefresh}
                  onCheckedChange={setAutoRefresh}
                />
                Auto-refresh
              </label>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span
                  className={`size-1.5 rounded-full ${autoRefresh ? 'animate-pulse bg-emerald-500' : 'bg-muted-foreground/40'}`}
                  aria-hidden
                />
                {updatedAt ? `Updated ${formatTimeOnly(updatedAt.toISOString())}` : '—'}
              </span>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <LiveMetric
              label="Checked in"
              value={String(stats.checkedIn)}
              helper={`${stats.checkInPercent}% of scannable passes`}
              icon={UserCheck}
              tone="bg-emerald-500/10 text-emerald-600"
            />
            <LiveMetric
              label="Yet to arrive"
              value={String(stats.active)}
              helper={`${stats.ticketsTotal} passes issued`}
              icon={Clock3}
              tone="bg-amber-500/10 text-amber-600"
            />
            <LiveMetric
              label="Confirmed orders"
              value={String(stats.confirmedBookings)}
              helper={`${data.gates.filter((g) => g.isActive).length} of ${data.gates.length} gates active`}
              icon={Ticket}
              tone="bg-primary/10 text-primary"
            />
            <LiveMetric
              label="Refunded / cancelled"
              value={`${stats.refunded + stats.cancelled}`}
              helper={`${stats.refunded} refunded · ${stats.cancelled} cancelled`}
              icon={RotateCcw}
              tone="bg-rose-500/10 text-rose-600"
            />
          </div>

          {/* Progress */}
          <div className="mt-3 rounded-xl bg-card px-4 py-3.5 shadow-hairline">
            <div className="flex items-center justify-between gap-3 text-[11px] font-semibold">
              <span className="flex items-center gap-1.5 text-foreground">
                <Activity className="size-3.5 text-spot-600" aria-hidden />
                Check-in progress
              </span>
              <span className="text-muted-foreground tabular-nums">
                {stats.checkedIn} / {stats.checkedIn + stats.active} guests admitted ·{' '}
                {stats.checkInPercent}%
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-tile">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{ width: `${Math.min(100, stats.checkInPercent)}%` }}
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] xl:items-start">
            {/* Gates */}
            <div className="min-w-0">
              <h2 className="mb-2.5 flex items-center gap-2 text-xs font-bold tracking-tight text-foreground">
                <DoorOpen className="size-4 text-muted-foreground" aria-hidden /> Gates
              </h2>
              {data.gates.length === 0 ? (
                <Card className="gap-0 rounded-xl p-4">
                  <p className="text-xs text-muted-foreground">
                    This event has no gates yet. Add gates in the event editor to start scanning.
                  </p>
                </Card>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                  {data.gates.map((g) => (
                    <Card key={g.id} className="gap-0 rounded-xl p-0">
                      <CardContent className="p-3.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`grid size-8 shrink-0 place-items-center rounded-lg ${
                                g.isActive
                                  ? 'bg-primary/10 text-primary'
                                  : 'bg-tile text-muted-foreground'
                              }`}
                            >
                              <DoorOpen className="size-4" aria-hidden />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-foreground">
                                {g.name}
                              </p>
                              <div className="mt-0.5">
                                {g.isActive ? (
                                  <Badge tone="success">Active</Badge>
                                ) : (
                                  <Badge tone="neutral">Disabled</Badge>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-xl leading-none font-bold text-foreground tabular-nums">
                              {g.validScans}
                            </p>
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              valid scan{g.validScans === 1 ? '' : 's'}
                            </p>
                          </div>
                        </div>
                        <p className="mt-2.5 border-t border-black/[0.05] pt-2 text-[10px] text-muted-foreground">
                          {g.totalAttempts} attempt{g.totalAttempts === 1 ? '' : 's'} ·{' '}
                          {g.lastScanAt
                            ? `last scan ${formatDateTime(g.lastScanAt)}`
                            : 'no scans yet'}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              <div className="mt-3 flex items-start gap-2 rounded-xl bg-tile px-3.5 py-3 text-[11px] text-muted-foreground">
                <Users className="mt-0.5 size-3.5 shrink-0 text-spot-600" aria-hidden />
                Gate staff see only the gates they are assigned to. This page refreshes
                automatically every 5 seconds while auto-refresh is on.
              </div>
            </div>

            {/* Live scan feed */}
            <Card className="min-w-0 gap-0 rounded-xl p-0">
              <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 py-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm font-bold tracking-tight text-foreground">
                    <ScanLine className="size-4 text-spot-600" aria-hidden /> Live scan feed
                  </CardTitle>
                  <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                    Latest gate scans, including duplicates and rejections
                  </p>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {data.recentScans.length} scan{data.recentScans.length === 1 ? '' : 's'}
                </span>
              </CardHeader>
              {data.recentScans.length === 0 ? (
                <div className="px-4 pb-5">
                  <div className="rounded-xl bg-tile px-4 py-8 text-center">
                    <span className="mx-auto grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
                      <ScanLine className="size-5" aria-hidden />
                    </span>
                    <p className="mt-3 text-xs font-semibold text-foreground">
                      No scans yet
                    </p>
                    <p className="mx-auto mt-1 max-w-xs text-[11px] leading-relaxed text-muted-foreground">
                      Scans from every gate will appear here the moment staff validate a
                      guest’s QR pass.
                    </p>
                  </div>
                </div>
              ) : (
                <ul className="max-h-[560px] overflow-y-auto px-2 pb-2">
                  {data.recentScans.map((scan) => (
                    <li
                      key={scan.id}
                      className="flex items-start justify-between gap-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-tile"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <ScanResultBadge result={scan.result} />
                          {scan.bookingCode ? (
                            <span className="font-mono text-[10px] font-semibold text-muted-foreground">
                              {scan.bookingCode}
                            </span>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">
                              Unrecognised code
                            </span>
                          )}
                        </div>
                        <p className="mt-1 truncate text-[11px] font-medium text-foreground/85">
                          {scan.customerName ?? 'Unknown guest'}
                          {scan.categoryName ? (
                            <span className="font-normal text-muted-foreground">
                              {' '}
                              · {scan.categoryName}
                              {scan.attendeeIndex ? ` #${scan.attendeeIndex}` : ''}
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                          {scan.gateName} · {scan.staffName}
                          {scan.result !== 'VALID' && scan.message ? ` · ${scan.message}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 pt-0.5 text-[10px] whitespace-nowrap text-muted-foreground">
                        {formatDateTime(scan.scannedAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      ) : null}
    </>
  );
}

function LiveMetric({
  label,
  value,
  helper,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  helper: string;
  icon: typeof Ticket;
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
