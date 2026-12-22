import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import ProtectedRoute from './components/ProtectedRoute';
import { Toasts } from './components/ui';
import { LiveProvider } from './context/LiveContext';
import { followPointer } from './lib/motion';

// Visitors download the landing page only. Everything else loads when it is opened.
const Lost = lazy(() => import('./pages/LostPage'));
const Shell = lazy(() => import('./components/Shell'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const MarketPage = lazy(() => import('./pages/MarketPage'));
const AdDetailsPage = lazy(() => import('./pages/AdDetailsPage'));
const CreateAdPage = lazy(() => import('./pages/CreateAdPage'));
const OffersPage = lazy(() => import('./pages/OffersPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const ChatsPage = lazy(() => import('./pages/ChatsPage'));
const JobBoardPage = lazy(() => import('./pages/JobBoardPage'));

function App() {
  useEffect(followPointer, []);
  return (
    <LiveProvider>
      <Suspense fallback={<div className="page-loading" role="status"><span className="sr-only">Loading</span></div>}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password/:token" element={<ResetPasswordPage />} />

          <Route element={<ProtectedRoute><Shell /></ProtectedRoute>}>
            <Route path="/home" element={<HomePage />} />
            <Route path="/market" element={<MarketPage />} />
            <Route path="/dashboard" element={<Navigate to="/market" replace />} />
            <Route path="/ads/:id" element={<AdDetailsPage />} />
            <Route path="/create-ad" element={<ProtectedRoute roles={['farmer']}><CreateAdPage /></ProtectedRoute>} />
            <Route path="/my-offers" element={<ProtectedRoute roles={['buyer', 'farmer']}><OffersPage /></ProtectedRoute>} />
            <Route path="/orders" element={<ProtectedRoute roles={['buyer', 'farmer']}><OrdersPage /></ProtectedRoute>} />
            <Route path="/chats" element={<ChatsPage />} />
            <Route path="/chat/:conversationId" element={<ChatsPage />} />
            <Route path="/jobs" element={<JobBoardPage />} />
          </Route>

          <Route path="*" element={<Lost />} />
        </Routes>
      </Suspense>
      <Toasts />
    </LiveProvider>
  );
}

export default App;
