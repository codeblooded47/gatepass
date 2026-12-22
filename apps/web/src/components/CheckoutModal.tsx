import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, api } from '../lib/api';
import { formatINR } from '../lib/format';
import { loadRazorpay } from '../lib/razorpay';
import type {
  BookingCreateResponse,
  BookingQuote,
  User,
} from '../lib/types';
import { Modal } from './Modal';
import { Button, ErrorBanner, Field, Input } from './ui';

const BIHAR_DISTRICTS = [
  'Araria',
  'Arwal',
  'Aurangabad',
  'Banka',
  'Begusarai',
  'Bhagalpur',
  'Bhojpur',
  'Buxar',
  'Darbhanga',
  'East Champaran',
  'Gaya',
  'Gopalganj',
  'Jamui',
  'Jehanabad',
  'Kaimur',
  'Katihar',
  'Khagaria',
  'Kishanganj',
  'Lakhisarai',
  'Madhepura',
  'Madhubani',
  'Munger',
  'Muzaffarpur',
  'Nalanda',
  'Nawada',
  'Patna',
  'Purnia',
  'Rohtas',
  'Saharsa',
  'Samastipur',
  'Saran',
  'Sheikhpura',
  'Sheohar',
  'Sitamarhi',
  'Siwan',
  'Supaul',
  'Vaishali',
  'West Champaran',
] as const;

interface PaymentStage {
  bookingId: string;
  bookingCode: string;
  accessToken?: string;
  orderId: string;
  amountPaise: number;
  currency: string;
  keyId: string | null;
  testBypass: boolean;
}

