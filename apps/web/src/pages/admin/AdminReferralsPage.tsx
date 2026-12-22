import { Copy, Check, RefreshCw, Share2 } from 'lucide-react';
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
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';

interface AdminReferralItem {
  id: string;
  code: string;
  ownerId: string | null;
  rewardPercent: number;
  usesCount: number;
  isActive: boolean;
  createdAt: string;
  owner: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export function AdminReferralsPage() {
  const [items, setItems] = useState<AdminReferralItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api<AdminReferralItem[]>('/admin/referrals')
      .then((res) => {
        if (cancelled) return;
        setItems(res);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Could not load referrals');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const totalUses = items.reduce((sum, r) => sum + r.usesCount, 0);
  const activeCount = items.filter((r) => r.isActive).length;

  const copyCode = (item: AdminReferralItem) => {
    void navigator.clipboard?.writeText(item.code).then(() => {
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1500);
    });
  };

  return (
    <>
      <PageHeader
        title="Referrals"
        description="Track customer referral codes, reward percentages, and redemptions."
        actions={
          <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw className={loading ? 'size-3.5 animate-spin' : 'size-3.5'} />
            Refresh
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Total codes</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-foreground">
            {items.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Active codes</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-foreground">
            {activeCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Total redemptions</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-foreground">
            {totalUses}
          </p>
        </Card>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-4">
            <ListSkeleton rows={5} />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Share2}
            title="No referral codes yet"
            text="Referral codes are generated automatically when customers open their bookings page."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Reward</TableHead>
                  <TableHead>Redemptions</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <code className="rounded bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
                          {item.code}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyCode(item)}
                          className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          aria-label={`Copy ${item.code}`}
                        >
                          {copiedId === item.id ? (
                            <Check className="size-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="size-3.5" />
                          )}
                        </button>
                      </div>
                    </TableCell>
                    <TableCell>
                      {item.owner ? (
                        <div>
                          <p className="text-xs font-semibold text-foreground">
                            {item.owner.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {item.owner.email}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs font-medium text-foreground">
                      {item.rewardPercent}%
                    </TableCell>
                    <TableCell className="text-xs font-medium text-foreground">
                      {item.usesCount}
                    </TableCell>
                    <TableCell>
                      <Badge tone={item.isActive ? 'success' : 'neutral'}>
                        {item.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(item.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </>
  );
}
