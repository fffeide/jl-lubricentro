import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { Spinner, ToastProvider } from './ui/ui';
import { startTheme } from './lib/theme';

startTheme();

const AdminApp = lazy(() => import('./admin/AdminApp'));
const HubApp = lazy(() => import('./hub/HubApp'));

const path = window.location.pathname.toLowerCase();
const invite = /^\/invitacion\/([a-z0-9]{4,20})$/i.exec(window.location.pathname)?.[1]?.toUpperCase() ?? null;
const isAdmin = path.startsWith('/paneladmin');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <Suspense fallback={<Spinner />}>{isAdmin ? <AdminApp /> : <HubApp invite={invite} />}</Suspense>
    </ToastProvider>
  </StrictMode>,
);
