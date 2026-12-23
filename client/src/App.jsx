import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import ToastViewport from './components/ToastViewport.jsx';
import ProtectedRoute from './auth/ProtectedRoute.jsx';
import AppLayout from './components/AppLayout.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Projects from './pages/Projects.jsx';
import ProjectLayout from './pages/ProjectLayout.jsx';
import Overview from './pages/Overview.jsx';
import Services from './pages/Services.jsx';
import Incidents from './pages/Incidents.jsx';
import IncidentDetail from './pages/IncidentDetail.jsx';
import Members from './pages/Members.jsx';
import Alerts from './pages/Alerts.jsx';
import NotFound from './pages/NotFound.jsx';
import Landing from './pages/Landing.jsx';
import Settings from './pages/Settings.jsx';

const IllustrationGallery = import.meta.env.DEV
  ? lazy(() => import('./pages/IllustrationGallery.jsx'))
  : null;

export default function App() {
  return (
    <>
      <ToastViewport />
      <Routes>
      <Route path="/" element={<Landing />} />
      {IllustrationGallery && <Route path="/design/illustrations" element={<Suspense fallback={null}><IllustrationGallery /></Suspense>} />}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:projectId" element={<ProjectLayout />}>
            <Route index element={<Overview />} />
            <Route path="services" element={<Services />} />
            <Route path="incidents" element={<Incidents />} />
            <Route path="incidents/:incidentId" element={<IncidentDetail />} />
            <Route path="members" element={<Members />} />
            <Route path="alerts" element={<Alerts />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="/projects/*" element={<NotFound />} />
        </Route>
      </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
