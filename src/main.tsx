import ReactDOM from 'react-dom/client';
import './index.css';
import { App } from './App';
import { Pricing as PricingPage } from './screens/Pricing';
import { initSync } from './store/sync';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { captureIncoming } from './ui/incoming';

// a shared workout link or a home-screen shortcut: read it before anything else touches the address
captureIncoming();
window.addEventListener('hashchange', captureIncoming);
initSync();
// the public pricing page needs no account and none of the app
const pricing = /^\/pricing\/?$/.test(location.pathname);
ReactDOM.createRoot(document.getElementById('root')!).render(<ErrorBoundary>{pricing ? <PricingPage /> : <App />}</ErrorBoundary>);
