import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import PageMeta from '@/components/home/PageMeta';
import { completeSandboxEnter } from '@/components/auth/PortalLoginForm';
import { initDriverBackgroundSupport } from '@/lib/driverBackground';

/** Tenant portal — one-click only for the demo. */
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
      <PageMeta title="Tenant portal" description="Opening the GJ Rentals tenant portal." path="/driver/login" />
      {error ? (
        <div className="max-w-sm w-full space-y-4 text-center">
          <p className="text-red-700 text-sm bg-red-50 border border-red-200 rounded-sm px-4 py-3">{error}</p>
          <button
            type="button"
            className="w-full font-semibold px-6 py-3.5 rounded-full bg-[var(--gj-forest)] text-[#f4f7f4]"
            onClick={() => {
              setError('');
              completeSandboxEnter('tenant', { driverMode: true }).catch((err) => {
                setError(err?.data?.error || err?.message || 'Could not open the tenant portal.');
              });
            }}
          >
            Try again — Tenant portal
          </button>
          <Link to="/" className="block text-sm text-[var(--gj-ink)]/60 hover:underline">
            Back home
          </Link>
        </div>
      ) : (
        <p className="inline-flex items-center gap-2 text-[var(--gj-ink)]/70">
          <Loader2 className="w-5 h-5 animate-spin" />
          Opening tenant portal…
        </p>
      )}
    </div>
  );
}

export function DriverLoginRedirect() {
  return <Navigate to="/driver/login" replace />;
}
