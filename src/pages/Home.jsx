import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import HeroSection from '@/components/home/HeroSection';
import FooterSection from '@/components/home/FooterSection';
import NavBar from '@/components/home/NavBar';
import PageMeta from '@/components/home/PageMeta';
import SandboxDemoEntry from '@/components/auth/SandboxDemoEntry';
import { HOME_IMAGES } from '@/lib/homeImages';
import { useAuth } from '@/lib/AuthContext';

export default function Home() {
  const { appPublicSettings } = useAuth();
  const sandboxDemo = Boolean(appPublicSettings?.public_settings?.sandbox_demo);

  return (
    <div className="min-h-screen bg-[var(--gj-mist)] font-body text-[var(--gj-ink)] overflow-x-hidden">
      <PageMeta
        title="Neighborhood homes, looked after"
        description="GJ Rentals — residential property management with leasing help, care, and a simple resident portal."
      />
      <NavBar />
      <HeroSection />

      <section id="neighborhood" className="relative py-24 sm:py-28 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-[1.1fr_0.9fr] gap-12 lg:gap-16 items-center">
          <div>
            <motion.p
              className="text-[var(--gj-brass)] text-sm font-semibold tracking-[0.16em] uppercase mb-4"
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              The neighborhood
            </motion.p>
            <motion.h2
              className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.12] mb-6"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
            >
              Places people are proud to call home
            </motion.h2>
            <p className="text-[var(--gj-ink)]/65 text-lg leading-relaxed max-w-xl mb-8">
              We manage residential buildings with an eye for calm living — clean common spaces, fair leasing, and a team that knows your address.
            </p>
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 font-semibold text-[var(--gj-ink)] border-b-2 border-[var(--gj-glow)] pb-0.5 hover:text-[var(--gj-brass)] transition-colors"
            >
              Ask about availability
            </Link>
          </div>
          <motion.div
            className="relative aspect-[4/5] sm:aspect-[5/6] rounded-[2rem] overflow-hidden shadow-[0_24px_60px_-28px_rgba(21,37,31,0.45)]"
            initial={{ opacity: 0, x: 24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <div
              className="absolute inset-0 bg-cover bg-center"
              style={{ backgroundImage: `url("${HOME_IMAGES.neighborhood}")` }}
            />
          </motion.div>
        </div>
      </section>

      <section id="portal" className="relative min-h-[70vh] flex items-center overflow-hidden">
        <motion.div
          className="absolute inset-0 bg-cover bg-center"
          initial={{ scale: 1.06 }}
          whileInView={{ scale: 1 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
          style={{ backgroundImage: `url("${HOME_IMAGES.portal}")` }}
        />
        <div className="absolute inset-0 bg-[var(--gj-ink)]/78" />
        <div className="relative z-10 w-full max-w-2xl mx-auto px-5 sm:px-8 py-24 text-center text-white">
          <motion.h2
            className="font-display text-4xl sm:text-5xl font-bold tracking-tight mb-5 drop-shadow-sm"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            {sandboxDemo ? 'Your home, one click away' : 'Your home portal'}
          </motion.h2>
          <p className="text-white/90 text-lg leading-relaxed mb-8 max-w-md mx-auto">
            {sandboxDemo
              ? 'Private demo — tap a button to open tenant or landlord.'
              : 'Sign in with email and password to open a portal.'}
          </p>
          {sandboxDemo ? (
            <SandboxDemoEntry
              tone="dark"
              roles={['tenant', 'property_manager', 'tech']}
              heading=""
              className="max-w-sm mx-auto"
            />
          ) : (
            <div className="flex flex-col gap-2.5 max-w-sm mx-auto">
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
              <Link
                to="/login"
                className="inline-flex items-center justify-center font-semibold px-6 py-3.5 rounded-full border-2 border-white/40 hover:border-white hover:bg-white/10 text-white/90 transition-colors text-sm"
              >
                Maintenance tech (sign in)
              </Link>
            </div>
          )}
        </div>
      </section>

      <section className="py-20 sm:py-24 px-4 sm:px-6 lg:px-8 bg-[var(--gj-paper)]">
        <div className="max-w-xl mx-auto text-center">
          <motion.h2
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight mb-4"
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            Meet the company behind the keys
          </motion.h2>
          <p className="text-[var(--gj-ink)]/65 text-lg leading-relaxed mb-8">
            GJ Rentals is a residential property company — homes, residents, and the people who care for them.
          </p>
          <Link
            to="/about"
            className="inline-flex font-semibold text-[var(--gj-brass)] hover:text-[var(--gj-ink)] transition-colors"
          >
            Read our story →
          </Link>
        </div>
      </section>

      <FooterSection />
    </div>
  );
}
