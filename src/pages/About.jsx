import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, HeartHandshake, Wrench } from 'lucide-react';
import NavBar from '@/components/home/NavBar';
import FooterSection from '@/components/home/FooterSection';
import PageMeta from '@/components/home/PageMeta';
import { HOME_IMAGES } from '@/lib/homeImages';

const PILLARS = [
  {
    icon: Home,
    title: 'Homes first',
    desc: 'Every decision starts with how it feels to live in the building — quiet, safe, and well kept.',
  },
  {
    icon: Wrench,
    title: 'Responsive care',
    desc: 'Maintenance is tracked end to end so residents aren’t left wondering when help will arrive.',
  },
  {
    icon: HeartHandshake,
    title: 'Clear communication',
    desc: 'One portal for messages, documents, and updates between residents and the property team.',
  },
];

export default function About() {
  return (
    <div className="min-h-screen bg-[var(--gj-mist)] font-body text-[var(--gj-ink)]">
      <PageMeta
        title="About"
        description="GJ Rentals is a residential property management company focused on homes, residents, and attentive care."
        path="/about"
      />
      <NavBar />

      <section className="relative pt-28 pb-16 overflow-hidden">
        <div
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage: `linear-gradient(120deg, var(--gj-mist) 35%, transparent 70%), url("${HOME_IMAGES.about}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
        <div className="relative max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
          <motion.p
            className="font-display text-sm font-semibold tracking-[0.18em] uppercase text-[var(--gj-sage)] mb-4"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            About
          </motion.p>
          <motion.h1
            className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight mb-5"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
          >
            A property company for people who live here
          </motion.h1>
          <p className="text-lg text-[var(--gj-ink)]/70 leading-relaxed max-w-2xl">
            GJ Rentals manages residential homes and small multifamily buildings so residents and owners can find leasing help,
            request care, and reach the team that looks after their property.
          </p>
        </div>
      </section>

      <section className="py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto grid md:grid-cols-3 gap-10">
          {PILLARS.map(({ icon: Icon, title, desc }, i) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08, duration: 0.45 }}
            >
              <Icon className="w-7 h-7 text-[var(--gj-brass-deep)] mb-4" strokeWidth={1.6} />
              <h2 className="font-display text-xl font-bold mb-2">{title}</h2>
              <p className="text-[var(--gj-ink)]/65 leading-relaxed text-[15px]">{desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="pb-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto text-center border-t border-[var(--gj-ink)]/10 pt-14">
          <h2 className="font-display text-2xl sm:text-3xl font-bold mb-4">Looking for a home — or managing one?</h2>
          <p className="text-[var(--gj-ink)]/65 mb-8">
            Reach out about leasing, ownership partnerships, or portal access for your building.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/contact"
              className="inline-flex justify-center bg-[var(--gj-ink)] hover:bg-[var(--gj-forest)] text-[#f7f8fa] font-display font-semibold px-6 py-3 rounded-sm transition-colors"
            >
              Contact us
            </Link>
            <Link
              to="/driver/login"
              className="inline-flex justify-center border border-[var(--gj-ink)]/25 hover:border-[var(--gj-ink)] text-[var(--gj-ink)] font-display font-semibold px-6 py-3 rounded-sm transition-colors"
            >
              Resident portal
            </Link>
          </div>
        </div>
      </section>

      <FooterSection />
    </div>
  );
}
