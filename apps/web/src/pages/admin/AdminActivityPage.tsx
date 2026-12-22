import { RefreshCw, ScrollText } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  ListSkeleton,
} from '../../components/ui';
import { Card } from '../../components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { PageHeader } from '../../layouts/AdminLayout';
import { PaginationFooter } from './shared';
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { ActivityLogItem, Paginated } from '../../lib/types';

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
  if (action.includes('published') || action.includes('created') || action.includes('assigned')) {
    return 'success';
  }
  return 'neutral';
}

function summarizeMetadata(metadata: Record<string, unknown> | null): string {
  if (!metadata) return '—';
  const entries = Object.entries(metadata).filter(([, v]) => v !== null && v !== undefined);
  if (entries.length === 0) return '—';
  return entries
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join(' · ');
}

function Actor({ log }: { log: ActivityLogItem }) {
  if (!log.actor) {
    return <span className="text-xs text-muted-foreground">Unauthenticated</span>;
  }
  return (
    <>
      <p className="text-xs font-semibold text-foreground">{log.actor.name}</p>
      <p className="text-[11px] break-all text-muted-foreground sm:break-normal">
        {log.actor.role} · {log.actor.email}
      </p>
    </>
  );
}

export function AdminActivityPage() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<ActivityLogItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api<Paginated<ActivityLogItem>>(`/admin/activity-logs?page=${page}&limit=25`)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Could not load activity logs');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, reloadKey]);

  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Security"
        title="Activity logs"
        description="An audit trail of sign-ins, lockouts, session revocations and every change made by admins and staff."
        actions={
          <Button variant="outline" onClick={reload} loading={loading}>
            <RefreshCw className="size-4" aria-hidden /> Refresh
          </Button>
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      {loading && !data ? (
        <ListSkeleton rows={5} />
      ) : data && items.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="No activity recorded yet"
          text="Actions like sign-ins, event changes and staff updates will show up here."
        />
      ) : data ? (
        <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          {/* Desktop table */}
          <Card className="hidden gap-0 overflow-hidden rounded-xl p-0 md:block">
            <div className="overflow-x-auto">
              <Table className="min-w-[820px]">
                <TableHeader>
                  <TableRow className="bg-tile hover:bg-tile">
                    <TableHead className="h-9 pl-5 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                      Action
                    </TableHead>
                    <TableHead className="h-9 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                      Actor
                    </TableHead>
                    <TableHead className="h-9 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                      Details
                    </TableHead>
                    <TableHead className="h-9 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                      IP address
                    </TableHead>
                    <TableHead className="h-9 pr-5 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                      When
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((log) => {
                    const summary = summarizeMetadata(log.metadata);
                    return (
                      <TableRow key={log.id} className="border-black/[0.05] align-top">
                        <TableCell className="py-3 pr-3 pl-5 whitespace-nowrap">
                          <Badge tone={actionTone(log.action)} className="font-mono">
                            {log.action}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[200px] py-3 pr-3 whitespace-normal">
                          <Actor log={log} />
                        </TableCell>
                        <TableCell className="max-w-[280px] py-3 pr-3 whitespace-normal">
                          {log.entityType && (
                            <p className="text-[11px] font-medium text-foreground/80">
                              {log.entityType}
                              {log.entityId ? (
                                <span className="font-mono text-muted-foreground">
                                  {' '}
                                  …{log.entityId.slice(-6)}
                                </span>
                              ) : null}
                            </p>
                          )}
                          <p
                            className="truncate font-mono text-[10px] text-muted-foreground"
                            title={summary}
                          >
                            {summary}
                          </p>
                        </TableCell>
                        <TableCell className="py-3 pr-3 font-mono text-[11px] whitespace-nowrap text-muted-foreground">
                          {log.ip ?? '—'}
                        </TableCell>
                        <TableCell className="py-3 pr-5 text-[11px] whitespace-nowrap text-muted-foreground">
                          {formatDateTime(log.createdAt)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <PaginationFooter
              page={data.page}
              totalPages={data.totalPages}
              total={data.total}
              loading={loading}
              noun="log"
              onPrev={() => setPage((p) => Math.max(1, p - 1))}
              onNext={() => setPage((p) => p + 1)}
              className="border-t border-black/[0.05] px-5 py-2.5"
            />
          </Card>

          {/* Mobile log cards */}
          <div className="space-y-3 md:hidden">
            {items.map((log) => {
              const summary = summarizeMetadata(log.metadata);
              return (
                <Card key={log.id} className="gap-0 rounded-xl p-0">
                  <div className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone={actionTone(log.action)} className="font-mono">
                        {log.action}
                      </Badge>
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                    <div className="mt-2.5 text-xs">
                      <Actor log={log} />
                    </div>
                    {(log.entityType || summary !== '—') && (
                      <div className="mt-3 rounded-lg bg-tile p-3 text-xs">
                        {log.entityType && (
                          <p className="text-[11px] font-semibold text-foreground/80">
                            {log.entityType}
                            {log.entityId && (
                              <span className="ml-1 font-mono font-normal text-muted-foreground">
                                …{log.entityId.slice(-6)}
                              </span>
                            )}
                          </p>
                        )}
                        <p className="mt-0.5 font-mono text-[10px] leading-relaxed break-words text-muted-foreground">
                          {summary}
                        </p>
                      </div>
                    )}
                    <p className="mt-2.5 text-[11px] text-muted-foreground">
                      IP <span className="font-mono text-foreground/80">{log.ip ?? '—'}</span>
                    </p>
                  </div>
                </Card>
              );
            })}
            <Card className="gap-0 rounded-xl p-0">
              <PaginationFooter
                page={data.page}
                totalPages={data.totalPages}
                total={data.total}
                loading={loading}
                noun="log"
                onPrev={() => setPage((p) => Math.max(1, p - 1))}
                onNext={() => setPage((p) => p + 1)}
                className="px-4 py-3"
              />
            </Card>
          </div>
        </div>
      ) : null}
    </>
  );
}

