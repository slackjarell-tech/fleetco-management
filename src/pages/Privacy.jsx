import React from 'react';
import { Link } from 'react-router-dom';
import NavBar from '@/components/home/NavBar';
import FooterSection from '@/components/home/FooterSection';
import { BRAND, LEGAL } from '@/lib/brand';

export default function Privacy() {
  const updated = 'December 3, 2026';

  return (
    <div className="min-h-screen bg-[var(--gj-mist)] font-body text-[var(--gj-ink)]">
      <NavBar />

      <section className="pt-28 pb-10 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight mb-3">Privacy Policy</h1>
          <p className="text-[var(--gj-ink)]/55 text-sm">Last updated: {updated}</p>
        </div>
      </section>

      <article className="max-w-3xl mx-auto px-4 sm:px-6 pb-16 space-y-6 text-[var(--gj-ink)]/80 leading-relaxed">
        <p>
          {LEGAL.company} (&quot;we,&quot; &quot;us&quot;) operates the GJ Rentals website and resident/staff portals. This policy explains how we
          collect and use information when you browse our site, submit a contact form, or sign in to a portal account.
        </p>

        <h2 className="font-display text-xl font-bold text-[var(--gj-ink)] pt-2">What we collect</h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>Contact details you provide (name, email, phone, property address, message).</li>
          <li>Account credentials and activity when you use the resident or staff portal.</li>
          <li>Basic technical logs needed to keep the site secure and reliable.</li>
        </ul>

        <h2 className="font-display text-xl font-bold text-[var(--gj-ink)] pt-2">How we use it</h2>
        <p>
          We use information to respond to leasing and care inquiries, operate the property portals, improve service, and
          meet legal obligations. We do not sell personal information.
        </p>

        <h2 className="font-display text-xl font-bold text-[var(--gj-ink)] pt-2">Contact</h2>
        <p>
          Questions about privacy: <a className="text-[var(--gj-sage)] underline" href={`mailto:${BRAND.email}`}>{BRAND.email}</a>
          {' · '}
          <Link to="/contact" className="text-[var(--gj-sage)] underline">Contact page</Link>
        </p>
      </article>

      <FooterSection />
    </div>
  );
}
