import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import FleetcoLogo from '@/components/home/FleetcoLogo';

const NAV_LINKS = [
  { label: 'Neighborhood', hash: 'neighborhood', onHome: true },
  { label: 'Portal', hash: 'portal', onHome: true },
  { label: 'About', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

export default function NavBar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const onHome = location.pathname === '/';
  const overlay = onHome && !scrolled && !open;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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

  const linkClass = overlay
    ? 'text-white drop-shadow-sm hover:text-[var(--gj-glow)] text-sm font-medium transition-colors font-body'
    : 'text-[var(--gj-ink)]/75 hover:text-[var(--gj-ink)] text-sm font-medium transition-colors font-body';

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-300 ${
        overlay ? 'bg-transparent' : 'bg-[var(--gj-mist)] border-b border-[var(--gj-ink)]/10 shadow-sm'
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-[4.25rem]">
          <Link to="/" className="flex-shrink-0" onClick={() => setOpen(false)}>
            <FleetcoLogo size={38} tone={overlay ? 'onDark' : 'light'} />
          </Link>

          <div className="hidden md:flex items-center gap-8">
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
              className={
                overlay
                  ? 'text-sm font-semibold text-white hover:text-[var(--gj-glow)] transition-colors'
                  : 'text-sm font-semibold text-[var(--gj-sage)] hover:text-[var(--gj-ink)] transition-colors'
              }
            >
              Tenant
            </Link>
            <Link
              to="/login"
              className={`font-semibold text-sm px-5 py-2.5 rounded-full transition-colors ${
                overlay
                  ? 'bg-white text-[var(--gj-ink)] hover:bg-[var(--gj-glow)]'
                  : 'bg-[var(--gj-ink)] text-[var(--gj-mist)] hover:bg-[var(--gj-forest)]'
              }`}
            >
              Landlord
            </Link>
          </div>

          <button
            type="button"
            className={overlay ? 'md:hidden text-white' : 'md:hidden text-[var(--gj-ink)]'}
            onClick={() => setOpen(!open)}
            aria-label="Menu"
          >
            {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="md:hidden bg-[var(--gj-mist)] border-t border-[var(--gj-ink)]/10 px-4 py-4 space-y-1">
          {NAV_LINKS.map((item) =>
            item.hash && onHome ? (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className="block w-full text-left text-[var(--gj-ink)] text-sm font-semibold py-2.5"
              >
                {item.label}
              </button>
            ) : (
              <Link
                key={item.label}
                to={navHref(item)}
                className="block text-[var(--gj-ink)] text-sm font-semibold py-2.5"
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ),
          )}
          <Link to="/driver/login" className="block text-[var(--gj-sage)] text-sm font-semibold py-2.5" onClick={() => setOpen(false)}>
            Tenant portal
          </Link>
          <Link
            to="/login"
            className="block w-full text-center bg-[var(--gj-ink)] text-[var(--gj-mist)] font-semibold text-sm px-4 py-3 rounded-full mt-2"
            onClick={() => setOpen(false)}
          >
            Landlord portal
          </Link>
        </div>
      )}
    </nav>
  );
}
