import React, { useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home } from 'lucide-react';
import FleetcoLogo from '@/components/home/FleetcoLogo';
import PortalLoginForm, { MASTER_DEMO_EMAIL } from '@/components/auth/PortalLoginForm';
import SandboxDemoEntry from '@/components/auth/SandboxDemoEntry';
import PageMeta from '@/components/home/PageMeta';
import { HOME_IMAGES } from '@/lib/homeImages';
import { initDriverBackgroundSupport } from '@/lib/driverBackground';
import { useAuth } from '@/lib/AuthContext';

/** Tenant portal — email/password for publish; one-click only on local Try Live. */
export default function DriverLogin() {
  const { appPublicSettings } = useAuth();
  const sandboxDemo = Boolean(appPublicSettings?.public_settings?.sandbox_demo);

  useEffect(() => {
    initDriverBackgroundSupport();
  }, []);

  return (
    <div className="min-h-screen grid lg:grid-cols-2 font-body">
      <PageMeta
        title="Tenant portal"
        description="Sign in to the GJ Rentals tenant portal."
        path="/driver/login"
      />

      <div className="relative hidden lg:block overflow-hidden order-2 lg:order-1">
        <motion.div
          className="absolute inset-0 bg-cover bg-center"
          initial={{ scale: 1.05 }}
          animate={{ scale: 1 }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
          style={{ backgroundImage: `url("${HOME_IMAGES.resident}")` }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--gj-ink)] via-[var(--gj-ink)]/55 to-[var(--gj-ink)]/15" />
        <div className="absolute bottom-0 left-0 right-0 p-10 text-[#f7f8fa]">
          <p className="font-display text-3xl font-extrabold tracking-tight mb-2">Your home portal</p>
          <p className="text-[#f7f8fa]/85 max-w-sm leading-relaxed">
            Request maintenance, message your property team, and keep updates in one place.
          </p>
        </div>
      </div>

      <div className="flex flex-col justify-center bg-[var(--gj-mist)] px-6 py-12 sm:px-10 lg:px-16 order-1 lg:order-2">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center justify-between mb-10">
            <Link to="/">
              <FleetcoLogo size={40} tone="light" />
            </Link>
            <Link to="/" className="text-sm font-display font-semibold text-[var(--gj-ink)]/50 hover:text-[var(--gj-sage)]">
              Home
            </Link>
          </div>

          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
            <div className="flex items-center gap-3 mb-3">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-sm bg-[var(--gj-fog)] text-[var(--gj-sage)]">
                <Home className="w-5 h-5" />
              </span>
              <h1 className="font-display text-3xl font-extrabold text-[var(--gj-ink)] tracking-tight">Tenant portal</h1>
            </div>
            <p className="text-[var(--gj-ink)]/60 text-sm mb-6">
              Sign in with <span className="font-semibold text-[var(--gj-ink)]">{MASTER_DEMO_EMAIL}</span>
            </p>

            <div className="bg-white/90 border border-[var(--gj-ink)]/10 rounded-sm p-6 sm:p-8 space-y-6">
              <PortalLoginForm
                variant="light"
                submitLabel="Sign in to tenant portal"
                driverMode
                defaultEmail={MASTER_DEMO_EMAIL}
              />
              {sandboxDemo ? (
                <div className="border-t border-[var(--gj-ink)]/10 pt-5">
                  <SandboxDemoEntry
                    tone="light"
                    roles={['tenant']}
                    heading="Or one-click (local Try Live only)"
                  />
                </div>
              ) : null}
            </div>

            <p className="text-center text-sm text-[var(--gj-ink)]/55 mt-6">
              Landlord?{' '}
              <Link to="/login" className="text-[var(--gj-sage)] font-display font-semibold hover:underline">
                Landlord portal
              </Link>
            </p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

export function DriverLoginRedirect() {
  return <Navigate to="/driver/login" replace />;
}
