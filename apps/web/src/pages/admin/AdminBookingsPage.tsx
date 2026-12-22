import {
  Download,
  Eye,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Ticket,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AdminCreateBookingModal } from '../../components/AdminBookingModals';
import { BookingStatusBadge } from '../../components/BookingBadges';
import {
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  ListSkeleton,
} from '../../components/ui';
import { Card } from '../../components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { PageHeader } from '../../layouts/AdminLayout';
import { ApiError, api } from '../../lib/api';
import { formatDateTime, formatINR } from '../../lib/format';
import type {
  AdminBookingListItem,
  AdminEventListItem,
  BookingStatus,
  Paginated,
} from '../../lib/types';
import { PaginationFooter } from './shared';

function csvEscape(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function AdminBookingsPage() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'ALL' | BookingStatus>('ALL');
  const [eventId, setEventId] = useState<'ALL' | string>('ALL');
  const [page, setPage] = useState(1);
  const [events, setEvents] = useState<AdminEventListItem[]>([]);
  const [data, setData] = useState<Paginated<AdminBookingListItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    api<Paginated<AdminEventListItem>>('/admin/events?limit=50')
      .then((res) => setEvents(res.items))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ page: String(page), limit: '25' });
    if (search) qs.set('search', search);
    if (status !== 'ALL') qs.set('status', status);
    if (eventId !== 'ALL') qs.set('eventId', eventId);
    api<Paginated<AdminBookingListItem>>(`/admin/bookings?${qs.toString()}`)
      .then((res) => {
        if (controller.signal.aborted) return;
        setData(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof ApiError ? err.message : 'Could not load bookings');
        setLoading(false);
      });
    return () => controller.abort();
  }, [search, status, eventId, page, reloadKey]);

  const exportCsv = () => {
    const rows = data?.items ?? [];
    if (rows.length === 0) return;
    const header = [
      'Booking code',
      'Status',
      'Customer',
      'Email',
      'Phone',
      'Event',
      'Event date',
      'Subtotal (INR)',
      'Discount (INR)',
      'Total (INR)',
      'Tickets',
      'Scanned',
      'Created at',
      'Paid at',
    ];
    const lines = [header.join(',')];
    for (const b of rows) {
      lines.push(
        [
          b.bookingCode,
          b.status,
          b.customerName,
          b.customerEmail,
          b.customerPhone,
          b.event.title,
          b.event.startsAt,
          (b.subtotalPaise / 100).toFixed(2),
          (b.discountPaise / 100).toFixed(2),
          (b.totalPaise / 100).toFixed(2),
          b.ticketsCount,
          b.ticketsUsed,
          b.createdAt,
          b.paidAt ?? '',
        ]
          .map(csvEscape)
          .join(','),
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spotlight-bookings-page-${data?.page ?? 1}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const hasFilters = !!search || status !== 'ALL' || eventId !== 'ALL';
  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Manage"
        title="Bookings"
        description="Every ticket order across events — payments, QR passes and check-in status."
        actions={
          <>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" aria-hidden /> New booking
            </Button>
            <Button
              variant="outline"
              onClick={exportCsv}
              disabled={items.length === 0}
              title="Export the bookings on this page as CSV"
            >
              <Download className="size-4" aria-hidden /> Export CSV
            </Button>
            <Button variant="outline" size="icon" onClick={reload} aria-label="Refresh bookings" title="Refresh">
              <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
            </Button>
          </>
        }
      />

      <AdminCreateBookingModal
        open={createOpen}
        events={events}
        onClose={() => setCreateOpen(false)}
        onCreated={(created) => {
          reload();
          navigate(`/admin/bookings/${created.id}`);
        }}
      />

      <div className="mb-4 grid gap-2.5 sm:flex sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search booking code, customer, email or phone…"
            aria-label="Search bookings"
            className="pl-9"
            maxLength={80}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-none">
          <Select
            value={eventId}
            onValueChange={(value) => {
              setEventId(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full min-w-0 sm:w-48" aria-label="Filter by event">
              <SelectValue placeholder="All events" />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72">
              <SelectItem value="ALL">All events</SelectItem>
              {events.map((ev) => (
                <SelectItem key={ev.id} value={ev.id}>
                  {ev.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value as 'ALL' | BookingStatus);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full min-w-0 sm:w-44" aria-label="Filter by status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="ALL">All statuses</SelectItem>
              <SelectItem value="CONFIRMED">Confirmed</SelectItem>
              <SelectItem value="PENDING_PAYMENT">Payment pending</SelectItem>
              <SelectItem value="REFUNDED">Refunded</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
              <SelectItem value="PAYMENT_FAILED">Payment failed</SelectItem>
              <SelectItem value="EXPIRED">Expired</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}

        {loading && !data ? (
          <ListSkeleton rows={5} />
        ) : data && items.length === 0 ? (
          <EmptyState
            icon={Ticket}
            title={hasFilters ? 'No bookings match your filters' : 'No bookings yet'}
            text={
              hasFilters
                ? 'Try a different search term, status or event filter.'
                : 'Once customers start booking, every order with its passes and payment status will show up here.'
            }
          />
        ) : data ? (
          <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
            {/* Desktop table */}
            <Card className="hidden gap-0 overflow-hidden rounded-xl p-0 md:block">
              <div className="overflow-x-auto">
                <Table className="min-w-[880px]">
                  <TableHeader>
                    <TableRow className="bg-tile hover:bg-tile">
                      <TableHead className="h-9 pl-5 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Booking
                      </TableHead>
                      <TableHead className="h-9 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Customer
                      </TableHead>
                      <TableHead className="h-9 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Event
                      </TableHead>
                      <TableHead className="h-9 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Status
                      </TableHead>
                      <TableHead className="h-9 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Amount
                      </TableHead>
                      <TableHead className="h-9 pr-5 text-right text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((b) => (
                      <TableRow key={b.id} className="border-black/[0.05] align-middle">
                        <TableCell className="py-3 pr-3 pl-5 whitespace-nowrap">
                          <Link
                            to={`/admin/bookings/${b.id}`}
                            className="font-mono text-xs font-bold text-foreground transition-colors hover:text-spot-700"
                          >
                            {b.bookingCode}
                          </Link>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatDateTime(b.createdAt)}
                          </p>
                        </TableCell>
                        <TableCell className="max-w-[190px] py-3 pr-3 whitespace-normal">
                          <p className="text-xs font-semibold text-foreground">{b.customerName}</p>
                          <p className="text-[11px] break-all text-muted-foreground">{b.customerEmail}</p>
                        </TableCell>
                        <TableCell className="max-w-[190px] py-3 pr-3 whitespace-normal">
                          <p className="text-xs font-medium text-foreground">{b.event.title}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDateTime(b.event.startsAt)}
                          </p>
                        </TableCell>
                        <TableCell className="py-3 pr-3 whitespace-nowrap">
                          <BookingStatusBadge status={b.status} />
                        </TableCell>
                        <TableCell className="py-3 pr-3 whitespace-nowrap">
                          <p className="text-xs font-bold text-foreground tabular-nums">
                            {formatINR(b.totalPaise)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {b.ticketsCount} pass{b.ticketsCount === 1 ? '' : 'es'} ·{' '}
                            {b.ticketsUsed} scanned
                          </p>
                        </TableCell>
                        <TableCell className="py-3 pr-5 pl-3 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => navigate(`/admin/bookings/${b.id}`)}
                          >
                            <Eye className="size-3.5" aria-hidden /> View
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <PaginationFooter
                page={data.page}
                totalPages={data.totalPages}
                total={data.total}
                loading={loading}
                noun="booking"
                onPrev={() => setPage((p) => Math.max(1, p - 1))}
                onNext={() => setPage((p) => p + 1)}
                className="border-t border-black/[0.05] px-5 py-2.5"
              />
            </Card>

            {/* Mobile cards */}
            <div className="space-y-3 md:hidden">
              {items.map((b) => (
                <Card key={b.id} className="gap-0 rounded-xl p-0">
                  <div className="p-4 pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <BookingStatusBadge status={b.status} />
                      <span className="font-mono text-[11px] font-bold text-muted-foreground">
                        {b.bookingCode}
                      </span>
                    </div>
                    <Link
                      to={`/admin/bookings/${b.id}`}
                      className="mt-2 block text-[15px] leading-snug font-bold tracking-tight text-foreground"
                    >
                      {b.event.title}
                    </Link>
                    <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      <span className="min-w-0 break-words">
                        {b.customerName} · {b.customerEmail}
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {formatDateTime(b.event.startsAt)} · booked {formatDateTime(b.createdAt)}
                    </p>
                    <dl className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl bg-tile p-3 text-xs">
                      <div>
                        <dt className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                          Amount
                        </dt>
                        <dd className="mt-1 font-bold text-foreground tabular-nums">
                          {formatINR(b.totalPaise)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                          Passes
                        </dt>
                        <dd className="mt-1 font-semibold text-foreground">
                          {b.ticketsCount} issued · {b.ticketsUsed} scanned
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-black/[0.05] px-4 py-3">
                    <span className="text-[11px] text-muted-foreground">
                      {b.items.map((i) => `${i.quantity} × ${i.categoryName}`).join(' · ')}
                    </span>
                    <Button asChild size="sm" variant="secondary">
                      <Link to={`/admin/bookings/${b.id}`}>
                        <Eye className="size-3.5" aria-hidden /> View
                      </Link>
                    </Button>
                  </div>
                </Card>
              ))}
              <Card className="gap-0 rounded-xl p-0">
                <PaginationFooter
                  page={data.page}
                  totalPages={data.totalPages}
                  total={data.total}
                  loading={loading}
                  noun="booking"
                  onPrev={() => setPage((p) => Math.max(1, p - 1))}
                  onNext={() => setPage((p) => p + 1)}
                  className="px-4 py-3"
                />
              </Card>
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
