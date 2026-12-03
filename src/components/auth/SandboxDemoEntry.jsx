import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { completePortalLogin } from '@/components/auth/PortalLoginForm';
import { SANDBOX_DEMO_ACCOUNTS, SANDBOX_DEMO_PASSWORD } from '@/lib/sandboxDemoAccounts';

/**
 * One-click sandbox entry — fills demo email + password and posts to /api/auth/login.
 * Shown only when the API reports sandbox_demo (GJ Rentals sandbox start).
 */
export default function SandboxDemoEntry({
  tone = 'light',
  roles = ['property_manager', 'tenant', 'tech'],
  heading = 'Open a demo portal',
  className = '',
}) {
  const [enabled, setEnabled] = useState(false);
  const [loadingRole, setLoadingRole] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/public-settings')
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setEnabled(Boolean(data?.public_settings?.sandbox_demo));
      })
      .catch(() => {
        if (!cancelled) setEnabled(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!enabled) return null;

  const isDark = tone === 'dark';

  const enter = async (key) => {
    const account = SANDBOX_DEMO_ACCOUNTS[key];
    if (!account) return;
    setError('');
    setLoadingRole(key);
    try {
      await completePortalLogin(account.email, SANDBOX_DEMO_PASSWORD, {
        driverMode: account.driverMode,
      });
    } catch (err) {
      setError(err?.data?.error || err?.message || 'Could not start the demo session.');
      setLoadingRole(null);
    }
  };

  return (
    <div className={className}>
      {heading ? (
        <p className={`text-sm mb-3 ${isDark ? 'text-white/75' : 'text-[var(--gj-ink)]/60'}`}>
          {heading}
        </p>
      ) : null}
      {error ? (
        <div
          className={`mb-3 rounded-sm px-3 py-2 text-sm ${
            isDark ? 'bg-red-900/40 text-red-200 border border-red-700/40' : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          {error}
        </div>
      ) : null}
      <div className="flex flex-col gap-2.5">
        {roles.map((key) => {
          const account = SANDBOX_DEMO_ACCOUNTS[key];
          if (!account) return null;
          const busy = loadingRole === key;
          return (
            <button
              key={key}
              type="button"
              disabled={Boolean(loadingRole)}
              onClick={() => enter(key)}
              className={`inline-flex items-center justify-center gap-2 font-semibold px-6 py-3.5 rounded-full transition-colors disabled:opacity-60 ${
                isDark
                  ? key === 'property_manager'
                    ? 'bg-[var(--gj-glow)] hover:bg-white text-[var(--gj-ink)]'
                    : 'border-2 border-white/70 hover:border-white hover:bg-white/10 text-white'
                  : key === 'property_manager'
                    ? 'bg-[var(--gj-forest)] hover:bg-[var(--gj-ink)] text-[#f4f7f4]'
                    : 'border border-[var(--gj-ink)]/20 hover:border-[var(--gj-brass)] text-[var(--gj-ink)] bg-white'
              }`}
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {busy ? 'Signing in…' : `Enter as ${account.label}`}
            </button>
          );
        })}
      </div>
    </div>
  );
}
