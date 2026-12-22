import { Badge } from './ui';
import type { BookingStatus, ScanResult, TicketStatus } from '../lib/types';

/* `Badge` tone prop is not exported as a type; re-declare the subset we use. */
type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'spot' | 'violet';

const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: Tone }> = {
  PENDING_PAYMENT: { label: 'Payment pending', tone: 'warning' },
  CONFIRMED: { label: 'Confirmed', tone: 'success' },
  PAYMENT_FAILED: { label: 'Payment failed', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  REFUNDED: { label: 'Refunded', tone: 'info' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
};

const TICKET_STATUS: Record<TicketStatus, { label: string; tone: Tone }> = {
  PENDING_PAYMENT: { label: 'Payment pending', tone: 'warning' },
  ACTIVE: { label: 'Ready to scan', tone: 'success' },
  USED: { label: 'Checked in', tone: 'info' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  REFUNDED: { label: 'Refunded', tone: 'neutral' },
  INVALID: { label: 'Invalid', tone: 'danger' },
};

const SCAN_RESULT: Record<ScanResult, { label: string; tone: Tone }> = {
  VALID: { label: 'Valid', tone: 'success' },
  ALREADY_USED: { label: 'Already used', tone: 'warning' },
  INVALID: { label: 'Invalid', tone: 'danger' },
  PAYMENT_PENDING: { label: 'Payment pending', tone: 'warning' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
  REFUNDED: { label: 'Refunded', tone: 'danger' },
};

export function bookingStatusLabel(status: BookingStatus): string {
  return BOOKING_STATUS[status]?.label ?? status;
}

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const meta = BOOKING_STATUS[status] ?? { label: status, tone: 'neutral' as Tone };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const meta = TICKET_STATUS[status] ?? { label: status, tone: 'neutral' as Tone };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function ScanResultBadge({ result }: { result: ScanResult }) {
  const meta = SCAN_RESULT[result] ?? { label: result, tone: 'neutral' as Tone };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function ScanResultTone(result: ScanResult): Tone {
  return SCAN_RESULT[result]?.tone ?? 'neutral';
}
