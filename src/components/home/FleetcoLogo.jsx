import React from 'react';
import { BRAND } from '@/lib/brand';

/**
 * GJ Rentals wordmark for the public site.
 * @param {'full'|'icon'} variant
 * @param {number} size
 * @param {'light'|'dark'} tone — light = on pale backgrounds
 */
export default function FleetcoLogo({ className = '', size = 40, variant = 'full', tone = 'dark' }) {
  const alt = BRAND.shortName || 'GJ Rentals';
  const markSize = Math.max(28, Math.round(size * 0.92));
  const markBg = tone === 'light' ? 'bg-[var(--gj-ink)] text-[#f7f8fa]' : 'bg-[var(--gj-brass)] text-[var(--gj-ink)]';
  const wordColor = tone === 'light' ? 'text-[var(--gj-ink)]' : 'text-[#f7f8fa]';

  if (variant === 'icon') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-sm font-display font-extrabold tracking-tight flex-shrink-0 ${markBg} ${className}`}
        style={{ height: markSize, width: markSize, fontSize: markSize * 0.34 }}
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
        className={`inline-flex items-center justify-center rounded-sm font-display font-extrabold tracking-tight ${markBg}`}
        style={{ height: markSize, width: markSize, fontSize: markSize * 0.34 }}
      >
        GJ
      </span>
      <span
        className={`font-display font-bold tracking-tight leading-none ${wordColor}`}
        style={{ fontSize: Math.max(15, size * 0.42) }}
      >
        Rentals
      </span>
    </span>
  );
}
