import React from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import FleetcoLogo from '@/components/home/FleetcoLogo';
import PortalLoginForm from '@/components/auth/PortalLoginForm';
import PageMeta from '@/components/home/PageMeta';
import { HOME_IMAGES } from '@/lib/homeImages';

/** Staff portal — property managers & maintenance techs */
export default function Login() {
  const [searchParams] = useSearchParams();
  if (searchParams.get('app') === 'driver') {
    return <Navigate to="/driver/login" replace />;
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 font-body">
      <PageMeta
        title="Staff sign in"
        description="Sign in to the GJ Rentals staff portal for property managers and maintenance techs."
        path="/login"
      />

      <div className="relative hidden lg:block overflow-hidden">
        <motion.div
          className="absolute inset-0 bg-cover bg-center"
          initial={{ scale: 1.05 }}
          animate={{ scale: 1 }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
          style={{ backgroundImage: `url("${HOME_IMAGES.login}")` }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--gj-ink)] via-[var(--gj-ink)]/50 to-[var(--gj-ink)]/10" />
        <div className="absolute bottom-0 left-0 right-0 p-10 text-[#f7f8fa]">
          <p className="font-display text-3xl font-bold tracking-tight mb-2">GJ Rentals</p>
          <p className="font-body text-white/85 max-w-sm leading-relaxed">
            Staff portal for units, work orders, and resident messages.
          </p>
        </div>
      </div>

      <div className="flex flex-col justify-center bg-[var(--gj-mist)] px-6 py-12 sm:px-10 lg:px-16">
        <div className="w-full max-w-md mx-auto">
          <Link to="/" className="inline-block mb-10">
            <FleetcoLogo size={42} tone="light" />
          </Link>

          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
            <h1 className="font-display text-3xl font-extrabold text-[var(--gj-ink)] tracking-tight mb-2">Staff sign in</h1>
            <p className="text-[var(--gj-ink)]/60 text-sm mb-8 font-body">Property managers and maintenance techs.</p>

            <div className="bg-white/90 border border-[var(--gj-ink)]/10 rounded-sm p-6 sm:p-8">
              <PortalLoginForm
                variant="light"
                submitLabel="Sign in"
                demoRole="property_manager"
                demoLabel="Use demo property manager email"
              />
            </div>

            <p className="text-center text-sm text-[var(--gj-ink)]/55 mt-6">
              Resident?{' '}
              <Link to="/driver/login" className="text-[var(--gj-sage)] font-display font-semibold hover:underline">
                Resident portal
              </Link>
              {' · '}
              <Link to="/" className="hover:underline">
                Home
              </Link>
            </p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
