import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronRight,
  DoorOpen,
  KeyRound,
  Loader2,
  LogOut,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  UserRound,
  XCircle,
} from 'lucide-react';
import jsQR from 'jsqr';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { ScanResultBadge } from '../components/BookingBadges';
import { BrandMark } from '../components/Brand';
import { Badge, Button, Input } from '../components/ui';
import { Skeleton } from '../components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { ApiError, api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type {
  RecentScan,
  ScanResponse,
  ScanResult,
  StaffGate,
} from '../lib/types';

const RESULT_STYLE: Record<
  ScanResult,
  { tone: string; icon: typeof CheckCircle2; title: string }
> = {
  VALID: {
    tone: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
    icon: CheckCircle2,
    title: 'Valid pass — welcome in!',
  },
  ALREADY_USED: {
    tone: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
    icon: AlertTriangle,
    title: 'Already scanned',
  },
  INVALID: {
    tone: 'border-rose-400/30 bg-rose-500/15 text-rose-200',
    icon: XCircle,
    title: 'Invalid pass',
  },
  PAYMENT_PENDING: {
    tone: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
    icon: AlertTriangle,
    title: 'Payment pending',
  },
  CANCELLED: {
    tone: 'border-rose-400/30 bg-rose-500/15 text-rose-200',
    icon: XCircle,
    title: 'Ticket cancelled',
  },
  REFUNDED: {
    tone: 'border-rose-400/30 bg-rose-500/15 text-rose-200',
    icon: XCircle,
    title: 'Ticket refunded',
  },
};

