import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Printer,
  QrCode,
  Search,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import QRCode from 'qrcode';
import { TicketQr } from '../../components/TicketQr';
import {
  Badge,
  Button,
  ErrorBanner,
  Field,
  Input,
  Spinner,
} from '../../components/ui';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/card';
import { Separator } from '../../components/ui/separator';
import { PageHeader } from '../../layouts/AdminLayout';
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';

interface SingleQrResponse {
  code: string;
  qrUrl: string;
  signature: string;
  assigned: boolean;
  ticket: {
    id: string;
    status: string;
    scannedAt: string | null;
    scannedGate: { name: string } | null;
    ticketCategory: { name: string; admitCount: number };
    booking: {
      id: string;
      bookingCode: string;
      customerName: string;
      status: string;
    };
    event: {
      id: string;
      title: string;
      startsAt: string;
      venueName: string;
    };
  } | null;
}

interface BatchQrItem {
  code: string;
  qrUrl: string;
  assigned: boolean;
  status: string;
  bookingCode: string | null;
}

interface BatchQrResponse {
  from: number;
  to: number;
  count: number;
  items: BatchQrItem[];
}

function statusBadgeTone(
  status: string,
): 'success' | 'warning' | 'info' | 'danger' | 'neutral' {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'USED':
      return 'info';
    case 'UNASSIGNED':
      return 'warning';
    case 'CANCELLED':
    case 'REFUNDED':
    case 'INVALID':
      return 'danger';
    default:
      return 'neutral';
  }
}

