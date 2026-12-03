import React from 'react';
import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import FleetcoLogo from '@/components/home/FleetcoLogo';
import { BRAND } from '@/lib/brand';

export default function FooterSection() {
  return (
    <footer className="bg-[var(--gj-ink)] text-[#f4f7f4]/80 border-t border-white/5">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-10 mb-12">
          <div>
            <Link to="/" className="inline-block mb-4">
              <FleetcoLogo size={44} tone="dark" />
            </Link>
            <p className="text-sm leading-relaxed text-[#f4f7f4]/55 max-w-xs">
              Property portal for residents, techs, and managers — a temporary GJ Rentals demo until your custom domain is live.
            </p>
          </div>

          <div>
            <h4 className="font-display text-[#f4f7f4] font-bold mb-4">Explore</h4>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/#how-it-works" className="hover:text-[var(--gj-brass)] transition-colors">How it works</Link></li>
              <li><Link to="/#residents" className="hover:text-[var(--gj-brass)] transition-colors">For residents</Link></li>
              <li><Link to="/driver/login" className="hover:text-[var(--gj-brass)] transition-colors">Resident login</Link></li>
              <li><Link to="/login" className="hover:text-[var(--gj-brass)] transition-colors">Staff login</Link></li>
              <li><Link to="/contact" className="hover:text-[var(--gj-brass)] transition-colors">Contact</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-[#f4f7f4] font-bold mb-4">Contact</h4>
            <div className="space-y-3 text-sm">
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

        <div className="border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#f4f7f4]/40">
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
