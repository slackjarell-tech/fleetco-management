import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import HeroSection from '@/components/home/HeroSection';
import FooterSection from '@/components/home/FooterSection';
import NavBar from '@/components/home/NavBar';
import PageMeta from '@/components/home/PageMeta';
import { HOME_IMAGES } from '@/lib/homeImages';

export default function Home() {
  return (
    <div className="min-h-screen bg-[var(--gj-mist)] font-body text-[var(--gj-ink)] overflow-x-hidden">
      <PageMeta
        title="Homes & property care"
        description="GJ Rentals — residential property management with a calm resident portal for maintenance and messages."
      />
      <NavBar />
      <HeroSection />

      <section id="living" className="relative">
        <div className="grid lg:grid-cols-2 min-h-[32rem]">
          <motion.div
            className="min-h-[18rem] lg:min-h-full bg-cover bg-center"
            initial={{ opacity: 0.6, scale: 1.04 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            style={{ backgroundImage: `url("${HOME_IMAGES.living}")` }}
          />
          <div className="flex flex-col justify-center px-6 sm:px-10 lg:px-16 py-16 bg-[var(--gj-paper,#f7f8fa)]">
            <motion.h2
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight mb-4"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
            >
              Living here
            </motion.h2>
            <p className="text-[var(--gj-ink)]/65 text-lg leading-relaxed max-w-md mb-8">
              Thoughtful units, responsive service, and a portal that makes day-to-day living simpler — rent questions, documents, and updates in one place.
            </p>
            <Link
              to="/contact"
              className="inline-flex w-fit font-display font-semibold text-[var(--gj-sage)] hover:text-[var(--gj-ink)] underline-offset-4 hover:underline transition-colors"
            >
              Ask about availability
            </Link>
          </div>
        </div>
      </section>

      <section id="care" className="relative">
        <div className="grid lg:grid-cols-2 min-h-[32rem]">
          <div className="order-2 lg:order-1 flex flex-col justify-center px-6 sm:px-10 lg:px-16 py-16 bg-[var(--gj-ink)] text-[#f7f8fa]">
            <motion.h2
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight mb-4"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
            >
              Care &amp; maintenance
            </motion.h2>
            <p className="text-[#f7f8fa]/72 text-lg leading-relaxed max-w-md mb-8">
              Report an issue, follow the ticket, and hear back from the team that looks after your building — without phone-tag loops.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                to="/driver/login"
                className="inline-flex justify-center bg-[var(--gj-brass)] hover:bg-[var(--gj-brass-deep)] text-[var(--gj-ink)] font-display font-semibold px-6 py-3 rounded-sm transition-colors"
              >
                Open resident portal
              </Link>
              <Link
                to="/login"
                className="inline-flex justify-center border border-[#f7f8fa]/35 hover:border-[#f7f8fa] text-[#f7f8fa] font-display font-semibold px-6 py-3 rounded-sm transition-colors"
              >
                Staff sign in
              </Link>
            </div>
          </div>
          <motion.div
            className="order-1 lg:order-2 min-h-[18rem] lg:min-h-full bg-cover bg-center"
            initial={{ opacity: 0.6, scale: 1.04 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            style={{ backgroundImage: `url("${HOME_IMAGES.care}")` }}
          />
        </div>
      </section>

      <section className="py-20 sm:py-24 px-4 sm:px-6 lg:px-8 border-t border-[var(--gj-ink)]/8 overflow-hidden">
        <div className="max-w-3xl mx-auto text-center">
          <motion.h2
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight mb-4"
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            Built around the people who live here
          </motion.h2>
          <p className="text-[var(--gj-ink)]/65 text-lg leading-relaxed mb-8">
            GJ Rentals is a residential property company for residents, owners, and the on-site team — leasing, work orders, and everyday care.
          </p>
          <Link
            to="/about"
            className="inline-flex font-display font-semibold text-[var(--gj-ink)] border-b border-[var(--gj-brass)] pb-0.5 hover:text-[var(--gj-sage)] transition-colors"
          >
            Our story
          </Link>
        </div>
      </section>

      <FooterSection />
    </div>
  );
}