function newIdempotencyKey(): string {
  try {
    return `web-${crypto.randomUUID()}`;
  } catch {
    return `web-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function CheckoutModal({
  open,
  onClose,
  onPaid,
  user,
  event,
  items,
  quote,
  promoCode,
  referralCode,
}: {
  open: boolean;
  onClose: () => void;
  onPaid: (bookingId: string, accessToken?: string) => void;
  user: User | null;
  event: { id: string; title: string; slug: string };
  items: Array<{ categoryId: string; quantity: number }>;
  quote: BookingQuote;
  promoCode: string | null;
  referralCode: string | null;
}) {
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [district, setDistrict] = useState('');
  const [age, setAge] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<PaymentStage | null>(null);
  const [razorpayOpen, setRazorpayOpen] = useState(false);
  const idemRef = useRef<string>(newIdempotencyKey());
  const verifyingRef = useRef(false);
  const paidRef = useRef(false);

  useEffect(() => {
    if (open) {
      setName(user?.name ?? '');
      setEmail(user?.email ?? '');
      setPhone(user?.phone ?? '');
      setDistrict('');
      setAge('');
      setError(null);
      setBusy(false);
      setStage(null);
      setRazorpayOpen(false);
      verifyingRef.current = false;
      paidRef.current = false;
      idemRef.current = newIdempotencyKey();
    }
  }, [open, user]);

  const tokenHeaders = (tok?: string): Record<string, string> | undefined =>
    tok ? { 'x-booking-token': tok } : undefined;

  const handleClose = () => {
    if (busy || verifyingRef.current || razorpayOpen) return;
    // Do NOT auto-cancel on modal close: Razorpay's iframe sits outside the
    // dialog DOM and payments may still be in flight. Users cancel explicitly
    // via "Cancel payment", and unpaid holds auto-expire after 15 minutes.
    onClose();
  };

  const createBooking = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (!/^\+?[0-9]{7,15}$/.test(phone.trim())) {
      setError('Enter a valid phone number (7–15 digits, optional + prefix).');
      return;
    }
    if (!district) {
      setError('Please select your district in Bihar.');
      return;
    }
    const ageNum = Number(age);
    if (!age.trim() || !Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) {
      setError('Please enter a valid age between 1 and 120.');
      return;
    }
    setBusy(true);
    try {
      const res = await api<BookingCreateResponse>('/bookings', {
        method: 'POST',
        body: {
          eventId: event.id,
          items,
          promoCode: promoCode || undefined,
          referralCode: referralCode || undefined,
          customerName: name.trim(),
          customerEmail: email.trim(),
          customerPhone: phone.trim(),
          notes: `District: ${district} · Age: ${ageNum}`,
          idempotencyKey: idemRef.current,
        },
      });
      if (res.booking.status === 'CONFIRMED') {
        // Free booking (100% discount) — no payment needed.
        paidRef.current = true;
        onPaid(res.booking.id, res.booking.accessToken);
        return;
      }
      if (!res.payment?.orderId) {
        throw new Error('Payment order was not created');
      }
      setStage({
        bookingId: res.booking.id,
        bookingCode: res.booking.bookingCode,
        accessToken: res.booking.accessToken,
        orderId: res.payment.orderId,
        amountPaise: res.payment.amountPaise,
        currency: res.payment.currency,
        keyId: res.payment.keyId,
        testBypass: res.payment.testBypass,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start your booking. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const simulateSuccess = async () => {
    if (!stage) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/bookings/${stage.bookingId}/payment/simulate`, {
        method: 'POST',
        headers: tokenHeaders(stage.accessToken),
      });
      paidRef.current = true;
      onPaid(stage.bookingId, stage.accessToken);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not simulate the payment.');
    } finally {
      setBusy(false);
    }
  };

  const openRazorpay = async () => {
    if (!stage) return;
    setError(null);
    if (!stage.keyId) {
      setError('Razorpay is not configured on this server yet.');
      return;
    }
    setBusy(true);
    const loaded = await loadRazorpay();
    if (!loaded || !window.Razorpay) {
      setBusy(false);
      setError(
        'Could not load Razorpay Checkout. Check your connection and try again, or use the test bypass below.',
      );
      return;
    }
    setBusy(false);
    const callbackUrl = `${window.location.origin}/api/bookings/${stage.bookingId}/payment/callback${
      stage.accessToken ? `?token=${encodeURIComponent(stage.accessToken)}` : ''
    }`;
    const checkout = new window.Razorpay({
      key: stage.keyId,
      amount: stage.amountPaise,
      currency: stage.currency,
      name: 'Spotlight Production',
      description: `${event.title} · ${stage.bookingCode}`,
      order_id: stage.orderId,
      callback_url: callbackUrl,
      redirect: true,
      prefill: { name: name.trim(), email: email.trim(), contact: phone.trim() },
      notes: { bookingId: stage.bookingId, eventId: event.id },
      theme: { color: '#8340df' },
      modal: {
        ondismiss: () => {
          setRazorpayOpen(false);
          if (!verifyingRef.current && !paidRef.current) {
            setError(
              'Payment window closed before completing payment. Your seats are held for 15 minutes — you can retry or cancel.',
            );
          }
        },
      },
    });
    setRazorpayOpen(true);
    checkout.open();
  };

  const cancelPayment = async () => {
    if (!stage) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/bookings/${stage.bookingId}/cancel`, {
        method: 'POST',
        headers: tokenHeaders(stage.accessToken),
      });
      paidRef.current = true; // prevents double release
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not cancel the booking.');
      setBusy(false);
    }
  };

  return (
    <Modal
      // Hide Radix Dialog while Razorpay is open so Radix doesn't apply
      // `pointer-events: none` to <body> or trap focus away from Razorpay.
      open={open && !razorpayOpen}
      closeOnOutsideClick={!stage && !razorpayOpen && !busy}
      onClose={handleClose}
      title={stage ? 'Complete your payment' : 'Review & pay'}
      description={
        stage
          ? `Booking ${stage.bookingCode} · seats held for 15 minutes`
          : `${event.title} · ${quote.items.reduce((sum, i) => sum + i.quantity, 0)} pass${quote.items.reduce((sum, i) => sum + i.quantity, 0) === 1 ? '' : 'es'}`
      }
    >
      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      {!stage ? (
        <form onSubmit={createBooking} className="space-y-4" noValidate>
          <div className="rounded-xl bg-muted/50 p-3.5 text-xs">
            {quote.items.map((item) => (
              <div key={item.categoryId} className="flex justify-between gap-3 py-0.5">
                <span className="text-ink-800">
                  {item.quantity} × {item.name}
                </span>
                <span className="font-semibold text-ink-950 tabular-nums">
                  {formatINR(item.lineTotalPaise)}
                </span>
              </div>
            ))}
            {quote.discountPaise > 0 && (
              <div className="flex justify-between gap-3 py-0.5 text-emerald-700">
                <span>Discount</span>
                <span className="font-semibold tabular-nums">
                  −{formatINR(quote.discountPaise)}
                </span>
              </div>
            )}
            <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-border pt-2 text-sm font-extrabold text-ink-950">
              <span>Total</span>
              <span className="tabular-nums">{formatINR(quote.totalPaise)}</span>
            </div>
          </div>

          <Field label="Full name" htmlFor="co-name" required>
            <Input
              id="co-name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email for tickets" htmlFor="co-email" required>
              <Input
                id="co-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={254}
                required
              />
            </Field>
            <Field label="Phone (WhatsApp updates)" htmlFor="co-phone" required>
              <Input
                id="co-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                required
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
            <Field label="District in Bihar" htmlFor="co-district" required>
              <select
                id="co-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                required
                className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground ring-offset-background outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
              >
                <option value="">Select district</option>
                {BIHAR_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Age (years)" htmlFor="co-age" required>
              <Input
                id="co-age"
                type="number"
                inputMode="numeric"
                min={1}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="Age"
                required
              />
            </Field>
          </div>

          <Button type="submit" size="lg" loading={busy} className="w-full">
            <LockKeyhole className="size-4" aria-hidden />
            Pay {formatINR(quote.totalPaise)} securely
          </Button>
          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
            <CreditCard className="size-3.5" aria-hidden /> UPI · Cards · Netbanking via
            Razorpay
          </p>
        </form>
      ) : (
        <div className="space-y-2">
          <div className="rounded-xl bg-muted/50 p-4 text-center">
            <p className="text-[10px] font-bold tracking-[0.16em] text-muted-foreground uppercase">
              Amount payable
            </p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight text-ink-950 tabular-nums">
              {formatINR(stage.amountPaise)}
            </p>
            <p className="mt-1.5 font-mono text-[10px] break-all text-muted-foreground">
              Order {stage.orderId}
            </p>
          </div>

          {busy && (
            <p className="flex items-center justify-center gap-2 py-2 text-xs font-medium text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Processing payment…
            </p>
          )}

          {stage.testBypass ? (
            <>
              <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-800">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                <span>
                  <strong className="font-bold">Test mode.</strong> Razorpay test keys are
                  configured. Open the Razorpay test checkout, or simulate a successful
                  payment locally (dev bypass enabled by{' '}
                  <code className="font-mono text-[11px]">PAYMENTS_TEST_BYPASS=true</code>).
                </span>
              </div>
              <div className="grid gap-2">
                <Button
                  type="button"
                  size="lg"
                  loading={busy}
                  onClick={() => void simulateSuccess()}
                >
                  <CheckCircle2 className="size-4" aria-hidden /> Simulate successful payment
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void openRazorpay()}
                >
                  <CreditCard className="size-4" aria-hidden /> Open Razorpay test checkout
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void cancelPayment()}
                >
                  Cancel payment
                </Button>
              </div>
            </>
          ) : (
            <div className="grid gap-2">
              <Button
                type="button"
                size="lg"
                loading={busy}
                onClick={() => void openRazorpay()}
              >
                <ShieldCheck className="size-4" aria-hidden /> Pay with Razorpay
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => void cancelPayment()}
              >
                Cancel payment
              </Button>
            </div>
          )}
          <p className="pt-1 text-center text-[11px] leading-relaxed text-muted-foreground">
            Tickets are generated instantly after the payment is verified.
          </p>
        </div>
      )}
    </Modal>
  );
}

