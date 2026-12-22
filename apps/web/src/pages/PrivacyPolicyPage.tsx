import {
  ArrowLeft,
  Cookie,
  CreditCard,
  Database,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '../components/ui';
import { Card, CardContent } from '../components/ui/card';
import { Separator } from '../components/ui/separator';

const LAST_UPDATED = 'December 20, 2026';
const CONTACT_EMAIL =
  (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim() || 'privacy@example.com';
const SITE_HOST =
  typeof window !== 'undefined' && window.location.hostname
    ? window.location.hostname
    : 'this website';

interface SectionProps {
  id: string;
  icon: ReactNode;
  title: string;
  children: ReactNode;
}

function PolicySection({ id, icon, title, children }: SectionProps) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-spot-100 text-spot-700 dark:bg-spot-500/15 dark:text-spot-300">
          {icon}
        </span>
        <h2 className="text-lg font-bold tracking-tight text-ink-950 sm:text-xl dark:text-white">
          {title}
        </h2>
      </div>
      <div className="space-y-3 text-sm leading-relaxed text-ink-700 sm:text-[15px] dark:text-white/75">
        {children}
      </div>
    </section>
  );
}

export function PrivacyPolicyPage() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link to="/">
            <ArrowLeft className="size-4" aria-hidden />
            Back to events
          </Link>
        </Button>
      </div>

      <header className="mb-8 space-y-3">
        <p className="text-[11px] font-bold tracking-[0.2em] text-spot-600 uppercase dark:text-spot-300">
          Legal
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink-950 sm:text-4xl dark:text-white">
          Privacy Policy
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          How Spotlight Production (&ldquo;Spotlight&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;)
          collects, uses, stores, and protects your information when you browse events,
          purchase passes, and attend shows booked through{' '}
          <span className="font-medium text-ink-900 dark:text-white">{SITE_HOST}</span>.
        </p>
        <p className="text-xs font-medium text-muted-foreground">
          Last updated: {LAST_UPDATED}
        </p>
      </header>

      <Card className="border-border bg-card shadow-sm">
        <CardContent className="space-y-8 p-6 sm:p-8 md:p-10">
          <PolicySection
            id="information-we-collect"
            icon={<Database className="size-4" aria-hidden />}
            title="1. Information we collect"
          >
            <p>
              We collect only the information needed to create your account, issue valid event
              passes, process payments, and keep the platform secure:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Account details:</strong> your full name, email address, phone number
                (when provided), and a securely hashed password. We never store your plaintext
                password.
              </li>
              <li>
                <strong>Booking &amp; ticket data:</strong> selected events, pass categories
                (e.g., Solo, Couple, Group, VIP), quantities, promo or referral codes applied,
                unique QR pass identifiers, and booking status.
              </li>
              <li>
                <strong>Payment references:</strong> order IDs, payment IDs, amounts in INR,
                payment status, and refund records returned by our payment gateway (Razorpay).
                We do <strong>not</strong> collect or store your card numbers, CVV, UPI PIN,
                or bank account credentials.
              </li>
              <li>
                <strong>Event entry records:</strong> gate check-in timestamps, assigned gate,
                and scan verification results recorded when your QR pass is scanned at the venue.
              </li>
              <li>
                <strong>Security &amp; technical logs:</strong> IP address, basic request
                metadata, failed sign-in attempts (used for account lockout protection), and
                administrative audit logs.
              </li>
            </ul>
          </PolicySection>

          <Separator />

          <PolicySection
            id="how-we-use-information"
            icon={<ShieldCheck className="size-4" aria-hidden />}
            title="2. How we use your information"
          >
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Create and manage your Spotlight account and sign-in sessions.</li>
              <li>Process ticket orders, confirm payments, and handle cancellations or refunds.</li>
              <li>Generate downloadable PDF tickets and unique QR passes for one-time gate entry.</li>
              <li>Verify passes at event gates and prevent duplicate or unauthorized entry.</li>
              <li>Apply promo codes and track referral rewards.</li>
              <li>Send booking confirmations, ticket updates, and essential security notices.</li>
              <li>Protect the platform against fraud, abuse, and unauthorized access.</li>
            </ul>
          </PolicySection>

          <Separator />

          <PolicySection
            id="payments"
            icon={<CreditCard className="size-4" aria-hidden />}
            title="3. Payments & third-party services"
          >
            <p>
              All online payments are processed by <strong>Razorpay</strong>. When you check out,
              Razorpay handles your payment details directly under its own privacy policy and
              PCI-DSS security standards. We receive cryptographic signatures and transaction
              references solely to verify your payment and issue your passes.
            </p>
            <p>
              We do not sell, rent, or trade your personal information to advertisers or third
              parties. We may share necessary information only with:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Payment and hosting providers needed to operate the platform reliably.</li>
              <li>Authorized venue and gate staff strictly to verify ticket validity at entry.</li>
              <li>Law enforcement or regulators if required by applicable law.</li>
            </ul>
          </PolicySection>

          <Separator />

          <PolicySection
            id="cookies"
            icon={<Cookie className="size-4" aria-hidden />}
            title="4. Cookies & session storage"
          >
            <p>
              We use only essential authentication mechanisms — no advertising or third-party
              tracking cookies:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                An essential, <code>HttpOnly</code>, <code>SameSite=Strict</code> session cookie (
                <code>spotlight_rt</code>) to keep you securely signed in and refresh your session.
              </li>
              <li>
                Short-lived access tokens held in browser memory only (cleared when you close the
                tab or sign out).
              </li>
              <li>
                Local browser preference for light/dark theme display.
              </li>
            </ul>
          </PolicySection>

          <Separator />

          <PolicySection
            id="security-and-retention"
            icon={<Lock className="size-4" aria-hidden />}
            title="5. Data security & retention"
          >
            <p>
              Passwords are protected with bcrypt hashing, traffic is served over HTTPS in
              production, sessions can be revoked from your account settings (&ldquo;Sign out all
              devices&rdquo;), and access to booking and check-in tools is strictly role-based.
            </p>
            <p>
              We retain account, booking, and payment records for as long as needed to deliver
              your event passes, resolve disputes or refunds, maintain security audit trails, and
              comply with applicable accounting and legal obligations.
            </p>
          </PolicySection>

          <Separator />

          <PolicySection
            id="your-rights"
            icon={<UserCheck className="size-4" aria-hidden />}
            title="6. Your choices & rights"
          >
            <p>Depending on applicable law, you may request to:</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Access or receive a copy of the personal data we hold about you.</li>
              <li>Correct inaccurate account or contact details.</li>
              <li>Update your password or revoke active sessions across all devices.</li>
              <li>
                Request deletion of your account and personal data (subject to records we must
                retain for completed financial transactions, fraud prevention, or legal compliance).
              </li>
            </ul>
          </PolicySection>

          <Separator />

          <PolicySection
            id="contact"
            icon={<Mail className="size-4" aria-hidden />}
            title="7. Policy updates & contact"
          >
            <p>
              We may update this Privacy Policy from time to time to reflect changes in our
              platform or legal requirements. Any updates will be posted on this page with an
              updated &ldquo;Last updated&rdquo; date.
            </p>
            <p>
              If you have questions about this policy or wish to exercise your privacy rights,
              please contact us at{' '}
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="font-semibold text-spot-600 underline decoration-spot-300 underline-offset-4 transition hover:text-spot-700 dark:text-spot-300 dark:hover:text-spot-200"
              >
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          </PolicySection>
        </CardContent>
      </Card>
    </main>
  );
}