function BatchTag({ item }: { item: BatchQrItem }) {
  const [src, setSrc] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(item.qrUrl, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#120a24', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [item.qrUrl]);

  return (
    <div className="flex break-inside-avoid flex-col items-center rounded-xl border border-border bg-white p-3 text-center text-[#120a24] shadow-xs print:rounded-lg print:border-neutral-300 print:shadow-none">
      {src ? (
        <img
          src={src}
          alt={item.code}
          className="aspect-square w-full max-w-[160px] object-contain"
        />
      ) : (
        <div className="aspect-square w-full max-w-[160px] animate-pulse rounded bg-neutral-100" />
      )}
      <p className="mt-2 font-mono text-sm font-extrabold tracking-wider">
        {item.code}
      </p>
      <p className="mt-0.5 text-[10px] font-semibold tracking-widest text-neutral-500 uppercase">
        Spotlight Live
      </p>
      <span className="mt-1.5 print:hidden">
        <Badge tone={statusBadgeTone(item.status)}>
          {item.status === 'UNASSIGNED' ? 'Unassigned' : item.status}
        </Badge>
      </span>
    </div>
  );
}

export function AdminQrGeneratorPage() {
  const [codeInput, setCodeInput] = useState('SPTGCD01');
  const [single, setSingle] = useState<SingleQrResponse | null>(null);
  const [singleBusy, setSingleBusy] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [fromInput, setFromInput] = useState('1');
  const [toInput, setToInput] = useState('20');
  const [batch, setBatch] = useState<BatchQrResponse | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);

  const lookupSingle = async (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = codeInput.trim();
    if (!trimmed) return;
    setSingleBusy(true);
    setSingleError(null);
    setCopied(false);
    try {
      const res = await api<SingleQrResponse>(
        `/admin/tickets/qr?code=${encodeURIComponent(trimmed)}`,
      );
      setSingle(res);
      setCodeInput(res.code);
    } catch (err) {
      setSingle(null);
      setSingleError(
        err instanceof ApiError ? err.message : 'Could not generate QR code.',
      );
    } finally {
      setSingleBusy(false);
    }
  };

  useEffect(() => {
    void lookupSingle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyUrl = async () => {
    if (!single) return;
    await navigator.clipboard.writeText(single.qrUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadPng = async () => {
    if (!single) return;
    const dataUrl = await QRCode.toDataURL(single.qrUrl, {
      width: 1024,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#120a24', light: '#ffffff' },
    });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${single.code}.png`;
    a.click();
  };

  const generateBatch = async (e: FormEvent) => {
    e.preventDefault();
    const from = Number.parseInt(fromInput, 10);
    const to = Number.parseInt(toInput, 10);
    if (!Number.isFinite(from) || !Number.isFinite(to)) {
      setBatchError('Enter valid start and end numbers.');
      return;
    }
    setBatchBusy(true);
    setBatchError(null);
    try {
      const res = await api<BatchQrResponse>('/admin/tickets/qr/batch', {
        method: 'POST',
        body: { from, to },
      });
      setBatch(res);
    } catch (err) {
      setBatch(null);
      setBatchError(
        err instanceof ApiError ? err.message : 'Could not generate batch.',
      );
    } finally {
      setBatchBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          title="QR Code Generator"
          description="Generate deterministic, signed QR tags for SPTGCD01 to SPTGCD2000+. Each code always maps to the exact same QR code before and after purchase."
        />
      </div>

      {/* Single Code Generator */}
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <QrCode className="size-4 text-spot-600" aria-hidden />
            Single code generator
          </CardTitle>
          <CardDescription>
            Enter any code (e.g. <code>SPTGCD01</code>, <code>SPTGCD2000</code>, or just a
            number like <code>42</code>) to get its permanent signed QR code and live status.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={lookupSingle} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field label="Ticket code" className="max-w-xs flex-1">
              <Input
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="SPTGCD01"
                className="font-mono uppercase"
              />
            </Field>
            <Button type="submit" disabled={singleBusy}>
              {singleBusy ? <Spinner className="size-4" /> : <Search className="size-4" aria-hidden />}
              Generate QR
            </Button>
          </form>

          {singleError && <ErrorBanner message={singleError} />}

          {single && (
            <div className="flex flex-col gap-6 rounded-xl border border-border bg-muted/30 p-5 sm:flex-row sm:items-center">
              <div className="mx-auto shrink-0 rounded-2xl border border-border bg-white p-3 shadow-xs sm:mx-0">
                <TicketQr token={single.qrUrl} size={184} />
              </div>

              <div className="min-w-0 flex-1 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-2xl font-extrabold tracking-tight text-foreground">
                    {single.code}
                  </span>
                  <Badge tone={statusBadgeTone(single.ticket?.status ?? 'UNASSIGNED')}>
                    {single.ticket ? single.ticket.status : 'Not purchased yet'}
                  </Badge>
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Signed QR URL</p>
                  <p className="break-all rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground">
                    {single.qrUrl}
                  </p>
                </div>

                {single.ticket ? (
                  <div className="space-y-1 rounded-lg border border-border bg-background p-3 text-xs">
                    <p className="font-semibold text-foreground">
                      {single.ticket.event.title} · {single.ticket.ticketCategory.name}
                    </p>
                    <p className="text-muted-foreground">
                      Buyer: {single.ticket.booking.customerName} · Booking{' '}
                      <Link
                        to={`/admin/bookings/${single.ticket.booking.id}`}
                        className="font-semibold text-spot-600 hover:underline"
                      >
                        {single.ticket.booking.bookingCode}
                      </Link>
                    </p>
                    {single.ticket.scannedAt && (
                      <p className="text-muted-foreground">
                        Scanned {formatDateTime(single.ticket.scannedAt)}
                        {single.ticket.scannedGate ? ` at ${single.ticket.scannedGate.name}` : ''}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    This tag is pre-printable right now. It will only become valid for one-time
                    gate entry once assigned to a confirmed purchase.
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button type="button" size="sm" onClick={downloadPng}>
                    <Download className="size-4" aria-hidden />
                    Download PNG
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={copyUrl}>
                    {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                    {copied ? 'Copied' : 'Copy URL'}
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a href={single.qrUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="size-4" aria-hidden />
                      Preview tag page
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Separator className="print:hidden" />

      {/* Batch Printable Sheet */}
      <Card className="print:border-0 print:bg-transparent print:shadow-none">
        <CardHeader className="print:hidden">
          <CardTitle className="flex items-center gap-2 text-base">
            <Printer className="size-4 text-spot-600" aria-hidden />
            Batch printable sheet (up to 500 tags per sheet)
          </CardTitle>
          <CardDescription>
            Generate a printable sheet for any range (e.g. <code>1–500</code>,{' '}
            <code>501–1000</code>, <code>1001–1500</code>, <code>1501–2000</code>).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 print:p-0">
          <form
            onSubmit={generateBatch}
            className="flex flex-wrap items-end gap-3 print:hidden"
          >
            <Field label="From #" className="w-28">
              <Input
                type="number"
                min={1}
                max={999999}
                value={fromInput}
                onChange={(e) => setFromInput(e.target.value)}
              />
            </Field>
            <Field label="To #" className="w-28">
              <Input
                type="number"
                min={1}
                max={999999}
                value={toInput}
                onChange={(e) => setToInput(e.target.value)}
              />
            </Field>
            <Button type="submit" disabled={batchBusy}>
              {batchBusy ? <Spinner className="size-4" /> : <QrCode className="size-4" aria-hidden />}
              Generate sheet
            </Button>
            {batch && (
              <Button
                type="button"
                variant="outline"
                onClick={() => window.print()}
              >
                <Printer className="size-4" aria-hidden />
                Print {batch.count} tags
              </Button>
            )}
          </form>

          {batchError && <ErrorBanner message={batchError} />}

          {batch && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground print:hidden">
                Showing {batch.count} tags: <strong className="font-mono">{batch.items[0]?.code}</strong>{' '}
                to <strong className="font-mono">{batch.items[batch.items.length - 1]?.code}</strong>
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 print:grid-cols-4 print:gap-2">
                {batch.items.map((item) => (
                  <BatchTag key={item.code} item={item} />
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
