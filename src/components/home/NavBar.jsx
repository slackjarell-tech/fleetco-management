import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import FleetcoLogo from '@/components/home/FleetcoLogo';

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Living here', hash: 'living', onHome: true },
  { label: 'Care', hash: 'care', onHome: true },
  { label: 'About', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

export default function NavBar() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const onHome = location.pathname === '/';

  const navHref = (item) => {
    if (item.to) return item.to;
    if (item.hash) return onHome ? `#${item.hash}` : `/#${item.hash}`;
    return '/';
  };

  const handleNavClick = (item) => {
    if (item.hash && onHome) {
      document.getElementById(item.hash)?.scrollIntoView({ behavior: 'smooth' });
      setOpen(false);
      return;
    }
    setOpen(false);
  };

  const linkClass =
    'text-[var(--gj-ink)]/80 hover:text-[var(--gj-ink)] text-[13px] font-semibold tracking-wide uppercase transition-colors font-display';

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-[var(--gj-mist)] border-b border-[var(--gj-ink)]/10 shadow-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-[4.5rem]">
          <Link to="/" className="flex-shrink-0" onClick={() => setOpen(false)}>
            <FleetcoLogo size={40} tone="light" />
          </Link>

          <div className="hidden lg:flex items-center gap-7">
            {NAV_LINKS.map((item) =>
              item.hash && onHome ? (
                <button key={item.label} type="button" onClick={() => handleNavClick(item)} className={linkClass}>
                  {item.label}
                </button>
              ) : (
                <Link key={item.label} to={navHref(item)} className={linkClass}>
                  {item.label}
                </Link>
              ),
            )}
            <Link
              to="/driver/login"
              className="text-[13px] font-semibold font-display tracking-wide text-[var(--gj-ink)] hover:text-[var(--gj-brass-deep)] transition-colors"
            >
              Residents
            </Link>
            <Link
              to="/login"
              className="bg-[var(--gj-ink)] hover:bg-[var(--gj-forest)] text-[#f7f8fa] font-display font-semibold text-[13px] tracking-wide px-5 py-2.5 rounded-sm transition-colors"
            >
              Staff
            </Link>
          </div>

          <button type="button" className="lg:hidden text-[var(--gj-ink)]" onClick={() => setOpen(!open)} aria-label="Menu">
            {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden bg-[var(--gj-mist)] border-t border-[var(--gj-ink)]/8 px-4 py-4 space-y-1">
          {NAV_LINKS.map((item) =>
            item.hash && onHome ? (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className="block w-full text-left text-[var(--gj-ink)] text-sm font-display font-semibold py-2.5"
              >
                {item.label}
              </button>
            ) : (
              <Link
                key={item.label}
                to={navHref(item)}
                className="block text-[var(--gj-ink)] text-sm font-display font-semibold py-2.5"
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ),
          )}
          <Link to="/driver/login" className="block text-[var(--gj-sage)] text-sm font-display font-semibold py-2.5" onClick={() => setOpen(false)}>
            Resident portal
          </Link>
          <Link
            to="/login"
            className="block w-full text-center bg-[var(--gj-ink)] text-[#f7f8fa] font-display font-semibold text-sm px-4 py-3 rounded-sm mt-2"
            onClick={() => setOpen(false)}
          >
            Staff portal
          </Link>
        </div>
      )}
    </nav>
  );
}
