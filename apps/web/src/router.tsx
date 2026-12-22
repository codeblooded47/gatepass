import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter } from 'react-router';
import { RequireRole } from './auth/RequireRole';
import { PageLoader } from './components/ui';
import { AdminLayout } from './layouts/AdminLayout';
import { PublicLayout } from './layouts/PublicLayout';

const EventsHomePage = lazy(() =>
  import('./pages/EventsHomePage').then((m) => ({ default: m.EventsHomePage })),
);
const EventDetailPage = lazy(() =>
  import('./pages/EventDetailPage').then((m) => ({ default: m.EventDetailPage })),
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const AccountPage = lazy(() =>
  import('./pages/AccountPage').then((m) => ({ default: m.AccountPage })),
);
const BookingsPage = lazy(() =>
  import('./pages/BookingsPage').then((m) => ({ default: m.BookingsPage })),
);
const BookingDetailPage = lazy(() =>
  import('./pages/BookingDetailPage').then((m) => ({ default: m.BookingDetailPage })),
);
const StaffPage = lazy(() =>
  import('./pages/StaffPage').then((m) => ({ default: m.StaffPage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })),
);
const TicketVerifyPage = lazy(() =>
  import('./pages/TicketVerifyPage').then((m) => ({ default: m.TicketVerifyPage })),
);
const AdminQrGeneratorPage = lazy(() =>
  import('./pages/admin/AdminQrGeneratorPage').then((m) => ({
    default: m.AdminQrGeneratorPage,
  })),
);
const AdminOverviewPage = lazy(() =>
  import('./pages/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage })),
);
const AdminEventsPage = lazy(() =>
  import('./pages/admin/AdminEventsPage').then((m) => ({ default: m.AdminEventsPage })),
);
const AdminEventEditorPage = lazy(() =>
  import('./pages/admin/AdminEventEditorPage').then((m) => ({
    default: m.AdminEventEditorPage,
  })),
);
const AdminBookingsPage = lazy(() =>
  import('./pages/admin/AdminBookingsPage').then((m) => ({ default: m.AdminBookingsPage })),
);
const AdminBookingDetailPage = lazy(() =>
  import('./pages/admin/AdminBookingDetailPage').then((m) => ({
    default: m.AdminBookingDetailPage,
  })),
);
const AdminLivePage = lazy(() =>
  import('./pages/admin/AdminLivePage').then((m) => ({ default: m.AdminLivePage })),
);
const AdminFinancePage = lazy(() =>
  import('./pages/admin/AdminFinancePage').then((m) => ({ default: m.AdminFinancePage })),
);
const AdminStaffPage = lazy(() =>
  import('./pages/admin/AdminStaffPage').then((m) => ({ default: m.AdminStaffPage })),
);
const AdminPromoCodesPage = lazy(() =>
  import('./pages/admin/AdminPromoCodesPage').then((m) => ({
    default: m.AdminPromoCodesPage,
  })),
);
const AdminReferralsPage = lazy(() =>
  import('./pages/admin/AdminReferralsPage').then((m) => ({
    default: m.AdminReferralsPage,
  })),
);
const AdminUsersPage = lazy(() =>
  import('./pages/admin/AdminUsersPage').then((m) => ({
    default: m.AdminUsersPage,
  })),
);
const AdminActivityPage = lazy(() =>
  import('./pages/admin/AdminActivityPage').then((m) => ({ default: m.AdminActivityPage })),
);

function withSuspense(node: ReactNode) {
  return <Suspense fallback={<PageLoader />}>{node}</Suspense>;
}

const ALL_ROLES = ['ADMIN', 'STAFF', 'CUSTOMER'] as const;

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { index: true, element: withSuspense(<EventsHomePage />) },
      { path: 'events/:slug', element: withSuspense(<EventDetailPage />) },
      { path: 'bookings/:id', element: withSuspense(<BookingDetailPage />) },
      { path: 'privacy', element: withSuspense(<PrivacyPolicyPage />) },
      { path: 't/:code', element: withSuspense(<TicketVerifyPage />) },
      {
        path: 'account',
        element: (
          <RequireRole allow={[...ALL_ROLES]}>
            {withSuspense(<AccountPage />)}
          </RequireRole>
        ),
      },
      {
        path: 'account/bookings',
        element: (
          <RequireRole allow={[...ALL_ROLES]}>
            {withSuspense(<BookingsPage />)}
          </RequireRole>
        ),
      },
      {
        path: 'account/bookings/:id',
        element: (
          <RequireRole allow={[...ALL_ROLES]}>
            {withSuspense(<BookingDetailPage />)}
          </RequireRole>
        ),
      },
    ],
  },
  { path: '/login', element: withSuspense(<LoginPage />) },
  {
    path: '/staff',
    element: (
      <RequireRole allow={['STAFF', 'ADMIN']}>
        {withSuspense(<StaffPage />)}
      </RequireRole>
    ),
  },
  {
    path: '/admin',
    element: (
      <RequireRole allow={['ADMIN']}>
        <AdminLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: withSuspense(<AdminOverviewPage />) },
      { path: 'events', element: withSuspense(<AdminEventsPage />) },
      { path: 'events/new', element: withSuspense(<AdminEventEditorPage />) },
      { path: 'events/:id', element: withSuspense(<AdminEventEditorPage />) },
      { path: 'bookings', element: withSuspense(<AdminBookingsPage />) },
      { path: 'bookings/:id', element: withSuspense(<AdminBookingDetailPage />) },
      { path: 'qr-generator', element: withSuspense(<AdminQrGeneratorPage />) },
      { path: 'live', element: withSuspense(<AdminLivePage />) },
      { path: 'finance', element: withSuspense(<AdminFinancePage />) },
      { path: 'staff', element: withSuspense(<AdminStaffPage />) },
      { path: 'promo-codes', element: withSuspense(<AdminPromoCodesPage />) },
      { path: 'referrals', element: withSuspense(<AdminReferralsPage />) },
      { path: 'users', element: withSuspense(<AdminUsersPage />) },
      { path: 'activity', element: withSuspense(<AdminActivityPage />) },
    ],
  },
  { path: '*', element: withSuspense(<NotFoundPage />) },
]);
