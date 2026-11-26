import ReactDOM from 'react-dom/client';
import './index.css';
import { App } from './App';
import { initSync } from './store/sync';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { captureIncoming } from './ui/incoming';

// a shared workout link or a home-screen shortcut: read it before anything else touches the address
captureIncoming();
window.addEventListener('hashchange', captureIncoming);
initSync();
ReactDOM.createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
