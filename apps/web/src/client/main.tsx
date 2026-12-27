import '@fontsource-variable/bricolage-grotesque';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { unlockSoundOnTouch } from './sound/player.ts';

unlockSoundOnTouch();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
