import ReactDOM from 'react-dom/client';
import './index.css';
import { App } from './App';
import { initSync } from './store/sync';
import { ErrorBoundary } from './ui/ErrorBoundary';

initSync();
ReactDOM.createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
