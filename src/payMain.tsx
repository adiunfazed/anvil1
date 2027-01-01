/**
 * The pay page on its own (dist/pay/index.html): what a customer opens from a
 * WhatsApp pay link. Only this page's code loads — no sign-in, no database.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Pay } from './pages/Pay';
import './styles/tokens.css';
import './styles/app.css';
import './styles/glass.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Pay />
  </StrictMode>,
);
