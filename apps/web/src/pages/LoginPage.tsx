import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Mail,
  QrCode,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { safeNextPath, useAuth } from '../auth/AuthContext';
import { BrandMark } from '../components/Brand';
import {
  Button,
  ErrorBanner,
  Field,
  Input,
  SuccessBanner,
} from '../components/ui';
import { Card } from '../components/ui/card';
import { ApiError, parseApiError, postAuth } from '../lib/api';

type Step = 'identify' | 'password' | 'otp';

export function LoginPage() {
  const { user, login, verifyOtpLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: unknown } | null)?.from;

  const [step, setStep] = useState<Step>('identify');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [challenge, setChallenge] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) navigate(safeNextPath(from, user.role), { replace: true });
  }, [user, from, navigate]);

  const requestIdentify = async (targetEmail: string) => {
    const clean = targetEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError('Enter a valid email address (SMS login is not enabled yet).');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await postAuth('/auth/identify', { identifier: clean });
      if (!res.ok) throw await parseApiError(res);
      const data = (await res.json()) as
        | { mode: 'password'; email: string }
        | { mode: 'otp'; email: string; challenge: string };
      setEmail(data.email);
      if (data.mode === 'password') {
        setPassword('');
        setStep('password');
      } else {
        setChallenge(data.challenge);
        setOtpCode('');
        setNotice(`We sent a 6-digit verification code to ${data.email}.`);
        setStep('otp');
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not continue. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleIdentify = async (e: FormEvent) => {
    e.preventDefault();
    await requestIdentify(email);
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setBusy(true);
    try {
      const signedIn = await login(email.trim().toLowerCase(), password);
      navigate(safeNextPath(from, signedIn.role), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleOtpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanCode = otpCode.replace(/\D/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setBusy(true);
    try {
      const signedIn = await verifyOtpLogin({
        email: email.trim().toLowerCase(),
        code: cleanCode,
        challenge,
      });
      navigate(safeNextPath(from, signedIn.role), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  };

  const resetToEmail = () => {
    setStep('identify');
    setError(null);
    setNotice(null);
    setPassword('');
    setOtpCode('');
  };

  return (
    <div className="grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Left brand panel (desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink-950 p-12 text-white lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 -right-32 size-[32rem] rounded-full bg-spot-500/25 blur-[110px]"
        />

        <Link to="/" className="relative flex w-fit items-center gap-3">
          <BrandMark className="size-11" />
          <span>
            <span className="block text-lg font-extrabold tracking-tight">Spotlight</span>
            <span className="block text-[10px] font-bold tracking-[0.22em] text-spot-300 uppercase">
              Live Events
            </span>
          </span>
        </Link>

        <div className="relative max-w-md">
          <h2 className="text-4xl leading-[1.08] font-extrabold tracking-[-0.03em] text-balance">
            Your tickets, <span className="brand-gradient-text">one tap</span> away.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-white/60">
            Sign in or create an account in seconds with your email to view tickets, download PDFs, and manage your bookings.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-white/75">
            {[
              { icon: Mail, text: 'Quick email verification — no password needed' },
              { icon: Ticket, text: 'All your bookings synced automatically by email' },
              { icon: QrCode, text: 'View QR passes, download PDFs & manage cancellations' },
              { icon: ShieldCheck, text: 'Protected single-use entry at the gate' },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.06] text-spot-300">
                  <Icon className="size-4" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/60">
          © {new Date().getFullYear()} Spotlight Production
        </p>
      </aside>

      {/* Right form column */}
      <main className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link to="/" className="flex items-center gap-2.5">
              <BrandMark className="size-9" />
              <span className="text-base font-extrabold tracking-tight text-ink-950">
                Spotlight
              </span>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-ink-950"
            >
              <ArrowLeft className="size-3.5" aria-hidden /> Events
            </Link>
          </div>

          <Card className="rounded-2xl border-border p-6 shadow-sm sm:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-extrabold tracking-tight text-ink-950">
                {step === 'identify'
                  ? 'Sign in or create account'
                  : step === 'otp'
                    ? 'Enter verification code'
                    : 'Enter your password'}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {step === 'identify'
                  ? 'Enter your email address to continue.'
                  : step === 'otp'
                    ? `Verify ${email} to sign in.`
                    : `Welcome back, ${email}`}
              </p>
            </div>

            {notice && (
              <div className="mb-4">
                <SuccessBanner message={notice} />
              </div>
            )}
            {error && (
              <div className="mb-4">
                <ErrorBanner message={error} />
              </div>
            )}

            {step === 'identify' && (
              <form onSubmit={handleIdentify} className="space-y-4">
                <Field label="Email address" htmlFor="login-email">
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoFocus
                  />
                </Field>
                <Button type="submit" size="lg" className="w-full" loading={busy}>
                  Continue
                  <ArrowRight className="size-4" aria-hidden />
                </Button>
                <p className="pt-1 text-center text-xs text-muted-foreground">
                  New here? Verify your email and we’ll create your account automatically.
                </p>
              </form>
            )}

            {step === 'password' && (
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <Field label="Password" htmlFor="login-password">
                  <Input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoFocus
                  />
                </Field>
                <Button type="submit" size="lg" className="w-full" loading={busy}>
                  <KeyRound className="size-4" aria-hidden />
                  Sign in
                </Button>
                <button
                  type="button"
                  onClick={resetToEmail}
                  className="w-full text-center text-xs font-semibold text-muted-foreground transition hover:text-ink-950"
                >
                  Use a different email
                </button>
              </form>
            )}

            {step === 'otp' && (
              <form onSubmit={handleOtpSubmit} className="space-y-4">
                <Field label="6-digit code" htmlFor="login-otp">
                  <Input
                    id="login-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="123456"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="text-center font-mono text-xl font-bold tracking-[0.35em]"
                    required
                    autoFocus
                  />
                </Field>
                <Button type="submit" size="lg" className="w-full" loading={busy}>
                  Verify &amp; sign in
                  <ArrowRight className="size-4" aria-hidden />
                </Button>
                <div className="flex items-center justify-between pt-1 text-xs font-semibold text-muted-foreground">
                  <button
                    type="button"
                    onClick={resetToEmail}
                    className="transition hover:text-ink-950"
                  >
                    Change email
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void requestIdentify(email)}
                    className="text-spot-600 transition hover:text-spot-700 disabled:opacity-50"
                  >
                    Resend code
                  </button>
                </div>
              </form>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
}
