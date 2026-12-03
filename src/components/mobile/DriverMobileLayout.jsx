import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, Navigate } from 'react-router-dom';
import { api } from '@/api/apiClient';
import {
  LayoutDashboard, Menu, LogOut, MessageCircle,
  X, ChevronRight, Lock, Wrench, ClipboardCheck, Home,
} from 'lucide-react';
import FleetcoLogo from '@/components/home/FleetcoLogo';
import CustomerPausedOverlay from '@/components/billing/CustomerPausedOverlay';
import { canAccessDriverApp, isGjRentalsMasterLogin } from '@/lib/driverAccess';

const TABS = [
  { path: '/driver', label: 'Home', icon: LayoutDashboard, end: true },
  { path: '/driver/workorders', label: 'Requests', icon: Wrench },
  { path: '/driver/messages', label: 'Messages', icon: MessageCircle },
  { path: '/driver/inspections', label: 'Checklist', icon: ClipboardCheck },
];

const MORE_LINKS = [
  { path: '/driver/workorders', label: 'Maintenance requests', icon: Wrench },
  { path: '/driver/messages', label: 'Messages', icon: MessageCircle },
  { path: '/driver/inspections', label: 'Move-in checklist', icon: ClipboardCheck },
  { path: '/driver/change-password', label: 'Change password', icon: Lock },
];

export default function DriverMobileLayout() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    api.auth.me()
      .then((u) => {
        setUser(u);
        setAuthChecked(true);
      })
      .catch(() => setAuthChecked(true));
  }, []);

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[var(--gj-mist)] flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-[var(--gj-sage)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return <Navigate to="/driver/login" replace />;
  if (!canAccessDriverApp(user)) return <Navigate to="/portal" replace />;

  const tabActive = (tab) => (tab.end ? location.pathname === tab.path : location.pathname.startsWith(tab.path));

  return (
    <div className="min-h-screen bg-[var(--gj-mist)] flex flex-col max-w-lg mx-auto shadow-xl">
      <header className="bg-[var(--gj-ink)] text-white px-4 py-3 flex items-center gap-3 sticky top-0 z-30">
        <FleetcoLogo size={32} variant="icon" />
        <div className="flex-1 min-w-0">
          <div className="font-black text-sm truncate">GJ Rentals Resident</div>
          <div className="text-xs text-white/60 truncate">{user.full_name}</div>
        </div>
        <button type="button" onClick={() => setMoreOpen(true)} className="p-2 text-white/60 hover:text-white">
          <Menu className="w-5 h-5" />
        </button>
      </header>

      <main className="flex-1 pb-20 relative overflow-y-auto">
        <CustomerPausedOverlay user={user} billing={user.billing} />
        <Outlet context={{ user }} />
      </main>

      <nav className="fixed bottom-0 left-0 right-0 max-w-lg mx-auto bg-[var(--gj-ink)] border-t border-white/10 px-2 py-1.5 flex justify-around z-40 safe-area-pb">
        {TABS.map((tab) => {
          const active = tabActive(tab);
          return (
            <Link
              key={tab.path}
              to={tab.path}
              className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl min-w-[64px] ${active ? 'text-[var(--gj-glow)]' : 'text-white/45'}`}
            >
              <tab.icon className="w-5 h-5" />
              <span className="text-[10px] font-bold">{tab.label}</span>
            </Link>
          );
        })}
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end max-w-lg mx-auto">
          <div className="bg-white w-full rounded-t-2xl p-4 max-h-[70vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-black text-[var(--gj-ink)]">Resident menu</h2>
              <button type="button" onClick={() => setMoreOpen(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="space-y-1">
              {MORE_LINKS.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-slate-50"
                >
                  <link.icon className="w-5 h-5 text-[var(--gj-sage)]" />
                  <span className="flex-1 font-semibold text-slate-800 text-sm">{link.label}</span>
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </Link>
              ))}
              {isGjRentalsMasterLogin(user) && (
                <Link
                  to="/portal"
                  onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-slate-50 border-t border-slate-100 mt-2 pt-3"
                >
                  <Home className="w-5 h-5 text-[var(--gj-sage)]" />
                  <span className="flex-1 font-semibold text-slate-800 text-sm">Landlord portal</span>
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  api.auth.logout();
                  window.location.href = '/';
                }}
                className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-red-50 w-full text-left mt-2"
              >
                <LogOut className="w-5 h-5 text-red-500" />
                <span className="font-semibold text-red-600 text-sm">Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
