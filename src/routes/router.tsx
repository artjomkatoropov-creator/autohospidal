import { createBrowserRouter, Navigate } from 'react-router'

import { AppLayout } from '@/components/app-layout'
import { AppointmentPage } from '@/pages/appointment-page'
import { CalendarPage } from '@/pages/calendar-page'
import { DebtsPage } from '@/pages/debts-page'
import { FleetCarPage, FleetPage } from '@/pages/fleet-page'
import { RentalPage } from '@/pages/rental-page'
import { RentalPrintPage } from '@/pages/rental-print-page'
import { RentalsPage } from '@/pages/rentals-page'
import { RoadsideJobPage } from '@/pages/roadside-job-page'
import { RoadsidePage } from '@/pages/roadside-page'
import { StatsPage } from '@/pages/stats-page'
import { TireLabelPage } from '@/pages/tire-label-page'
import { TireSetPage } from '@/pages/tire-set-page'
import { TiresPage } from '@/pages/tires-page'
import { CatalogItemPage } from '@/pages/catalog-item-page'
import { CatalogPage } from '@/pages/catalog-page'
import { CustomerFormPage } from '@/pages/customer-form-page'
import { CustomerPage } from '@/pages/customer-page'
import { CustomersPage } from '@/pages/customers-page'
import { DashboardPage } from '@/pages/dashboard-page'
import { ForgotPasswordPage } from '@/pages/forgot-password-page'
import { LoginPage } from '@/pages/login-page'
import { OnboardingPage } from '@/pages/onboarding-page'
import { OrderNewPage } from '@/pages/order-new-page'
import { OrderPage } from '@/pages/order-page'
import { OrderPrintPage } from '@/pages/order-print-page'
import { InvitePage } from '@/pages/invite-page'
import { IncomePage } from '@/pages/income-page'
import { MePage } from '@/pages/me-page'
import { ReviewsPage } from '@/pages/reviews-page'
import { PortalLoginPage, PortalSignupPage } from '@/pages/portal-auth-pages'
import { PortalJoinPage } from '@/pages/portal-join-page'
import { PortalHomePage } from '@/pages/portal-home-page'
import { PortalPage } from '@/pages/portal-page'
import { StaffMemberPage } from '@/pages/staff-member-page'
import { StaffPage } from '@/pages/staff-page'
import { OnlineBookingPage } from '@/pages/online-booking-page'
import { OrdersPage } from '@/pages/orders-page'
import { PublicBookingPage } from '@/pages/public-booking-page'
import { ResetPasswordPage } from '@/pages/reset-password-page'
import { SignupPage } from '@/pages/signup-page'
import { VehicleFormPage } from '@/pages/vehicle-form-page'

import { GuestOnly, RequireAuth, RequireCompany } from './guards'

// Flow: not logged in → /login; logged in without company → /onboarding; else → app.
export const router = createBrowserRouter([
  {
    element: <GuestOnly />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
    ],
  },
  // Public home page of the service + customer cabinet (own login, never inside the CRM).
  { path: '/c/:slug', element: <PortalHomePage /> },
  { path: '/c/:slug/me', element: <PortalPage /> },
  { path: '/c/:slug/orders/:orderId', element: <PortalPage /> },
  { path: '/c/:slug/join/:token', element: <PortalJoinPage /> },
  { path: '/c/:slug/login', element: <PortalLoginPage /> },
  { path: '/c/:slug/signup', element: <PortalSignupPage /> },
  // Invitation link for new staff: works logged in or not.
  { path: '/invite/:token', element: <InvitePage /> },
  // Public page for the company's website: works logged in or not.
  { path: '/book/:slug', element: <PublicBookingPage /> },
  // Opened from the email link; works whether or not the link logged the user in.
  { path: '/reset-password', element: <ResetPasswordPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <RequireCompany withCompany={false} />,
        children: [{ path: '/onboarding', element: <OnboardingPage /> }],
      },
      {
        element: <RequireCompany withCompany />,
        children: [
          // Printed form: no menu around it
          { path: '/orders/:id/print', element: <OrderPrintPage /> },
          { path: '/tires/:id/label', element: <TireLabelPage /> },
          { path: '/rentals/:id/print', element: <RentalPrintPage /> },
          {
            element: <AppLayout />,
            children: [
              { index: true, path: '/', element: <DashboardPage /> },
              { path: '/calendar', element: <CalendarPage /> },
              { path: '/calendar/new', element: <AppointmentPage /> },
              { path: '/calendar/:id', element: <AppointmentPage /> },
              { path: '/tires', element: <TiresPage /> },
              { path: '/tires/new', element: <TireSetPage /> },
              { path: '/tires/:id', element: <TireSetPage /> },
              { path: '/rentals', element: <RentalsPage /> },
              { path: '/rentals/new', element: <RentalPage /> },
              { path: '/rentals/cars', element: <FleetPage /> },
              { path: '/rentals/cars/new', element: <FleetCarPage /> },
              { path: '/rentals/cars/:id', element: <FleetCarPage /> },
              { path: '/rentals/:id', element: <RentalPage /> },
              { path: '/me', element: <MePage /> },
              { path: '/income', element: <IncomePage /> },
              { path: '/reviews', element: <ReviewsPage /> },
              { path: '/staff', element: <StaffPage /> },
              { path: '/staff/:id', element: <StaffMemberPage /> },
              { path: '/online-booking', element: <OnlineBookingPage /> },
              { path: '/roadside', element: <RoadsidePage /> },
              { path: '/roadside/new', element: <RoadsideJobPage /> },
              { path: '/roadside/:id', element: <RoadsideJobPage /> },
              { path: '/stats', element: <StatsPage /> },
              { path: '/debts', element: <DebtsPage /> },
              { path: '/orders', element: <OrdersPage /> },
              { path: '/orders/new', element: <OrderNewPage /> },
              { path: '/orders/:id', element: <OrderPage /> },
              { path: '/customers', element: <CustomersPage /> },
              { path: '/customers/new', element: <CustomerFormPage /> },
              { path: '/customers/:id', element: <CustomerPage /> },
              { path: '/customers/:id/edit', element: <CustomerFormPage /> },
              { path: '/customers/:id/vehicles/new', element: <VehicleFormPage /> },
              { path: '/customers/:id/vehicles/:vehicleId', element: <VehicleFormPage /> },
              { path: '/catalog', element: <CatalogPage /> },
              { path: '/catalog/new', element: <CatalogItemPage /> },
              { path: '/catalog/:id', element: <CatalogItemPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
