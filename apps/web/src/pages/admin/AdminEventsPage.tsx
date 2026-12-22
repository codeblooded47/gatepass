import {
  CalendarDays,
  CalendarPlus,
  MapPin,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Send,
  Star,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ConfirmDialog } from '../../components/Modal';
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  ListSkeleton,
  SuccessBanner,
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
import { useDebounced } from '../../lib/hooks';
import type {
  AdminEventListItem,
  EventStatus,
  Paginated,
} from '../../lib/types';
import { EventStatusBadge } from './shared';

export function AdminEventsPage() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const search = useDebounced(searchInput.trim(), 300);
  const [status, setStatus] = useState<'' | EventStatus>('');
  const [data, setData] = useState<Paginated<AdminEventListItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [acting, setActing] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<AdminEventListItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ limit: '50' });
    if (search) qs.set('search', search);
    if (status) qs.set('status', status);
    api<Paginated<AdminEventListItem>>(`/admin/events?${qs.toString()}`)
      .then((res) => {
        if (controller.signal.aborted) return;
        setData(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof ApiError ? err.message : 'Could not load events');
        setLoading(false);
      });
    return () => controller.abort();
  }, [search, status, reloadKey]);

  const changeStatus = async (
    event: AdminEventListItem,
    action: 'publish' | 'deactivate',
  ) => {
    setActing(`${event.id}:${action}`);
    setError(null);
    setNotice(null);
    try {
      await api(`/admin/events/${event.id}/${action}`, { method: 'POST' });
      setNotice(
        action === 'publish'
          ? `“${event.title}” is now live and visible to customers.`
          : `“${event.title}” was deactivated and hidden from customers.`,
      );
      reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed');
    } finally {
      setActing(null);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api(`/admin/events/${toDelete.id}`, { method: 'DELETE' });
      setNotice(`“${toDelete.title}” was permanently deleted.`);
      setToDelete(null);
      reload();
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : 'Could not delete event');
    } finally {
      setDeleteBusy(false);
    }
  };

  const hasFilters = !!search || !!status;
  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Manage"
        title="Events"
        description="Create shows, set ticket categories and gates, then publish when ready."
        actions={
          <Button onClick={() => navigate('/admin/events/new')}>
            <Plus className="size-4" aria-hidden /> New event
          </Button>
        }
      />

      <div className="mb-5 grid gap-2.5 sm:flex sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by title, city or venue…"
            aria-label="Search events"
            className="pl-9"
            maxLength={80}
          />
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={status || 'ALL'}
            onValueChange={(value) =>
              setStatus(value === 'ALL' ? '' : (value as EventStatus))
            }
          >
            <SelectTrigger
              className="min-w-0 flex-1 sm:w-44 sm:flex-none"
              aria-label="Filter by status"
            >
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              <SelectItem value="DRAFT">Draft</SelectItem>
              <SelectItem value="PUBLISHED">Published</SelectItem>
              <SelectItem value="DEACTIVATED">Deactivated</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            onClick={reload}
            aria-label="Refresh list"
            className="shrink-0"
            title="Refresh"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        {notice && <SuccessBanner message={notice} />}
        {error && <ErrorBanner message={error} />}

        {loading && !data ? (
          <ListSkeleton rows={4} />
        ) : data && items.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title={hasFilters ? 'No events match your filters' : 'No events yet'}
            text={
              hasFilters
                ? 'Try a different search term or status filter.'
                : 'Create your first event, add ticket categories, then publish it to start selling.'
            }
            action={
              !hasFilters ? (
                <Button onClick={() => navigate('/admin/events/new')}>
                  <CalendarPlus className="size-4" aria-hidden /> Create event
                </Button>
              ) : undefined
            }
          />
        ) : data ? (
          <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
            {/* Desktop table */}
            <Card className="hidden gap-0 overflow-hidden rounded-xl p-0 md:block">
              <div className="overflow-x-auto">
                <Table className="min-w-[760px]">
                  <TableHeader>
                    <TableRow className="bg-tile hover:bg-tile">
                      <TableHead className="h-9 pl-5 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Event
                      </TableHead>
                      <TableHead className="h-9 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Status
                      </TableHead>
                      <TableHead className="h-9 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Starts
                      </TableHead>
                      <TableHead className="h-9 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Sales
                      </TableHead>
                      <TableHead className="h-9 pr-5 text-right text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((event) => (
                      <TableRow key={event.id} className="border-black/[0.05] align-middle">
                        <TableCell className="max-w-[250px] py-3.5 pr-3 pl-5 whitespace-normal">
                          <Link
                            to={`/admin/events/${event.id}`}
                            className="text-[13px] font-semibold text-foreground transition-colors hover:text-spot-700"
                          >
                            {event.title}
                          </Link>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                            {event.venueName}, {event.city}{' '}
                            <span className="font-mono text-[10px] whitespace-nowrap">
                              · /{event.slug}
                            </span>
                          </p>
                        </TableCell>
                        <TableCell className="py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <EventStatusBadge status={event.status} />
                            {event.isFeatured && (
                              <Badge tone="spot">
                                <Star className="size-3" aria-hidden /> Featured
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="py-3.5 text-xs whitespace-nowrap text-foreground/80">
                          {formatDateTime(event.startsAt)}
                        </TableCell>
                        <TableCell className="py-3.5 text-xs whitespace-nowrap">
                          <p className="font-semibold text-foreground">
                            {event._count.tickets} tickets · {event._count.bookings} bookings
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {event.minPricePaise !== null
                              ? `From ${formatINR(event.minPricePaise)}`
                              : 'No ticket categories yet'}
                          </p>
                        </TableCell>
                        <TableCell className="py-3.5 pr-5 pl-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => navigate(`/admin/events/${event.id}`)}
                            >
                              <Pencil className="size-3.5" aria-hidden /> Edit
                            </Button>
                            {event.status === 'DRAFT' && (
                              <Button
                                size="sm"
                                loading={acting === `${event.id}:publish`}
                                onClick={() => void changeStatus(event, 'publish')}
                              >
                                <Send className="size-3.5" aria-hidden /> Publish
                              </Button>
                            )}
                            {event.status === 'PUBLISHED' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                loading={acting === `${event.id}:deactivate`}
                                onClick={() => void changeStatus(event, 'deactivate')}
                              >
                                <Power className="size-3.5" aria-hidden /> Deactivate
                              </Button>
                            )}
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              className="size-8 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                              aria-label={`Delete ${event.title}`}
                              title="Delete event"
                              onClick={() => {
                                setDeleteError(null);
                                setToDelete(event);
                              }}
                            >
                              <Trash2 className="size-3.5" aria-hidden />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="flex items-center justify-between border-t border-black/[0.05] px-5 py-2.5 text-[11px] text-muted-foreground">
                <span>
                  {data.total} event{data.total === 1 ? '' : 's'}
                </span>
                <span>Sorted by newest first</span>
              </div>
            </Card>

            {/* Mobile cards */}
            <div className="space-y-3 md:hidden">
              {items.map((event) => (
                <Card key={event.id} className="gap-0 rounded-xl p-0">
                  <div className="p-4 pb-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <EventStatusBadge status={event.status} />
                      {event.isFeatured && (
                        <Badge tone="spot">
                          <Star className="size-3" aria-hidden /> Featured
                        </Badge>
                      )}
                    </div>
                    <Link
                      to={`/admin/events/${event.id}`}
                      className="mt-2 block text-[15px] leading-snug font-bold tracking-tight text-foreground"
                    >
                      {event.title}
                    </Link>
                    <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      <span className="min-w-0 break-words">
                        {event.venueName}, {event.city}
                        <span className="ml-1.5 font-mono text-[10px] text-muted-foreground/70">
                          /{event.slug}
                        </span>
                      </span>
                    </p>

                    <dl className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl bg-tile p-3 text-xs">
                      <div className="min-w-0">
                        <dt className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                          Starts
                        </dt>
                        <dd className="mt-1 font-semibold text-foreground">
                          {formatDateTime(event.startsAt)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                          Sales
                        </dt>
                        <dd className="mt-1 font-semibold text-foreground">
                          {event._count.tickets} tickets · {event._count.bookings} bookings
                        </dd>
                        <dd className="mt-0.5 text-[11px] text-muted-foreground">
                          {event.minPricePaise !== null
                            ? `From ${formatINR(event.minPricePaise)}`
                            : 'No categories yet'}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-black/[0.05] px-4 py-3">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate(`/admin/events/${event.id}`)}
                    >
                      <Pencil className="size-3.5" aria-hidden /> Edit
                    </Button>
                    {event.status === 'DRAFT' && (
                      <Button
                        size="sm"
                        loading={acting === `${event.id}:publish`}
                        onClick={() => void changeStatus(event, 'publish')}
                      >
                        <Send className="size-3.5" aria-hidden /> Publish
                      </Button>
                    )}
                    {event.status === 'PUBLISHED' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={acting === `${event.id}:deactivate`}
                        onClick={() => void changeStatus(event, 'deactivate')}
                      >
                        <Power className="size-3.5" aria-hidden /> Deactivate
                      </Button>
                    )}
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="ml-auto size-9 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600"
                      aria-label={`Delete ${event.title}`}
                      title="Delete event"
                      onClick={() => {
                        setDeleteError(null);
                        setToDelete(event);
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </Card>
              ))}
              <p className="px-1 pt-1 text-center text-xs text-muted-foreground">
                {data.total} event{data.total === 1 ? '' : 's'} · sorted by newest first
              </p>
            </div>
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={!!toDelete}
        title={`Delete “${toDelete?.title ?? ''}”?`}
        message="This permanently removes the event, its ticket categories, gates and promo codes. Events with bookings or scan history can't be deleted — deactivate them instead."
        confirmLabel="Delete permanently"
        danger
        loading={deleteBusy}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onClose={() => {
          if (!deleteBusy) setToDelete(null);
        }}
      />
    </>
  );
}
