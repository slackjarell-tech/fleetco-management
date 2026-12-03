import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HOME_IMAGES } from '@/lib/homeImages';
import SandboxDemoEntry from '@/components/auth/SandboxDemoEntry';
import { useAuth } from '@/lib/AuthContext';

/** Centered courtyard hero — brand first; password portals on publish, one-click only in local sandbox. */
export default function HeroSection() {
  const { appPublicSettings } = useAuth();
  const sandboxDemo = Boolean(appPublicSettings?.public_settings?.sandbox_demo);

  return (
    <section id="home" className="relative min-h-[100svh] flex items-center justify-center overflow-hidden">
      <motion.div
        className="absolute inset-0"
        initial={{ scale: 1.1, opacity: 0.85 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
        style={{
          backgroundImage: `url("${HOME_IMAGES.hero}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center 40%',
        }}
      />
      <div className="absolute inset-0 bg-[var(--gj-ink)]/62" />
      <div className="absolute inset-0 bg-gradient-to-b from-[var(--gj-ink)]/75 via-[var(--gj-ink)]/35 to-[var(--gj-ink)]/80" />

      <div className="relative z-10 w-full max-w-3xl mx-auto px-5 sm:px-8 text-center pt-20 pb-16">
        <motion.p
          className="font-display text-5xl sm:text-6xl md:text-7xl lg:text-8xl font-bold text-white tracking-tight mb-6"
          initial={{ opacity: 0, y: 36 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        >
          GJ Rentals
        </motion.p>
        <motion.h1
          className="font-body text-lg sm:text-xl md:text-2xl font-medium text-white/95 max-w-lg mx-auto leading-relaxed mb-3"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.28 }}
        >
          Neighborhood homes, looked after.
        </motion.h1>
        <motion.p
          className="font-body text-sm sm:text-base text-white/90 max-w-md mx-auto mb-10 leading-relaxed"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.4 }}
        >
          {sandboxDemo
            ? 'Private demo — open a portal in one click.'
            : 'Private demo — sign in with your master email and password.'}
        </motion.p>
        <motion.div
          className="max-w-sm mx-auto"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.52 }}
        >
          {sandboxDemo ? (
            <SandboxDemoEntry tone="dark" roles={['tenant', 'property_manager']} heading="" />
          ) : (
            <div className="flex flex-col gap-2.5">
              <Link
                to="/driver/login"
                className="inline-flex items-center justify-center font-semibold px-6 py-3.5 rounded-full bg-[var(--gj-glow)] hover:bg-white text-[var(--gj-ink)] transition-colors"
              >
                Tenant portal
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center font-semibold px-6 py-3.5 rounded-full border-2 border-white/70 hover:border-white hover:bg-white/10 text-white transition-colors"
              >
                Landlord / Property manager
              </Link>
            </div>
          )}
        </motion.div>
      </div>

      <motion.div
        className="absolute bottom-8 left-1/2 -translate-x-1/2 text-white/70 text-xs tracking-[0.2em] uppercase font-body"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.1, duration: 0.8 }}
      >
        Scroll
      </motion.div>
    </section>
  );
}
