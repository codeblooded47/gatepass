import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import '@fontsource-variable/plus-jakarta-sans';
import { AuthProvider } from './auth/AuthContext';
import { router } from './router';
import './index.css';

// Auto-reload once when a new deploy replaces hashed lazy chunks.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const key = 'spotlight_chunk_reload_at';
  const last = Number(sessionStorage.getItem(key) ?? 0);
  if (Date.now() - last > 15_000) {
    sessionStorage.setItem(key, String(Date.now()));
    window.location.reload();
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
);
