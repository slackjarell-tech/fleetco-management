import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HOME_IMAGES } from '@/lib/homeImages';

export default function HeroSection() {
  return (
    <section id="home" className="relative min-h-[100svh] flex items-end overflow-hidden">
      <motion.div
        className="absolute inset-0"
        initial={{ scale: 1.08 }}
        animate={{ scale: 1 }}
        transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
        style={{
          backgroundImage: `url("${HOME_IMAGES.hero}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center 35%',
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[var(--gj-ink)] via-[var(--gj-ink)]/55 to-[var(--gj-ink)]/20" />

      <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 pt-32 sm:pb-20">
        <motion.p
          className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold text-[#f4f7f4] tracking-tight mb-5"
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
        >
          GJ Rentals
        </motion.p>
        <motion.h1
          className="font-display text-2xl sm:text-3xl md:text-4xl font-semibold text-[#f4f7f4]/90 max-w-xl leading-snug mb-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          A calmer way to live — and manage — your home.
        </motion.h1>
        <motion.p
          className="font-body text-base sm:text-lg text-[#f4f7f4]/75 max-w-md mb-8 leading-relaxed"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.4 }}
        >
          Residents request help. Managers stay ahead. One portal for rent, maintenance, and messages.
        </motion.p>
        <motion.div
          className="flex flex-col sm:flex-row gap-3"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.52 }}
        >
          <Link
            to="/driver/login"
            className="inline-flex justify-center items-center bg-[var(--gj-brass)] hover:bg-[var(--gj-brass-deep)] text-[var(--gj-ink)] font-bold text-base px-7 py-3.5 rounded-md transition-colors"
          >
            Resident login
          </Link>
          <Link
            to="/login"
            className="inline-flex justify-center items-center border border-[#f4f7f4]/45 hover:border-[#f4f7f4] text-[#f4f7f4] font-semibold text-base px-7 py-3.5 rounded-md transition-colors"
          >
            Staff login
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
