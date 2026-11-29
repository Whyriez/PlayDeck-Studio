import { useEffect } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ensureBackendReady } from './api/backendConfig';
import { DashboardPage } from './pages/DashboardPage';
import { IntakePage } from './pages/IntakePage';
import { StudioPage } from './pages/StudioPage';

const rawBase = import.meta.env.BASE_URL || '/';
const useHashRouter =
  import.meta.env.VITE_ROUTER_MODE === 'hash' || rawBase === './' || rawBase === '.';
const routerBase =
  rawBase === '/' || rawBase === './' || rawBase === '.'
    ? undefined
    : rawBase.replace(/\/+$/, '');

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/projects/new" element={<IntakePage />} />
      <Route path="/projects/:projectId/intake" element={<IntakePage />} />
      <Route path="/projects/:projectId/studio" element={<StudioPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  useEffect(() => {
    void ensureBackendReady();
  }, []);

  if (useHashRouter) {
    return (
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    );
  }

  return (
    <BrowserRouter basename={routerBase}>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
