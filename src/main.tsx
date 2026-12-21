import { Capacitor } from '@capacitor/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';
import { initNativeUpdaterBoot } from './services/updateService';

if (Capacitor.isNativePlatform()) {
  // Confirmar arranque del bundle OTA inmediatamente y evitar conflictos con Service Worker
  initNativeUpdaterBoot();
} else {
  // En Web / PWA (incluye iPhone Safari y Chrome) activar auto-actualización PWA
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
