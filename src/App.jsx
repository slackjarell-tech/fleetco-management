import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
import Home from './pages/Home';
import Dashboard from './pages/Dashboard';
import Invoices from './pages/Invoices';
import Fleet from './pages/Fleet';
import AppLayout from './components/AppLayout';
import Login from './pages/Login';
import WorkOrders from './pages/WorkOrders';
import Inspections from './pages/Inspections';
import Drivers from './pages/Drivers.jsx';
import PartInventory from './pages/PartInventory';
import Messages from './pages/Messages';
import CustomerManual from './pages/CustomerManual';
import CustomerTutorial from './pages/CustomerTutorial';
import ChangePassword from './pages/ChangePassword';
import SetPassword from './pages/SetPassword';
import DriverLogin from './pages/driver/DriverLogin';
import DriverMobileLayout from './components/mobile/DriverMobileLayout';
import DriverMobileHome from './pages/driver/DriverMobileHome';
import DriverWorkOrders from './pages/driver/DriverWorkOrders';
import About from './pages/About';
import Contact from './pages/Contact';
import Privacy from './pages/Privacy';
import Terms from './pages/Terms';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/login/driver" element={<Navigate to="/driver/login" replace />} />
      <Route path="/driver/login" element={<DriverLogin />} />
      <Route path="/register" element={<Navigate to="/" replace />} />
      <Route path="/broker-signup" element={<Navigate to="/" replace />} />
      <Route path="/forgot-password" element={<Navigate to="/" replace />} />
      <Route path="/reset-password" element={<Navigate to="/" replace />} />

      {/* Resident portal — PMS only */}
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/driver/login" replace />} />}>
        <Route path="/driver" element={<DriverMobileLayout />}>
          <Route index element={<DriverMobileHome />} />
          <Route path="messages" element={<Messages />} />
          <Route path="inspections" element={<Inspections />} />
          <Route path="workorders" element={<DriverWorkOrders />} />
          <Route path="change-password" element={<ChangePassword />} />
          <Route path="*" element={<Navigate to="/driver" replace />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route path="/set-password" element={<SetPassword />} />
        <Route path="/portal" element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="invoices" element={<Invoices />} />
          <Route path="fleet" element={<Fleet />} />
          <Route path="workorders" element={<WorkOrders />} />
          <Route path="drivers" element={<Drivers />} />
          <Route path="parts" element={<PartInventory />} />
          <Route path="messages" element={<Messages />} />
          <Route path="change-password" element={<ChangePassword />} />
          <Route path="manual" element={<CustomerManual />} />
          <Route path="tutorial" element={<CustomerTutorial />} />
          <Route path="*" element={<Navigate to="/portal" replace />} />
        </Route>
      </Route>

      <Route path="/tutorial" element={<Navigate to="/portal/tutorial" replace />} />
      <Route path="/about" element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/manual" element={<Navigate to="/portal/manual" replace />} />
      <Route path="/jobs" element={<Navigate to="/contact" replace />} />
      <Route path="/jobs/:slug" element={<Navigate to="/contact" replace />} />
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  );
}

export default App;
