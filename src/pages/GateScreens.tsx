import { CircleAlert, LogOut, Settings2, ShieldAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../app/AppState';
import { BrandMark } from '../components/Brand';
import { Button, Spinner } from '../components/ui';
import { PRODUCT_NAME, SUPPORT_CONTACT } from '../config';
import { missingFirebaseConfig } from '../data/firebaseApp';

export function LoadingScreen() {
  return (
    <div className="full-center">
      <div className="loading-screen">
        <BrandMark size={64} />
        <Spinner label={`Loading ${PRODUCT_NAME}`} />
      </div>
    </div>
  );
}

function CenteredCard({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className="full-center">
      <div className="card">
        <span className="empty__icon" style={{ margin: 0 }}>
          <Icon size={26} aria-hidden="true" />
        </span>
        <h1>{title}</h1>
        {children}
      </div>
    </div>
  );
}

export function AccountErrorScreen() {
  const { error, retry, backend } = useApp();
  return (
    <CenteredCard icon={CircleAlert} title="Couldn’t load your shop">
      <p className="muted">{error}</p>
      <div className="stack gap-2" style={{ width: '100%' }}>
        <Button variant="primary" size="lg" block onClick={retry}>
          Try Again
        </Button>
        <Button variant="plain" block icon={LogOut} onClick={() => backend.signOut()}>
          Sign Out
        </Button>
      </div>
    </CenteredCard>
  );
}

export function SuspendedScreen() {
  const { backend, shop } = useApp();
  return (
    <CenteredCard icon={ShieldAlert} title="Account paused">
      <p className="muted">
        {shop?.shopName ?? 'This shop'} has been paused. Your records are safe and come back if the account is turned on again.
      </p>
      {SUPPORT_CONTACT && <p className="muted">Contact: {SUPPORT_CONTACT}</p>}
      <Button variant="secondary" size="lg" block icon={LogOut} onClick={() => backend.signOut()}>
        Sign Out
      </Button>
    </CenteredCard>
  );
}

export function SetupRequiredScreen() {
  return (
    <CenteredCard icon={Settings2} title="Connect Firebase">
      <p className="muted">
        Add these to <code>.env.local</code> (see SETUP.md), then restart {PRODUCT_NAME}:
      </p>
      <ul className="muted" style={{ margin: 0, padding: 0, listStyle: 'none', fontSize: 13 }}>
        {missingFirebaseConfig.map((k) => (
          <li key={k}>
            <code>{k}</code>
          </li>
        ))}
      </ul>
    </CenteredCard>
  );
}


