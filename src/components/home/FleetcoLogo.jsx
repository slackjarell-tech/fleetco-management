import React from 'react';
import { BRAND } from '@/lib/brand';

/**
 * GJ Rentals wordmark.
 * @param {'full'|'icon'} variant
 * @param {number} size
 * @param {'light'|'dark'|'onDark'} tone — onDark = pale mark for photo heroes
 */
export default function FleetcoLogo({ className = '', size = 40, variant = 'full', tone = 'dark' }) {
  const alt = BRAND.shortName || 'GJ Rentals';
  const markSize = Math.max(28, Math.round(size * 0.9));
  const onDark = tone === 'onDark' || tone === 'dark';
  const markBg = onDark
    ? 'bg-[var(--gj-glow)] text-[var(--gj-ink)]'
    : 'bg-[var(--gj-ink)] text-[var(--gj-mist)]';
  const wordColor = onDark ? 'text-white' : 'text-[var(--gj-ink)]';

  if (variant === 'icon') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full font-display font-bold tracking-tight flex-shrink-0 ${markBg} ${className}`}
        style={{ height: markSize, width: markSize, fontSize: markSize * 0.32 }}
        aria-label={alt}
        title={alt}
      >
        GJ
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-2.5 flex-shrink-0 ${className}`}
      style={{ height: size }}
      aria-label={alt}
      title={alt}
    >
      <span
        className={`inline-flex items-center justify-center rounded-full font-display font-bold tracking-tight ${markBg}`}
        style={{ height: markSize, width: markSize, fontSize: markSize * 0.32 }}
      >
        GJ
      </span>
      <span
        className={`font-display font-semibold tracking-tight leading-none ${wordColor}`}
        style={{ fontSize: Math.max(16, size * 0.46) }}
      >
        Rentals
      </span>
    </span>
  );
}
