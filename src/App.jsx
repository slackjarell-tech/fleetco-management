import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
// Add page imports here
import Home from './pages/Home';
import Dashboard from './pages/Dashboard';
import LoadBoard from './pages/LoadBoard';
import Invoices from './pages/Invoices';
import CompanyTerritories from './pages/CompanyTerritories';
import FuelAudits from './pages/FuelAudits';
import FuelStations from './pages/FuelStations';
import Fleet from './pages/Fleet';
import Reports from './pages/Reports';
import Accounting from './pages/Accounting';
import AppLayout from './components/AppLayout';
import Login from './pages/Login';
import Register from './pages/Register';
import BrokerRegister from './pages/BrokerRegister';

import WorkOrders from './pages/WorkOrders';
import Customers from './pages/Customers';
import Team from './pages/Team';
import Inspections from './pages/Inspections';
import Maintenance from './pages/Maintenance';
import Drivers from './pages/Drivers.jsx';
import RepairsDashboard from './pages/RepairsDashboard';
import PartInventory from './pages/PartInventory';
import MaintenanceCalendar from './pages/MaintenanceCalendar';
import PreTripChecklist from './pages/PreTripChecklist';
import HOSReport from './pages/HOSReport';
import Diagnostics from './pages/Diagnostics';
import Vendors from './pages/Vendors';
import Assistant from './pages/Assistant';
import ExecutiveDashboard from './pages/ExecutiveDashboard';
import LoadMarketplaceExecutive from './pages/LoadMarketplaceExecutive';
import Messages from './pages/Messages';
import Navigation from './pages/Navigation';
import FleetPnL from './pages/FleetPnL';
import FleetCommand from './pages/FleetCommand';
import MyDeliveryRoute from './pages/MyDeliveryRoute';
import Payroll from './pages/Payroll';
import RouteBuilder from './pages/RouteBuilder';
import InvestorOverview from './pages/InvestorOverview';
import IFTADashboard from './pages/IFTADashboard';
import TimeClock from './pages/TimeClock';
import DriverPayrollSummary from './pages/DriverPayrollSummary';
import ComplianceTracker from './pages/ComplianceTracker';
import IncidentReports from './pages/IncidentReports';
import FleetMap from './pages/FleetMap';
import YardManagement from './pages/YardManagement';
import DriverScorecard from './pages/DriverScorecard';
import VehicleTCO from './pages/VehicleTCO';
import DevFeedbackDashboard from './pages/DevFeedbackDashboard';
import CustomerInsights from './pages/CustomerInsights';
import CustomerManual from './pages/CustomerManual';
import CustomerTutorial from './pages/CustomerTutorial';
import SystemManual from './pages/SystemManual';
import MarketingMaterials from './pages/MarketingMaterials';
import ChangePassword from './pages/ChangePassword';
import SetPassword from './pages/SetPassword';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import ServiceTemplates from './pages/ServiceTemplates';
import VehiclePartsResearch from './pages/VehiclePartsResearch';
import ModulePreferences from './pages/ModulePreferences';
import NotificationPreferences from './pages/NotificationPreferences';
import Advertisement from './pages/Advertisement';
import MarketingGallery from './pages/MarketingGallery';
import CompetitiveAnalysis from './pages/CompetitiveAnalysis';
import Revan from './pages/Revan';
import SubscriptionBilling from './pages/SubscriptionBilling';
import FleetCoPayroll from './pages/FleetCoPayroll';
import SltMarketingHub from './pages/SltMarketingHub';
import SltBillingHub from './pages/SltBillingHub';
import EldPortal from './pages/EldPortal';
import JobsBoardPublic from './pages/JobsBoardPublic';
import JobDetailPublic from './pages/JobDetailPublic';
import HiringHub from './pages/HiringHub';
import RouteDashboard from './pages/RouteDashboard';
import DataBackup from './pages/DataBackup';
import DriverLogin from './pages/driver/DriverLogin';
import DriverMobileLayout from './components/mobile/DriverMobileLayout';
import DriverMobileHome from './pages/driver/DriverMobileHome';
import DriverScan from './pages/driver/DriverScan';
import DriverDashcam from './pages/driver/DriverDashcam';
import DriverSharedVideos from './pages/driver/DriverSharedVideos';
import DriverFuelStations from './pages/driver/DriverFuelStations';
import DriverFuelCards from './pages/driver/DriverFuelCards';
import DriverWorkOrders from './pages/driver/DriverWorkOrders';
import DriverScans from './pages/DriverScans';
import DriverMedia from './pages/DriverMedia';
import About from './pages/About';
import Contact from './pages/Contact';
import PricingPage from './pages/PricingPage';
import FeaturesPage from './pages/FeaturesPage';
import DriverAppPage from './pages/DriverAppPage';
import YardManagementPage from './pages/YardManagementPage';
import Privacy from './pages/Privacy';
import Terms from './pages/Terms';
import LoadBoardMarketingPage from './pages/marketing/LoadBoardMarketingPage';
import ForBrokersPage from './pages/marketing/ForBrokersPage';
import ForFleetsPage from './pages/marketing/ForFleetsPage';
import ComparePage from './pages/marketing/ComparePage';
import StartTrialPage from './pages/marketing/StartTrialPage';
import OwnerOperatorSoftwarePage from './pages/marketing/OwnerOperatorSoftwarePage';
import BrokerApplications from './pages/BrokerApplications';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Render the main app
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/login/driver" element={<Navigate to="/driver/login" replace />} />
      <Route path="/driver/login" element={<DriverLogin />} />
      <Route path="/register" element={<Register />} />
      <Route path="/broker-signup" element={<BrokerRegister />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* FleetCo Driver mobile app — iOS / Android + mobile web */}
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/driver/login" replace />} />}>
        <Route path="/driver" element={<DriverMobileLayout />}>
          <Route index element={<DriverMobileHome />} />
          <Route path="clock" element={<TimeClock />} />
          <Route path="route" element={<MyDeliveryRoute />} />
          <Route path="scan" element={<DriverScan />} />
          <Route path="dashcam" element={<DriverDashcam />} />
          <Route path="videos" element={<DriverSharedVideos />} />
          <Route path="loads" element={<LoadBoard />} />
          <Route path="navigation" element={<Navigation />} />
          <Route path="messages" element={<Messages />} />
          <Route path="hos" element={<HOSReport />} />
          <Route path="inspections" element={<Inspections />} />
          <Route path="fuel" element={<FuelAudits />} />
          <Route path="fuel-stations" element={<DriverFuelStations />} />
          <Route path="fuel-cards" element={<DriverFuelCards />} />
          <Route path="workorders" element={<DriverWorkOrders />} />
          <Route path="pretrip" element={<PreTripChecklist />} />
          <Route path="incidents" element={<IncidentReports />} />
          <Route path="change-password" element={<ChangePassword />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route path="/set-password" element={<SetPassword />} />
        <Route path="/portal" element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="loads" element={<LoadBoard />} />
          <Route path="invoices" element={<Invoices />} />
          <Route path="fuel" element={<FuelAudits />} />
          <Route path="fuel-stations" element={<FuelStations />} />
          <Route path="fleet" element={<Fleet />} />
          <Route path="reports" element={<Reports />} />
          <Route path="accounting" element={<Accounting />} />
          <Route path="repairs" element={<RepairsDashboard />} />
          <Route path="workorders" element={<WorkOrders />} />
          <Route path="customers" element={<Customers />} />
          <Route path="team" element={<Navigate to="/portal/customers" replace />} />
          <Route path="inspections" element={<Inspections />} />
          <Route path="maintenance" element={<Maintenance />} />
          <Route path="drivers" element={<Drivers />} />
          <Route path="parts" element={<PartInventory />} />
          <Route path="vehicle-lookup" element={<VehiclePartsResearch />} />
          <Route path="calendar" element={<MaintenanceCalendar />} />
          <Route path="pretrip" element={<PreTripChecklist />} />
          <Route path="hos" element={<HOSReport />} />
          <Route path="diagnostics" element={<Diagnostics />} />
          <Route path="vendors" element={<Vendors />} />
          <Route path="company-territories" element={<CompanyTerritories />} />
          <Route path="assistant" element={<Assistant />} />
          <Route path="executive" element={<ExecutiveDashboard />} />
          <Route path="load-marketplace" element={<LoadMarketplaceExecutive />} />
          <Route path="billing" element={<SubscriptionBilling />} />
          <Route path="fleetco-payroll" element={<FleetCoPayroll />} />
          <Route path="customer-insights" element={<CustomerInsights />} />
          <Route path="messages" element={<Messages />} />
          <Route path="navigation" element={<Navigation />} />
          <Route path="fleetpnl" element={<FleetPnL />} />
          <Route path="pd-command" element={<FleetCommand />} />
          <Route path="fleet-command" element={<FleetCommand />} />
          <Route path="my-route" element={<MyDeliveryRoute />} />
          <Route path="payroll" element={<Payroll />} />
          <Route path="route-builder" element={<RouteBuilder />} />
          <Route path="route-dashboard" element={<RouteDashboard />} />
          <Route path="ifta" element={<IFTADashboard />} />
          <Route path="timeclock" element={<TimeClock />} />
          <Route path="driver-payroll" element={<DriverPayrollSummary />} />
          <Route path="compliance" element={<ComplianceTracker />} />
          <Route path="incidents" element={<IncidentReports />} />
          <Route path="fleet-map" element={<FleetMap />} />
          <Route path="yard-management" element={<YardManagement />} />
          <Route path="scorecard" element={<DriverScorecard />} />
          <Route path="tco" element={<VehicleTCO />} />
          <Route path="dev-feedback" element={<DevFeedbackDashboard />} />
          <Route path="change-password" element={<ChangePassword />} />
          <Route path="service-templates" element={<ServiceTemplates />} />
          <Route path="module-preferences" element={<ModulePreferences />} />
          <Route path="notification-preferences" element={<NotificationPreferences />} />
          <Route path="advertisement" element={<Advertisement />} />
          <Route path="marketing-gallery" element={<MarketingGallery />} />
          <Route path="competitive-analysis" element={<CompetitiveAnalysis />} />
          <Route path="revan" element={<Revan />} />
          <Route path="slt-marketing" element={<SltMarketingHub />} />
          <Route path="hiring" element={<HiringHub />} />
          <Route path="broker-applications" element={<BrokerApplications />} />
          <Route path="slt-billing" element={<SltBillingHub />} />
          <Route path="eld" element={<EldPortal />} />
          <Route path="data-backup" element={<DataBackup />} />
          <Route path="driver-scans" element={<DriverScans />} />
          <Route path="driver-media" element={<DriverMedia />} />
          <Route path="manual" element={<CustomerManual />} />
          <Route path="tutorial" element={<CustomerTutorial />} />
        </Route>
      </Route>
      <Route path="/fleet-owners" element={<Navigate to="/for-fleets" replace />} />
      <Route path="/manual" element={<Navigate to="/portal/manual" replace />} />
      <Route path="/tutorial" element={<Navigate to="/portal/tutorial" replace />} />
      <Route path="/system-manual" element={<SystemManual />} />
      <Route path="/materials" element={<MarketingMaterials />} />
      <Route path="/about" element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/pricing" element={<PricingPage />} />
      <Route path="/features" element={<FeaturesPage />} />
      <Route path="/driver-app" element={<DriverAppPage />} />
      <Route path="/yard-management" element={<YardManagementPage />} />
      <Route path="/load-board" element={<LoadBoardMarketingPage />} />
      <Route path="/for-brokers" element={<ForBrokersPage />} />
      <Route path="/for-fleets" element={<ForFleetsPage />} />
      <Route path="/compare" element={<ComparePage />} />
      <Route path="/start-trial" element={<StartTrialPage />} />
      <Route path="/owner-operator-software" element={<OwnerOperatorSoftwarePage />} />
      <Route path="/jobs" element={<JobsBoardPublic />} />
      <Route path="/jobs/:slug" element={<JobDetailPublic />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/overview" element={<InvestorOverview />} />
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
  )
}

export default App