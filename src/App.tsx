import { FileQuestion } from 'lucide-react';
import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppStateProvider, CustomersProvider, EntriesProvider, useApp } from './app/AppState';
import { AppShell } from './components/AppShell';
import { EntryActionsProvider } from './app/EntryActions';
import { TracksProvider } from './app/Tracks';
import { ToastProvider } from './components/Toast';
import { NovaEmpty } from './nova/NovaEmpty';
import { PRODUCT_NAME } from './config';
import { getBackend } from './data';
import { CustomerDetail } from './pages/CustomerDetail';
import { Customers } from './pages/Customers';
import { Dues } from './pages/Dues';
import { Host } from './pages/Host';
import { EntryDetail } from './pages/EntryDetail';
import { EditEntry, NewEntry } from './pages/EntryForm';
import { AccountErrorScreen, LoadingScreen, SetupRequiredScreen, SuspendedScreen } from './pages/GateScreens';
import { BillingPage, SubscriptionGate } from './pages/Billing';
import { HostBilling } from './pages/HostBilling';
import { Pricing } from './pages/Pricing';
import { Privacy, Terms } from './pages/Legal';
import { Login } from './pages/Login';
import { Onboarding } from './pages/Onboarding';
import { Overview } from './pages/Overview';
import { UpdatePrompt } from './components/UpdatePrompt';
import { Settings } from './pages/Settings';

// The public pay page (with its QR code) loads only when someone opens a pay link.
const Pay = lazy(() => import('./pages/Pay').then((m) => ({ default: m.Pay })));
const Track = lazy(() => import('./pages/Track').then((m) => ({ default: m.Track })));

const TITLES: [RegExp, string][] = [
  [/^\/$/, 'Overview'],
  [/^\/entries\/new$/, 'New Entry'],
  [/^\/entries\/[^/]+\/edit$/, 'Edit entry'],
  [/^\/entries\/[^/]+$/, 'Entry'],
  [/^\/customers$/, 'Customers'],
  [/^\/dues$/, 'Money due'],
  [/^\/customers\/[^/]+$/, 'Customer'],
  [/^\/settings$/, 'Settings'],
  [/^\/billing$/, 'Plans & payment'],
  [/^\/host\/billing$/, 'Subscriptions & Payments'],
  [/^\/privacy$/, 'Privacy notice'],
  [/^\/terms$/, 'Terms of use'],
  [/^\/pricing$/, 'Plans & pricing'],
];

/** Page titles + scroll/focus reset on navigation, for screen readers too. */
function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    const match = TITLES.find(([re]) => re.test(pathname));
    document.title = match ? `${match[1]} · ${PRODUCT_NAME}` : PRODUCT_NAME;
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="page">
      <div className="group">
        <NovaEmpty
          mood="confused"
          icon={FileQuestion}
          text="This page doesn’t exist."
          action={
            <Link to="/" className="btn btn--secondary">
              Go Home
            </Link>
          }
        />
      </div>
    </div>
  );
}

function Gate() {
  const { status, session } = useApp();
  switch (status) {
    case 'loading':
      return <LoadingScreen />;
    case 'signed-out':
      return <Login />;
    case 'onboarding':
      return <Onboarding />;
    case 'suspended':
      return <SuspendedScreen />;
    case 'expired':
      return <SubscriptionGate />;
    case 'error':
      return <AccountErrorScreen />;
    case 'ready':
      return (
        <EntriesProvider>
          <CustomersProvider>
          <TracksProvider>
          <EntryActionsProvider>
          <AppShell>
            <Routes>
              <Route path="/" element={<Overview />} />
              <Route path="/entries" element={<Navigate to="/" replace />} />
              <Route path="/entries/new" element={<NewEntry />} />
              <Route path="/entries/:id" element={<EntryDetail />} />
              <Route path="/entries/:id/edit" element={<EditEntry />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/dues" element={<Dues />} />
              <Route path="/customers/:id" element={<CustomerDetail />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/billing" element={<BillingPage />} />
              {session?.isAdmin && <Route path="/host" element={<Host />} />}
              {session?.isAdmin && <Route path="/host/billing" element={<HostBilling />} />}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AppShell>
          </EntryActionsProvider>
          </TracksProvider>
          </CustomersProvider>
        </EntriesProvider>
      );
  }
}

export default function App() {
  const backend = getBackend();
  return (
    <BrowserRouter>
      <RouteEffects />
      <UpdatePrompt />
      <ToastProvider>
        <Routes>
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route
            path="/pay"
            element={
              <Suspense fallback={null}>
                <Pay />
              </Suspense>
            }
          />
          <Route
            path="/s"
            element={
              <Suspense fallback={null}>
                <Track />
              </Suspense>
            }
          />
          <Route
            path="*"
            element={
              backend ? (
                <AppStateProvider backend={backend}>
                  <Gate />
                </AppStateProvider>
              ) : (
                <SetupRequiredScreen />
              )
            }
          />
        </Routes>
      </ToastProvider>
    </BrowserRouter>
  );
}
