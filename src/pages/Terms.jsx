import React from 'react';
import { Link } from 'react-router-dom';
import NavBar from '@/components/home/NavBar';
import FooterSection from '@/components/home/FooterSection';
import { BRAND, LEGAL } from '@/lib/brand';

export default function Terms() {
  const updated = 'December 3, 2026';

  return (
    <div className="min-h-screen bg-[var(--gj-mist)] font-body text-[var(--gj-ink)]">
      <NavBar />

      <section className="pt-28 pb-10 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight mb-3">Terms of Use</h1>
          <p className="text-[var(--gj-ink)]/55 text-sm">Last updated: {updated}</p>
        </div>
      </section>

      <article className="max-w-3xl mx-auto px-4 sm:px-6 pb-16 space-y-6 text-[var(--gj-ink)]/80 leading-relaxed">
        <p>
          These terms cover the public GJ Rentals website and demo portals operated by {LEGAL.company}. By using the site
          you agree to these terms.
        </p>

        <h2 className="font-display text-xl font-bold text-[var(--gj-ink)] pt-2">The site</h2>
        <p>
          Content describes residential property management services. Portal access is limited to authorized residents,
          staff, and demo accounts. Lease agreements and property rules control your tenancy — not this website alone.
        </p>

        <h2 className="font-display text-xl font-bold text-[var(--gj-ink)] pt-2">Accounts</h2>
        <p>
          Keep your login credentials confidential. Notify us if you suspect unauthorized access. Demo environments may
          reset data and are not a production system of record.
        </p>

        <h2 className="font-display text-xl font-bold text-[var(--gj-ink)] pt-2">Contact</h2>
        <p>
          <a className="text-[var(--gj-sage)] underline" href={`mailto:${BRAND.email}`}>{BRAND.email}</a>
          {' · '}
          <Link to="/contact" className="text-[var(--gj-sage)] underline">Contact page</Link>
        </p>
      </article>

      <FooterSection />
    </div>
  );
}
