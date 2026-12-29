import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider, Navigate, useLocation } from 'react-router-dom';

import './styles/globals.css';
import './styles/components.css';
import './styles/themes.css';
import './styles/mobile.css';
import { loadAccent, loadDisplayPrefs } from './lib/helpers.js';
import { loadTheme } from './lib/themes.js';
import { registerServiceWorker } from './lib/registerSW.js';

import { AuthProvider, useAuth } from './components/AuthProvider.jsx';
import Spinner from './components/shared/Spinner.jsx';
const App = React.lazy(() => import('./App.jsx'));
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import { appChildren, Landing, PublicForm, PublicReview, ClientDocument } from './routes.jsx';
import { RouteError } from './components/ErrorBoundary.jsx';
import { needsSetup } from './lib/velvetSetup.js';

// Installable app + offline shell (production only; never in dev).
registerServiceWorker();

// Apply saved theme + display preferences on start.
loadTheme();
loadAccent();
loadDisplayPrefs();

// Gate the app behind authentication.
function RequireAuth({ children }) {
  const location = useLocation();
  const { loading, session, user, settings } = useAuth();
  if (loading) {
    return (
      <div className="auth-wrap">
        <Spinner large />
      </div>
    );
  }
  if (!session && location.pathname === '/') {
    return <React.Suspense fallback={<div className="auth-wrap"><Spinner large /></div>}><Landing /></React.Suspense>;
  }
  if (!session) return <Navigate to="/login" state={{ returnTo: location.pathname + location.search + location.hash }} replace />;
  const setup = settings?.ui_preferences?.velvetSetup;
  const marker = sessionStorage.getItem('velvet-setup-return');
  if (marker && ['/calendar','/inbox'].includes(location.pathname) && location.search) {
    try {
      const intent = JSON.parse(marker);
      if (intent.user === user.id && intent.path === location.pathname && Date.now() - intent.at < 1800000) {
        return <Navigate to={'/welcome' + location.search} replace />;
      }
    } catch { /* Ignore expired browser state. */ }
  }
  if (location.pathname === '/welcome' && marker) sessionStorage.removeItem('velvet-setup-return');
  if ((location.pathname === '/' || location.pathname === '/today') && settings && needsSetup(user, setup)) {
    return <Navigate to="/welcome" replace />;
  }
  return children;
}

const publicPage = (element) => <React.Suspense fallback={<div className="auth-wrap"><Spinner large /></div>}>{element}</React.Suspense>;

const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  { path: '/f/:slug', element: publicPage(<PublicForm />) },
  { path: '/r/:token', element: publicPage(<PublicReview />) },
  { path: '/document', element: publicPage(<ClientDocument />) },
  { path: '/register', element: <Register /> },
  {
    path: '/',
    element: (
      <RequireAuth>
        <React.Suspense fallback={<div className="auth-wrap"><Spinner large /></div>}><App /></React.Suspense>
      </RequireAuth>
    ),
    errorElement: <RouteError />,
    children: appChildren,
  },
]);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </React.StrictMode>
);