export function StaffPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [gates, setGates] = useState<StaffGate[] | null>(null);
  const [gatesError, setGatesError] = useState<string | null>(null);
  const [gatesKey, setGatesKey] = useState(0);
  const [gateId, setGateId] = useState('');

  const [cameraOn, setCameraOn] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResponse | null>(null);
  const [manualToken, setManualToken] = useState('');

  const [recent, setRecent] = useState<RecentScan[] | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const lastHandledRef = useRef<{ token: string; at: number }>({ token: '', at: 0 });
  const gateIdRef = useRef(gateId);
  useEffect(() => {
    gateIdRef.current = gateId;
  }, [gateId]);

  const selectedGate = gates?.find((g) => g.id === gateId) ?? null;

  /* --------------------------- data loading --------------------------- */

  useEffect(() => {
    let cancelled = false;
    setGatesError(null);
    api<StaffGate[]>('/staff/gates')
      .then((res) => {
        if (cancelled) return;
        setGates(res);
        setGateId((current) => {
          if (res.some((g) => g.id === current)) return current;
          return res[0]?.id ?? '';
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setGates([]);
        setGatesError(err instanceof ApiError ? err.message : 'Could not load your gates');
      });
    return () => {
      cancelled = true;
    };
  }, [gatesKey]);

  const loadRecent = useCallback(() => {
    api<RecentScan[]>('/staff/scans?limit=12')
      .then((res) => setRecent(res))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    loadRecent();
  }, [loadRecent]);

  /* ---------------------------- scan logic ---------------------------- */

  const submitScan = useCallback(
    async (rawToken: string) => {
      const token = rawToken.trim();
      const currentGateId = gateIdRef.current;
      if (!token) return;
      if (!currentGateId) {
        setScanError('Select a gate before scanning passes.');
        return;
      }
      if (busyRef.current) return;
      busyRef.current = true;
      setScanBusy(true);
      setScanError(null);
      try {
        const res = await api<ScanResponse>('/staff/scan', {
          method: 'POST',
          body: {
            token,
            gateId: currentGateId,
            deviceInfo:
              typeof navigator !== 'undefined'
                ? navigator.userAgent.slice(0, 180)
                : undefined,
          },
        });
        setResult(res);
        setManualToken('');
        if (res.result === 'VALID') {
          try {
            navigator.vibrate?.(120);
          } catch {
            // vibration is optional
          }
        }
        loadRecent();
      } catch (err) {
        setScanError(
          err instanceof ApiError ? err.message : 'Scan failed — check your connection',
        );
      } finally {
        busyRef.current = false;
        setScanBusy(false);
      }
    },
    [loadRecent],
  );

  const stopCamera = useCallback(() => {
    if (loopRef.current !== null) {
      window.clearInterval(loopRef.current);
      loopRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
    setCameraStarting(false);
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    setScanError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access is not available in this browser. Enter the pass code manually below.',
      );
      return;
    }
    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }
      setCameraOn(true);
      setCameraStarting(false);

      if (loopRef.current !== null) window.clearInterval(loopRef.current);
      loopRef.current = window.setInterval(() => {
        const v = videoRef.current;
        const canvas = canvasRef.current;
        if (!v || !canvas || busyRef.current) return;
        if (v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) return;
        const width = 480;
        const height = Math.round((v.videoHeight / v.videoWidth) * width);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(v, 0, 0, width, height);
        const image = ctx.getImageData(0, 0, width, height);
        let code: { data: string } | null = null;
        try {
          code = jsQR(image.data, image.width, image.height, {
            inversionAttempts: 'dontInvert',
          });
        } catch {
          code = null;
        }
        const text = code?.data?.trim();
        if (!text || text.length < 4) return;
        const now = Date.now();
        const last = lastHandledRef.current;
        if (last.token === text && now - last.at < 3500) return;
        lastHandledRef.current = { token: text, at: now };
        void submitScan(text);
      }, 280);
    } catch (err) {
      setCameraStarting(false);
      const name = (err as { name?: string }).name;
      setCameraError(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Camera permission was denied. Allow camera access in your browser settings, or enter the pass code manually below.'
          : name === 'NotFoundError'
            ? 'No camera was found on this device. You can still enter the pass code manually below.'
            : 'Could not start the camera. You can still enter the pass code manually below.',
      );
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setCameraOn(false);
    }
  };

  // Always release the camera when leaving the panel.
  useEffect(() => {
    return () => {
      if (loopRef.current !== null) window.clearInterval(loopRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const onManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (manualToken.trim().length < 4) {
      setScanError('Enter the full pass code (at least 4 characters).');
      return;
    }
    void submitScan(manualToken);
  };

  const activeGateCount = (gates ?? []).length;
  const style = result ? RESULT_STYLE[result.result] : null;
  const ResultIcon = style?.icon ?? CheckCircle2;

  return (
    <div className="relative min-h-dvh overflow-hidden bg-ink-950 text-white">
      <div
        aria-hidden
        className="pointer-events-none fixed -top-48 left-1/2 h-[32rem] w-[44rem] -translate-x-1/2 rounded-full bg-spot-500/20 blur-[110px]"
      />
      <div aria-hidden className="dot-grid pointer-events-none fixed inset-0 opacity-30" />

      <header className="relative z-10 mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5">
        <Link to="/" className="flex min-w-0 items-center gap-2.5">
          <BrandMark className="size-10" />
          <span className="leading-tight">
            <span className="block text-sm font-extrabold tracking-tight">Spotlight</span>
            <span className="block text-[9px] font-bold tracking-[0.18em] text-spot-300 uppercase">
              Staff panel
            </span>
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-1">
          <Link
            to="/account"
            className="grid size-9 place-items-center rounded-xl text-white/60 transition hover:bg-white/10 hover:text-white"
            aria-label="Account settings"
            title="Account settings"
          >
            <UserRound className="size-4.5" aria-hidden />
          </Link>
          <button
            type="button"
            onClick={() => {
              // Full navigation clears all in-memory app state after the session ends.
              void logout().then(() => window.location.assign('/login'));
            }}
            className="grid size-9 cursor-pointer place-items-center rounded-xl text-white/60 transition hover:bg-rose-500/15 hover:text-rose-300"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="size-4.5" aria-hidden />
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-2xl px-4 pt-2 pb-16 sm:px-6 sm:pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold tracking-[0.18em] text-spot-300 uppercase">
            {user?.role === 'ADMIN' ? 'Admin preview' : 'Gate staff'}
          </span>
          {gates && (
            <Badge className="border-none bg-white/[0.08] text-white/70">
              <span
                className={`size-1.5 rounded-full ${activeGateCount > 0 ? 'bg-emerald-400' : 'bg-amber-400'}`}
                aria-hidden
              />
              {activeGateCount > 0 ? 'Ready for scanning' : 'Awaiting a gate'}
            </Badge>
          )}
        </div>
        <h1 className="mt-2 text-[1.75rem] leading-tight font-extrabold tracking-tight sm:text-3xl">
          Hi, {user?.name.split(/\s+/)[0] ?? 'there'}
        </h1>
        <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-white/50">
          {user?.role === 'ADMIN'
            ? 'Scan passes at any active gate of a published event, or hand a device to gate staff with their own assigned gates.'
            : 'Pick your gate, then scan each guest’s QR pass or type the pass code manually.'}
        </p>

        {/* Gate picker */}
        {gatesError && (
          <div
            role="alert"
            className="mt-5 flex flex-col gap-3 rounded-2xl border border-rose-400/25 bg-rose-500/10 px-4 py-3.5 text-sm text-rose-200 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between"
          >
            <span className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {gatesError}
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="w-fit border border-white/15 text-white hover:bg-white/10 hover:text-white"
              onClick={() => setGatesKey((k) => k + 1)}
            >
              <RefreshCw className="size-3.5" aria-hidden /> Retry
            </Button>
          </div>
        )}

        {gates === null && !gatesError && (
          <div className="mt-6 space-y-3" aria-label="Loading scanner">
            <Skeleton className="h-14 w-full rounded-2xl bg-white/[0.07]" />
            <Skeleton className="h-72 w-full rounded-3xl bg-white/[0.07]" />
          </div>
        )}

        {gates && gates.length === 0 && !gatesError && (
          <div className="mt-6 flex flex-col items-center rounded-2xl border border-white/15 bg-white/[0.03] px-5 py-10 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-white/[0.06] text-spot-300">
              <DoorOpen className="size-5" aria-hidden />
            </span>
            <p className="mt-4 text-sm font-bold text-white">No gates to scan yet</p>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-white/50">
              {user?.role === 'ADMIN'
                ? 'Publish an event with at least one active gate to start scanning. Open Events to add gates.'
                : 'No gates assigned yet. Ask your event admin to assign you to a gate.'}
            </p>
            {user?.role === 'ADMIN' && (
              <Button size="sm" className="mt-4" onClick={() => navigate('/admin/events')}>
                Go to Events
              </Button>
            )}
          </div>
        )}

        {gates && gates.length > 0 && (
          <>
            {/* Gate selector */}
            <section className="mt-5 rounded-2xl border border-white/10 bg-white/[0.05] p-4">
              {gates.length > 1 ? (
                <div className="grid gap-2">
                  <label
                    htmlFor="scanner-gate"
                    className="text-[10px] font-bold tracking-[0.16em] text-spot-300 uppercase"
                  >
                    Scanning at
                  </label>
                  <Select value={gateId} onValueChange={setGateId}>
                    <SelectTrigger
                      id="scanner-gate"
                      className="h-11 w-full border-white/15 bg-ink-950/50 text-white data-[placeholder]:text-white/40 [&_svg]:text-white/50"
                    >
                      <SelectValue placeholder="Choose a gate" />
                    </SelectTrigger>
                    <SelectContent position="popper" className="max-h-72">
                      {gates.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name} · {g.event.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold tracking-[0.16em] text-spot-300 uppercase">
                      Scanning at
                    </p>
                    <p className="mt-1 truncate text-sm font-bold text-white">
                      {selectedGate?.name ?? gates[0].name}
                    </p>
                  </div>
                  <Badge className="border-none bg-spot-400/15 text-spot-200">
                    <DoorOpen className="size-3.5" aria-hidden />
                    {gates[0].name}
                  </Badge>
                </div>
              )}
              {selectedGate && (
                <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-white/45">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="size-3.5" aria-hidden />
                    {formatDateTime(selectedGate.event.startsAt)}
                  </span>
                  <span aria-hidden>·</span>
                  <span className="truncate">
                    {selectedGate.event.title} — {selectedGate.event.venueName},{' '}
                    {selectedGate.event.city}
                  </span>
                </p>
              )}
            </section>

            {/* Scanner card */}
            <section className="relative mt-4 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.08] via-white/[0.04] to-spot-500/[0.08] p-5 shadow-2xl shadow-black/20 sm:p-6">
              <div
                aria-hidden
                className="pointer-events-none absolute -top-24 -right-20 size-60 rounded-full bg-spot-500/25 blur-3xl"
              />
              <div className="relative">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-spot-400/25 bg-spot-400/10 px-2.5 py-1 text-[10px] font-bold tracking-[0.16em] text-spot-200 uppercase">
                    <QrCode className="size-3.5" aria-hidden /> Camera check-in
                  </span>
                  {scanBusy && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-spot-200">
                      <Loader2 className="size-3.5 animate-spin" aria-hidden /> Checking pass…
                    </span>
                  )}
                </div>

                {/* Camera viewfinder */}
                <div className="mt-4 flex flex-col items-center">
                  <div className="relative aspect-square w-full max-w-[300px] overflow-hidden rounded-3xl border border-white/10 bg-ink-950/70">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className={`size-full object-cover ${cameraOn ? 'block' : 'hidden'}`}
                    />
                    <canvas ref={canvasRef} className="hidden" aria-hidden />
                    {!cameraOn && (
                      <div className="absolute inset-0 grid place-items-center p-6 text-center">
                        <div>
                          <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-white/[0.06] text-spot-300">
                            <Camera className="size-7" aria-hidden />
                          </span>
                          <p className="mt-3 text-sm font-bold text-white">
                            Scan a guest’s QR pass
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-white/45">
                            Point the rear camera at the QR on the guest’s ticket or PDF.
                          </p>
                        </div>
                      </div>
                    )}
                    {/* Viewfinder brackets + laser line while the camera is live */}
                    <span className="pointer-events-none absolute top-4 left-4 size-7 rounded-tl-xl border-t-2 border-l-2 border-spot-300/90" />
                    <span className="pointer-events-none absolute top-4 right-4 size-7 rounded-tr-xl border-t-2 border-r-2 border-spot-300/90" />
                    <span className="pointer-events-none absolute bottom-4 left-4 size-7 rounded-bl-xl border-b-2 border-l-2 border-spot-300/90" />
                    <span className="pointer-events-none absolute right-4 bottom-4 size-7 rounded-br-xl border-r-2 border-b-2 border-spot-300/90" />
                    {cameraOn && (
                      <span className="pointer-events-none absolute inset-x-8 top-1/2 h-px bg-gradient-to-r from-transparent via-spot-300 to-transparent shadow-[0_0_12px_2px_rgba(165,107,245,0.6)] motion-safe:animate-pulse" />
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    {cameraOn ? (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={stopCamera}
                        className="min-w-40"
                      >
                        <CameraOff className="size-4" aria-hidden /> Stop camera
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        onClick={() => void startCamera()}
                        loading={cameraStarting}
                        className="min-w-40"
                      >
                        <Camera className="size-4" aria-hidden /> Start camera
                      </Button>
                    )}
                  </div>
                  {cameraError && (
                    <p
                      role="alert"
                      className="mt-3 max-w-md rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2.5 text-center text-xs leading-relaxed text-amber-200"
                    >
                      {cameraError}
                    </p>
                  )}
                </div>

                {/* Manual entry */}
                <form onSubmit={onManualSubmit} className="mt-5 border-t border-white/[0.08] pt-4">
                  <label
                    htmlFor="manual-pass-code"
                    className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.16em] text-white/45 uppercase"
                  >
                    <KeyRound className="size-3.5" aria-hidden /> Manual pass code
                  </label>
                  <div className="mt-2 flex gap-2">
                    <Input
                      id="manual-pass-code"
                      value={manualToken}
                      onChange={(e) => setManualToken(e.target.value)}
                      placeholder="Paste or type the pass code from the ticket"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={200}
                      className="h-11 border-white/15 bg-ink-950/50 font-mono text-xs text-white placeholder:text-white/30"
                    />
                    <Button
                      type="submit"
                      loading={scanBusy}
                      disabled={manualToken.trim().length < 4}
                      className="h-11 shrink-0"
                    >
                      <ScanLine className="size-4" aria-hidden /> Scan
                    </Button>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-white/35">
                    Works without a camera — the code is printed under every QR on the
                    ticket and PDF.
                  </p>
                </form>

                {scanError && (
                  <p
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
                  >
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {scanError}
                  </p>
                )}
              </div>
            </section>

            {/* Scan result */}
            {result && style && (
              <section
                role="status"
                aria-live="assertive"
                className={`mt-4 rounded-3xl border p-5 sm:p-6 ${style.tone}`}
              >
                <div className="flex items-start gap-3.5">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10">
                    <ResultIcon className="size-6" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-extrabold tracking-tight sm:text-xl">
                      {style.title}
                    </p>
                    {result.message && result.message !== style.title && (
                      <p className="mt-0.5 text-sm leading-relaxed opacity-85">
                        {result.message}
                      </p>
                    )}
                    {result.result === 'ALREADY_USED' && result.previouslyScannedAt && (
                      <p className="mt-1 text-xs opacity-75">
                        First scanned at {result.previouslyScannedGate ?? 'a gate'} on{' '}
                        {formatDateTime(result.previouslyScannedAt)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setResult(null)}
                    className="shrink-0 cursor-pointer rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white/75 transition hover:bg-white/10 hover:text-white"
                  >
                    Next guest
                  </button>
                </div>

                {result.booking && result.ticket && (
                  <dl className="mt-4 grid gap-2.5 rounded-2xl bg-black/20 p-3.5 text-xs sm:grid-cols-2">
                    <div className="min-w-0">
                      <dt className="text-[10px] font-bold tracking-[0.14em] uppercase opacity-55">
                        Booking
                      </dt>
                      <dd className="mt-0.5 font-mono font-bold">{result.booking.bookingCode}</dd>
                      <dd className="mt-0.5 truncate opacity-80">{result.booking.customerName}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] font-bold tracking-[0.14em] uppercase opacity-55">
                        Pass
                      </dt>
                      <dd className="mt-0.5 font-bold">
                        {result.ticket.categoryName} · Pass #{result.ticket.attendeeIndex}
                      </dd>
                      <dd className="mt-0.5 opacity-80">
                        Admits {result.ticket.admitCount} · {result.gate.name}
                      </dd>
                    </div>
                  </dl>
                )}
              </section>
            )}

            {/* Recent scans */}
            <section className="mt-7">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-sm font-extrabold tracking-tight text-white/90">
                  Your recent scans
                </h2>
                <button
                  type="button"
                  onClick={loadRecent}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-white/50 transition hover:bg-white/10 hover:text-white"
                >
                  <RefreshCw className="size-3.5" aria-hidden /> Refresh
                </button>
              </div>
              {recent === null ? (
                <Skeleton className="h-24 w-full rounded-2xl bg-white/[0.06]" />
              ) : recent.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-6 text-center text-xs leading-relaxed text-white/45">
                  Scans you make at the gate will be listed here for quick reference.
                </div>
              ) : (
                <ul className="space-y-2">
                  {recent.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-start justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.045] px-3.5 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <ScanResultBadge result={s.result} />
                          <span className="font-mono text-[10px] font-semibold text-white/55">
                            {s.bookingCode ?? 'Unknown code'}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-white/80">
                          {s.customerName ?? s.message ?? 'Unrecognised pass'}
                          {s.categoryName ? (
                            <span className="font-normal text-white/45">
                              {' '}
                              · {s.categoryName}
                              {s.attendeeIndex ? ` #${s.attendeeIndex}` : ''}
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-white/35">
                          {s.gateName} · {s.eventTitle}
                        </p>
                      </div>
                      <span className="shrink-0 pt-0.5 text-[10px] whitespace-nowrap text-white/40">
                        {formatDateTime(s.scannedAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <Link
              to="/account"
              className="mt-7 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.035] px-4 py-3.5 text-sm font-semibold text-white/70 transition hover:border-white/20 hover:bg-white/[0.06] hover:text-white"
            >
              <span className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-lg bg-white/[0.07] text-spot-300">
                  <UserRound className="size-4" aria-hidden />
                </span>
                Account &amp; password settings
              </span>
              <ChevronRight className="size-4 shrink-0 text-white/35" aria-hidden />
            </Link>

            {user?.role === 'ADMIN' && (
              <Button
                variant="ghost"
                className="mt-3 w-full border border-white/10 text-white/75 hover:bg-white/10 hover:text-white"
                onClick={() => navigate('/admin')}
              >
                <ArrowLeft className="size-4" aria-hidden /> Back to Admin console
              </Button>
            )}
          </>
        )}

        <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-[11px] text-white/30">
          <ShieldCheck className="size-3.5" aria-hidden /> Every pass is validated once on
          the server — duplicates are rejected automatically.
        </p>
      </main>
    </div>
  );
}
