import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Wrench, MessageSquare, KeyRound } from 'lucide-react';
import HeroSection from '@/components/home/HeroSection';
import FooterSection from '@/components/home/FooterSection';
import NavBar from '@/components/home/NavBar';
import PageMeta from '@/components/home/PageMeta';
import { HOME_IMAGES } from '@/lib/homeImages';

const STEPS = [
  {
    icon: KeyRound,
    title: 'Sign in to your home',
    copy: 'Residents and staff each get a clear door into the portal — no fleet clutter, no investor decks.',
  },
  {
    icon: Wrench,
    title: 'Request & track maintenance',
    copy: 'Open a work order, add notes, and follow status from intake to done.',
  },
  {
    icon: MessageSquare,
    title: 'Stay in the loop',
    copy: 'Message your property team about rent, turnovers, or unit questions in one thread.',
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-[var(--gj-mist)] font-body text-[var(--gj-ink)]">
      <PageMeta
        title="Property portal"
        description="GJ Rentals — residents and property teams share one calm portal for maintenance, messages, and home updates."
      />
      <NavBar />
      <HeroSection />

      <section id="how-it-works" className="py-20 sm:py-24 px-4 sm:px-6 lg:px-8 border-t border-[var(--gj-forest)]/10">
        <div className="max-w-6xl mx-auto">
          <motion.h2
            className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight mb-3"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.5 }}
          >
            How it works
          </motion.h2>
          <p className="text-[var(--gj-ink)]/65 text-lg max-w-xl mb-12">
            Three simple moves. Everything else stays out of the way.
          </p>
          <div className="grid md:grid-cols-3 gap-10 md:gap-8">
            {STEPS.map(({ icon: Icon, title, copy }, i) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.45, delay: i * 0.08 }}
              >
                <Icon className="w-7 h-7 text-[var(--gj-brass-deep)] mb-4" strokeWidth={1.75} />
                <h3 className="font-display text-xl font-bold mb-2">{title}</h3>
                <p className="text-[var(--gj-ink)]/65 leading-relaxed text-[15px]">{copy}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section id="residents" className="relative overflow-hidden">
        <div className="grid lg:grid-cols-2 min-h-[28rem]">
          <div
            className="min-h-[16rem] lg:min-h-full bg-cover bg-center"
            style={{ backgroundImage: `url("${HOME_IMAGES.about}")` }}
          />
          <div className="bg-[var(--gj-forest)] text-[#f4f7f4] px-6 sm:px-10 lg:px-14 py-16 flex flex-col justify-center">
            <motion.h2
              className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight mb-4"
              initial={{ opacity: 0, x: 12 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
            >
              Built for everyday living
            </motion.h2>
            <p className="text-[#f4f7f4]/75 text-lg leading-relaxed mb-8 max-w-md">
              Whether you&apos;re settling into a unit or running the portfolio, GJ Rentals keeps the essentials close — maintenance, messages, and access — without the trucking software noise.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                to="/driver/login"
                className="inline-flex justify-center bg-[var(--gj-brass)] hover:bg-[var(--gj-brass-deep)] text-[var(--gj-ink)] font-bold px-6 py-3 rounded-md transition-colors"
              >
                Enter as resident
              </Link>
              <Link
                to="/login"
                className="inline-flex justify-center border border-[#f4f7f4]/35 hover:border-[#f4f7f4] text-[#f4f7f4] font-semibold px-6 py-3 rounded-md transition-colors"
              >
                Enter as staff
              </Link>
            </div>
          </div>
        </div>
      </section>
      <FooterSection />
    </div>
  );
}
