import '@fontsource-variable/bricolage-grotesque';
import './styles.css';
import './controls.css';
import './start/start.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadLanguage } from './i18n.ts';
import { watchScreen } from './menu/screen.ts';
import { unlockSoundOnTouch } from './sound/player.ts';

unlockSoundOnTouch();
watchScreen();
// Menyimpan game di perangkat, supaya bisa dibuka dan main lawan bot tanpa internet.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

// App baru dimuat setelah bahasanya siap, karena sebagian teksnya disusun saat filenya dibaca.
await loadLanguage();
const { App } = await import('./App.tsx');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
