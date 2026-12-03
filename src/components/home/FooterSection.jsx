import React from 'react';
import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import FleetcoLogo from '@/components/home/FleetcoLogo';
import { BRAND } from '@/lib/brand';

export default function FooterSection() {
  return (
    <footer className="bg-[var(--gj-ink)] text-white/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-10 mb-12">
          <div>
            <Link to="/" className="inline-block mb-4">
              <FleetcoLogo size={40} tone="onDark" />
            </Link>
            <p className="text-sm leading-relaxed text-white/55 max-w-xs">
              Neighborhood homes across Dallas–Fort Worth — leasing, care, and a portal for everyday living.
            </p>
          </div>

          <div>
            <h4 className="font-display text-white font-semibold mb-4">Explore</h4>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/#neighborhood" className="hover:text-[var(--gj-glow)] transition-colors">Neighborhood</Link></li>
              <li><Link to="/#portal" className="hover:text-[var(--gj-glow)] transition-colors">Portal</Link></li>
              <li><Link to="/about" className="hover:text-[var(--gj-glow)] transition-colors">About</Link></li>
              <li><Link to="/contact" className="hover:text-[var(--gj-glow)] transition-colors">Contact</Link></li>
              <li><Link to="/driver/login" className="hover:text-[var(--gj-glow)] transition-colors">Residents</Link></li>
              <li><Link to="/login" className="hover:text-[var(--gj-glow)] transition-colors">Staff</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-white font-semibold mb-4">Contact</h4>
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-3">
                <MapPin className="w-4 h-4 text-[var(--gj-glow)] flex-shrink-0" />
                <span>{BRAND.location}</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-[var(--gj-glow)] flex-shrink-0" />
                <a href={`tel:${BRAND.phoneTel}`} className="hover:text-[var(--gj-glow)] transition-colors">{BRAND.phone}</a>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-[var(--gj-glow)] flex-shrink-0" />
                <a href={`mailto:${BRAND.email}`} className="hover:text-[var(--gj-glow)] transition-colors">{BRAND.email}</a>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/40">
          <p>© {new Date().getFullYear()} {BRAND.company}</p>
          <div className="flex gap-4">
            <Link to="/privacy" className="hover:text-[var(--gj-glow)] transition-colors">Privacy</Link>
            <Link to="/terms" className="hover:text-[var(--gj-glow)] transition-colors">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
