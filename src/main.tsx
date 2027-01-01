import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initTheme } from './app/theme';
import './app/useInstallPrompt'; // capture the install prompt early
import { registerServiceWorker } from './pwa';
import './styles/tokens.css';
import './styles/app.css';
import './styles/glass.css';
import './styles/billing.css';

initTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerServiceWorker();
