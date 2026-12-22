export type Role = 'ADMIN' | 'STAFF' | 'CUSTOMER';

export interface User {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface Session {
  accessToken: string;
  user: User;
}

export interface Artist {
  name: string;
  role?: string;
  imageUrl?: string;
}

export interface PublicTicketCategory {
  id: string;
  name: string;
  description: string | null;
  pricePaise: number;
  admitCount: number;
  maxPerBooking: number;
  remaining: number;
  isSoldOut: boolean;
}

export interface PublicEvent {
  id: string;
  slug: string;
  title: string;
  tagline: string | null;
  description: string;
  category: string | null;
  artists: Artist[] | null;
  venueName: string;
  venueAddress: string;
  city: string;
  startsAt: string;
  endsAt: string | null;
  doorsOpenAt: string | null;
  bannerUrl: string | null;
  gallery: string[] | null;
  isFeatured: boolean;
  ticketCategories: PublicTicketCategory[];
  fromPricePaise: number | null;
}

export type EventStatus = 'DRAFT' | 'PUBLISHED' | 'DEACTIVATED';

export interface AdminEventListItem {
  id: string;
  slug: string;
  title: string;
  status: EventStatus;
  isFeatured: boolean;
  city: string;
  venueName: string;
  startsAt: string;
  createdAt: string;
  minPricePaise: number | null;
  _count: { bookings: number; tickets: number };
}

export interface TicketCategoryAdmin {
  id: string;
  eventId: string;
  name: string;
  description: string | null;
  pricePaise: number;
  admitCount: number;
  capacity: number;
  soldCount: number;
  maxPerBooking: number;
  isActive: boolean;
  sortOrder: number;
  _count?: { tickets: number };
}

export interface Gate {
  id: string;
  eventId: string;
  name: string;
  isActive: boolean;
  _count?: { assignments: number; scanLogs: number };
}

export interface AdminEventDetail {
  id: string;
  slug: string;
  title: string;
  tagline: string | null;
  description: string;
  category: string | null;
  artists: Artist[] | null;
  venueName: string;
  venueAddress: string;
  city: string;
  startsAt: string;
  endsAt: string | null;
  doorsOpenAt: string | null;
  bannerUrl: string | null;
  gallery: string[] | null;
  status: EventStatus;
  isFeatured: boolean;
  publishedAt: string | null;
  createdAt: string;
  ticketCategories: TicketCategoryAdmin[];
  gates: Gate[];
  _count: { bookings: number; tickets: number; scanLogs: number };
}

export interface StaffAssignment {
  id: string;
  eventId: string;
  gateId: string;
  isActive: boolean;
  createdAt: string;
  event: { id: string; title: string; slug: string; status: EventStatus; startsAt: string };
  gate: { id: string; name: string; isActive: boolean };
}

export interface StaffMember {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  staffAssignments: StaffAssignment[];
}

export type DiscountType = 'PERCENT' | 'FIXED';

export interface PromoCode {
  id: string;
  code: string;
  description: string | null;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountPaise: number | null;
  minOrderPaise: number | null;
  maxUses: number | null;
  maxUsesPerCustomer: number | null;
  usedCount: number;
  validFrom: string | null;
  validUntil: string | null;
  isActive: boolean;
  eventId: string | null;
  event: { id: string; title: string; slug: string } | null;
  createdAt: string;
}

export interface ActivityLogItem {
  id: string;
  actorId: string | null;
  actorRole: Role | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
  actor: { id: string; name: string; email: string; role: Role } | null;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/* ----------------------------- Bookings ----------------------------- */

export type BookingStatus =
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'PAYMENT_FAILED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'EXPIRED';

export type TicketStatus =
  | 'PENDING_PAYMENT'
  | 'ACTIVE'
  | 'USED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'INVALID';

export type PaymentStatus = 'CREATED' | 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
export type RefundStatus = 'PENDING' | 'PROCESSED' | 'FAILED';

export type ScanResult =
  | 'VALID'
  | 'ALREADY_USED'
  | 'INVALID'
  | 'PAYMENT_PENDING'
  | 'CANCELLED'
  | 'REFUNDED';

export interface BookingQuoteItem {
  categoryId: string;
  name: string;
  description: string | null;
  unitPricePaise: number;
  quantity: number;
  admitCount: number;
  lineTotalPaise: number;
}

export interface BookingQuote {
  eventId: string;
  event: { id: string; title: string; slug: string };
  items: BookingQuoteItem[];
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  promo: { code: string; description: string | null; discountPaise: number } | null;
  referral: { code: string; rewardPercent: number; discountPaise: number } | null;
}

export interface BookingConfig {
  keyId: string | null;
  testBypass: boolean;
}

export interface BookingCreateResponse {
  booking: {
    id: string;
    bookingCode: string;
    accessToken?: string;
    status: BookingStatus;
    subtotalPaise: number;
    discountPaise: number;
    totalPaise: number;
    eventId: string;
  };
  payment: {
    provider: string;
    keyId: string | null;
    orderId: string | null;
    amountPaise: number;
    currency: string;
    testBypass: boolean;
  } | null;
  reused: boolean;
}

export interface BookingSummary {
  id: string;
  bookingCode: string;
  status: BookingStatus;
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  createdAt: string;
  paidAt: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  event: {
    id: string;
    slug: string;
    title: string;
    startsAt: string;
    venueName: string;
    city: string;
  };
  items: Array<{
    id: string;
    categoryName: string;
    quantity: number;
    admitCount: number;
    lineTotalPaise: number;
  }>;
  ticketsCount: number;
  ticketsUsed: number;
  paymentMethod: string | null;
  paymentStatus: PaymentStatus | null;
}

export interface BookingTicket {
  id: string;
  qrToken: string;
  qrUrl?: string;
  attendeeIndex: number;
  attendeeName: string | null;
  status: TicketStatus;
  categoryName: string;
  admitCount: number;
  scannedAt: string | null;
  scannedGate: string | null;
  scannedBy: string | null;
  createdAt: string;
}

export interface BookingPayment {
  id: string;
  provider: string;
  status: PaymentStatus;
  amountPaise: number;
  currency: string;
  method: string | null;
  providerOrderId: string | null;
  providerPaymentId: string | null;
  failureReason: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface BookingRefund {
  id: string;
  amountPaise: number;
  reason: string | null;
  status: RefundStatus;
  providerRefundId: string | null;
  processedAt: string | null;
  createdAt: string;
}

export interface BookingNotification {
  id: string;
  channel: 'EMAIL' | 'WHATSAPP';
  recipient: string;
  subject: string | null;
  body: string;
  status: 'QUEUED' | 'SENT' | 'FAILED';
  sentAt: string | null;
  createdAt: string;
}

export interface BookingDetail {
  id: string;
  bookingCode: string;
  accessToken?: string;
  status: BookingStatus;
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  currency: string;
  promoCode: string | null;
  referralCode: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  customerId: string | null;
  customer: { name: string; email: string; phone: string };
  event: {
    id: string;
    slug: string;
    title: string;
    startsAt: string;
    endsAt: string | null;
    doorsOpenAt: string | null;
    venueName: string;
    venueAddress: string;
    city: string;
    status: EventStatus;
    bannerUrl: string | null;
  };
  items: Array<{
    id: string;
    ticketCategoryId: string;
    categoryName: string;
    quantity: number;
    admitCount: number;
    unitPricePaise: number;
    lineTotalPaise: number;
  }>;
  tickets: BookingTicket[];
  payments: BookingPayment[];
  refunds: BookingRefund[];
  notifications: BookingNotification[];
}

export interface AdminBookingListItem {
  id: string;
  bookingCode: string;
  status: BookingStatus;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  createdAt: string;
  paidAt: string | null;
  event: { id: string; title: string; slug: string; startsAt: string };
  items: Array<{ categoryName: string; quantity: number; admitCount: number }>;
  ticketsCount: number;
  ticketsUsed: number;
}

export interface ReferralInfo {
  id: string;
  code: string;
  rewardPercent: number;
  usesCount: number;
  confirmedBookings: number;
  isActive: boolean;
  createdAt: string;
}

export interface ReferralAdminItem {
  id: string;
  code: string;
  rewardPercent: number;
  usesCount: number;
  isActive: boolean;
  createdAt: string;
  owner: { id: string; name: string; email: string } | null;
}

/* ------------------------------ Insights ------------------------------ */

export interface AdminDashboardData {
  events: {
    total: number;
    published: number;
    draft: number;
    deactivated: number;
    upcoming: Array<{
      id: string;
      title: string;
      slug: string;
      status: EventStatus;
      startsAt: string;
      venueName: string;
      city: string;
      bookingsCount: number;
      ticketsCount: number;
    }>;
  };
  bookings: {
    total: number;
    confirmed: number;
    pending: number;
    paymentFailed: number;
    cancelled: number;
    refunded: number;
    expired: number;
  };
  revenue: {
    confirmedRevenuePaise: number;
    refundedPaise: number;
    collectedPaise: number;
    discountsPaise: number;
  };
  tickets: {
    total: number;
    active: number;
    used: number;
    refunded: number;
    cancelled: number;
    checkInPercent: number;
  };
  staff: { total: number; active: number; assignments: number };
  promos: { total: number; active: number; redemptions: number };
  recentBookings: Array<{
    id: string;
    bookingCode: string;
    status: BookingStatus;
    customerName: string;
    totalPaise: number;
    ticketsCount: number;
    createdAt: string;
    eventTitle: string;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    actorRole: Role | null;
    createdAt: string;
    actor: { name: string; role: Role } | null;
  }>;
}

export interface AdminFinanceData {
  summary: {
    confirmedRevenuePaise: number;
    refundedPaise: number;
    collectedPaise: number;
    discountsPaise: number;
    confirmedBookings: number;
    pendingBookings: number;
    cancelledBookings: number;
    refundedBookings: number;
    ticketsSold: number;
    ticketsUsed: number;
  };
  byEvent: Array<{
    eventId: string;
    title: string;
    slug: string;
    status: EventStatus;
    startsAt: string;
    confirmedBookings: number;
    ticketsSold: number;
    revenuePaise: number;
    refundedPaise: number;
    discountsPaise: number;
  }>;
  recentTransactions: Array<{
    id: string;
    providerPaymentId: string | null;
    providerOrderId: string | null;
    amountPaise: number;
    currency: string;
    status: PaymentStatus;
    method: string | null;
    failureReason: string | null;
    createdAt: string;
    verifiedAt: string | null;
    bookingCode: string;
    customerName: string;
    eventTitle: string;
  }>;
  refunds: Array<{
    id: string;
    amountPaise: number;
    status: RefundStatus;
    reason: string | null;
    providerRefundId: string | null;
    processedAt: string | null;
    createdAt: string;
    bookingCode: string;
    customerName: string;
  }>;
}

export interface AdminLiveData {
  events: Array<{
    id: string;
    title: string;
    slug: string;
    startsAt: string;
    venueName: string;
    city: string;
    status: EventStatus;
  }>;
  selectedEvent: AdminLiveData['events'][number] | null;
  stats: {
    ticketsTotal: number;
    checkedIn: number;
    active: number;
    refunded: number;
    cancelled: number;
    checkInPercent: number;
    confirmedBookings: number;
  } | null;
  gates: Array<{
    id: string;
    name: string;
    isActive: boolean;
    validScans: number;
    totalAttempts: number;
    lastScanAt: string | null;
  }>;
  recentScans: Array<{
    id: string;
    result: ScanResult;
    message: string | null;
    scannedAt: string;
    gateName: string;
    staffName: string;
    bookingCode: string | null;
    customerName: string | null;
    categoryName: string | null;
    attendeeIndex: number | null;
  }>;
}

/* ------------------------------ Scanner ------------------------------ */

export interface StaffGate {
  id: string;
  name: string;
  eventId: string;
  event: {
    id: string;
    title: string;
    slug: string;
    startsAt: string;
    venueName: string;
    city: string;
    status: EventStatus;
  };
  assignmentId?: string;
  isAdminOverride?: boolean;
}

export interface ScanResponse {
  result: ScanResult;
  message: string;
  scannedAt: string | null;
  previouslyScannedAt: string | null;
  previouslyScannedGate: string | null;
  gate: { id: string; name: string };
  event: { id: string; title: string };
  ticket: {
    id: string;
    attendeeIndex: number;
    attendeeName: string | null;
    categoryName: string;
    admitCount: number;
  } | null;
  booking: { id: string; bookingCode: string; customerName: string } | null;
}

export interface RecentScan {
  id: string;
  result: ScanResult;
  message: string | null;
  scannedAt: string;
  gateName: string;
  eventTitle: string;
  categoryName: string | null;
  attendeeIndex: number | null;
  bookingCode: string | null;
  customerName: string | null;
}
