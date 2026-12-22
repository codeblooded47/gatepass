import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { BrandMark } from '../components/Brand';
import { Badge, Button, PageLoader } from '../components/ui';
import { Card, CardContent } from '../components/ui/card';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';

interface VerifyResult {
  valid: boolean;
  authentic: boolean;
  code: string;
  status: string;
  message: string;
  event?: {
    title: string;
    startsAt: string;
    venueName: string;
    city: string;
  } | null;
  category?: {
    name: string;
    admitCount: number;
  } | null;
  scannedAt?: string | null;
  scannedGate?: string | null;
}

export function TicketVerifyPage() {
  const { code = '' } = useParams();
  const [searchParams] = useSearchParams();
  const sig = searchParams.get('sig') ?? '';
  const [data, setData] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    api<VerifyResult>(
      `/tickets/verify/${encodeURIComponent(code)}?sig=${encodeURIComponent(sig)}`,
    )
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to verify pass right now.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [code, sig]);

  if (!data && !error) return <PageLoader />;

  const isActive = data?.status === 'ACTIVE';
  const isUnassigned = data?.status === 'UNASSIGNED';
  const isUsed = data?.status === 'USED';
  const isBadSig = !data?.authentic;

  return (
    <main className="mx-auto flex min-h-[70dvh] w-full max-w-lg flex-col items-center justify-center px-4 py-12">
      <Link to="/" className="mb-6 flex items-center gap-2.5">
        <BrandMark className="size-10" />
        <span className="text-base font-extrabold tracking-tight text-ink-950 dark:text-white">
          Spotlight
        </span>
      </Link>

      <Card className="w-full rounded-2xl border-border bg-card shadow-sm">
        <CardContent className="space-y-5 p-6 text-center sm:p-8">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-muted">
            {error || isBadSig ? (
              <XCircle className="size-7 text-rose-600" aria-hidden />
            ) : isActive ? (
              <CheckCircle2 className="size-7 text-emerald-600" aria-hidden />
            ) : isUnassigned ? (
              <ShieldAlert className="size-7 text-amber-600" aria-hidden />
            ) : isUsed ? (
              <ShieldCheck className="size-7 text-sky-600" aria-hidden />
            ) : (
              <Ticket className="size-7 text-rose-600" aria-hidden />
            )}
          </div>

          <div className="space-y-2">
            <p className="font-mono text-sm font-bold tracking-widest text-spot-600 uppercase dark:text-spot-300">
              {data?.code ?? code.toUpperCase()}
            </p>
            <div>
              {error ? (
                <Badge tone="danger">Verification error</Badge>
              ) : isActive ? (
                <Badge tone="success">Valid pass</Badge>
              ) : isUnassigned ? (
                <Badge tone="warning">Not yet purchased</Badge>
              ) : isUsed ? (
                <Badge tone="info">Already used</Badge>
              ) : isBadSig ? (
                <Badge tone="danger">Invalid QR signature</Badge>
              ) : (
                <Badge tone="danger">{data?.status.replace(/_/g, ' ')}</Badge>
              )}
            </div>
            <p className="pt-1 text-sm leading-relaxed text-muted-foreground">
              {error ?? data?.message}
            </p>
          </div>

          {data?.event && (
            <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-4 text-left text-sm">
              <p className="font-bold text-ink-950 dark:text-white">{data.event.title}</p>
              {data.category && (
                <p className="text-xs font-medium text-spot-700 dark:text-spot-300">
                  {data.category.name} · Admits {data.category.admitCount}
                </p>
              )}
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarDays className="size-3.5 shrink-0" aria-hidden />
                {formatDateTime(data.event.startsAt)}
              </p>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <MapPin className="size-3.5 shrink-0" aria-hidden />
                {data.event.venueName}, {data.event.city}
              </p>
            </div>
          )}

          {isUsed && data?.scannedAt && (
            <p className="text-xs text-muted-foreground">
              Checked in on {formatDateTime(data.scannedAt)}
              {data.scannedGate ? ` at ${data.scannedGate}` : ''}
            </p>
          )}

          <div className="pt-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/">
                <ArrowLeft className="size-4" aria-hidden />
                Back to events
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
