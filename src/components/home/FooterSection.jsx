import React from 'react';
import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import FleetcoLogo from '@/components/home/FleetcoLogo';
import { BRAND } from '@/lib/brand';

export default function FooterSection() {
  return (
    <footer className="bg-[var(--gj-ink)] text-[#f7f8fa]/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-10 mb-12">
          <div>
            <Link to="/" className="inline-block mb-4">
              <FleetcoLogo size={42} tone="dark" />
            </Link>
            <p className="text-sm leading-relaxed text-[#f7f8fa]/55 max-w-xs font-body">
              Residential property management for the Dallas–Fort Worth area — homes, residents, and responsive care.
            </p>
          </div>

          <div>
            <h4 className="font-display text-[#f7f8fa] font-semibold mb-4 tracking-wide text-sm uppercase">Explore</h4>
            <ul className="space-y-2.5 text-sm font-body">
              <li><Link to="/#living" className="hover:text-[var(--gj-brass)] transition-colors">Living here</Link></li>
              <li><Link to="/#care" className="hover:text-[var(--gj-brass)] transition-colors">Care &amp; maintenance</Link></li>
              <li><Link to="/about" className="hover:text-[var(--gj-brass)] transition-colors">About</Link></li>
              <li><Link to="/contact" className="hover:text-[var(--gj-brass)] transition-colors">Contact</Link></li>
              <li><Link to="/driver/login" className="hover:text-[var(--gj-brass)] transition-colors">Resident portal</Link></li>
              <li><Link to="/login" className="hover:text-[var(--gj-brass)] transition-colors">Staff portal</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-[#f7f8fa] font-semibold mb-4 tracking-wide text-sm uppercase">Contact</h4>
            <div className="space-y-3 text-sm font-body">
              <div className="flex items-center gap-3">
                <MapPin className="w-4 h-4 text-[var(--gj-brass)] flex-shrink-0" />
                <span>{BRAND.location}</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-[var(--gj-brass)] flex-shrink-0" />
                <a href={`tel:${BRAND.phoneTel}`} className="hover:text-[var(--gj-brass)] transition-colors">{BRAND.phone}</a>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-[var(--gj-brass)] flex-shrink-0" />
                <a href={`mailto:${BRAND.email}`} className="hover:text-[var(--gj-brass)] transition-colors">{BRAND.email}</a>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#f7f8fa]/40 font-display">
          <p>© {new Date().getFullYear()} {BRAND.company}</p>
          <div className="flex gap-4">
            <Link to="/privacy" className="hover:text-[var(--gj-brass)] transition-colors">Privacy</Link>
            <Link to="/terms" className="hover:text-[var(--gj-brass)] transition-colors">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
