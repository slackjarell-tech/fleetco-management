import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HOME_IMAGES } from '@/lib/homeImages';

export default function HeroSection() {
  return (
    <section id="home" className="relative min-h-[100svh] flex items-end overflow-hidden">
      <motion.div
        className="absolute inset-0"
        initial={{ scale: 1.06 }}
        animate={{ scale: 1 }}
        transition={{ duration: 1.5, ease: [0.22, 1, 0.36, 1] }}
        style={{
          backgroundImage: `url("${HOME_IMAGES.hero}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[var(--gj-ink)] via-[var(--gj-ink)]/70 to-[var(--gj-ink)]/45" />

      <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 pt-36 sm:pb-28">
        <motion.p
          className="font-display text-5xl sm:text-6xl md:text-7xl lg:text-[5.25rem] font-extrabold text-[#f7f8fa] tracking-tight mb-6"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        >
          GJ Rentals
        </motion.p>
        <motion.h1
          className="font-body text-2xl sm:text-3xl md:text-[2.15rem] font-medium text-white max-w-xl leading-snug mb-4 drop-shadow-sm"
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.26, ease: [0.22, 1, 0.36, 1] }}
        >
          Homes cared for. Lives uninterrupted.
        </motion.h1>
        <motion.p
          className="font-body text-base sm:text-lg text-white/85 max-w-md mb-9 leading-relaxed"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.4 }}
        >
          We manage residential properties with quiet attention — leasing, upkeep, and a resident portal that stays out of your way.
        </motion.p>
        <motion.div
          className="flex flex-col sm:flex-row gap-3"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.52 }}
        >
          <Link
            to="/contact"
            className="inline-flex justify-center items-center bg-[var(--gj-brass)] hover:bg-[var(--gj-brass-deep)] text-[var(--gj-ink)] font-display font-semibold text-base px-7 py-3.5 rounded-sm transition-colors"
          >
            Inquire about a home
          </Link>
          <Link
            to="/driver/login"
            className="inline-flex justify-center items-center border border-[#f7f8fa]/45 hover:border-[#f7f8fa] text-[#f7f8fa] font-display font-semibold text-base px-7 py-3.5 rounded-sm transition-colors"
          >
            Resident portal
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
