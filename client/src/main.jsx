// main.jsx — the starting point of the phone app.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';

// English text uses the phone's own system font (San Francisco on iPhone).
// "Mukta" is bundled only for Marathi (Devanagari) letters, so they look clear on every phone and offline.
import '@fontsource/mukta/devanagari-400.css';
import '@fontsource/mukta/devanagari-600.css';
import './styles.css';
import './install.js';

import App from './App.jsx';
import { AuthProvider } from './auth.jsx';
import { ToastProvider } from './toast.jsx';

// Service worker = makes the app installable and open instantly; updates itself automatically.
registerSW({ immediate: true });

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </AuthProvider>
  </StrictMode>,
);
