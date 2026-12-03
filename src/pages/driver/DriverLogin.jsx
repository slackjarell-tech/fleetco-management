import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import FleetcoLogo from '@/components/home/FleetcoLogo';
import PageMeta from '@/components/home/PageMeta';
import { completeSandboxEnter } from '@/components/auth/PortalLoginForm';
import { initDriverBackgroundSupport } from '@/lib/driverBackground';

/** Tenant entry — auto sandbox-enter. No email/password UI. */
export default function DriverLogin() {
  const [error, setError] = useState('');

  useEffect(() => {
    initDriverBackgroundSupport();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await completeSandboxEnter('tenant', { driverMode: true });
      } catch (err) {
        if (!cancelled) {
          setError(err?.data?.error || err?.message || 'Could not open the tenant portal.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--gj-mist)] px-6 font-body">
      <PageMeta title="Opening tenant portal" description="Entering the GJ Rentals tenant demo." path="/driver/login" />
      <Link to="/" className="mb-8">
        <FleetcoLogo size={40} tone="light" />
      </Link>
      {error ? (
        <div className="max-w-sm text-center space-y-4">
          <p className="text-red-700 text-sm">{error}</p>
          <Link to="/" className="inline-flex font-semibold text-[var(--gj-forest)] hover:underline">
            Back to home — use one-click buttons
          </Link>
        </div>
      ) : (
        <div className="flex items-center gap-3 text-[var(--gj-ink)]/70">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span className="font-semibold">Opening tenant portal…</span>
        </div>
      )}
    </div>
  );
}

export function DriverLoginRedirect() {
  return <Navigate to="/driver/login" replace />;
}
