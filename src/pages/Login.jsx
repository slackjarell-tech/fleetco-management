import React, { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import FleetcoLogo from '@/components/home/FleetcoLogo';
import PageMeta from '@/components/home/PageMeta';
import { completeSandboxEnter } from '@/components/auth/PortalLoginForm';

/** Staff entry — auto sandbox-enter as landlord. No email/password UI. */
export default function Login() {
  const [searchParams] = useSearchParams();
  const [error, setError] = useState('');

  if (searchParams.get('app') === 'driver') {
    return <Navigate to="/driver/login" replace />;
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await completeSandboxEnter('property_manager', { driverMode: false });
      } catch (err) {
        if (!cancelled) {
          setError(err?.data?.error || err?.message || 'Could not open the landlord portal.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--gj-mist)] px-6 font-body">
      <PageMeta title="Opening landlord portal" description="Entering the GJ Rentals landlord demo." path="/login" />
      <Link to="/" className="mb-8">
        <FleetcoLogo size={42} tone="light" />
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
          <span className="font-semibold">Opening landlord portal…</span>
        </div>
      )}
    </div>
  );
}
