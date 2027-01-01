/**
 * The status page on its own (dist/s/index.html): what a customer opens from a status link in a
 * WhatsApp update. Only this page's code loads, plus a small read-only database client.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Track } from './pages/Track';
import './styles/tokens.css';
import './styles/app.css';
import './styles/glass.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Track />
  </StrictMode>,
);
