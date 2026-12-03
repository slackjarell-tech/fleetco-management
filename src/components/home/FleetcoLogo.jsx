import React from 'react';
import { BRAND } from '@/lib/brand';

/**
 * GJ Rentals wordmark.
 * @param {'full'|'icon'} variant
 * @param {number} size - height in pixels
 * @param {'light'|'dark'} tone - light = on light backgrounds
 */
export default function FleetcoLogo({ className = '', size = 40, variant = 'full', tone = 'dark' }) {
  const alt = BRAND.shortName || 'GJ Rentals';
  const markSize = Math.max(28, Math.round(size * 0.92));
  const markBg = tone === 'light' ? 'bg-[var(--gj-forest)] text-[#f4f7f4]' : 'bg-[var(--gj-brass)] text-[var(--gj-ink)]';
  const wordColor = tone === 'light' ? 'text-[var(--gj-ink)]' : 'text-[#f4f7f4]';

  if (variant === 'icon') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md font-display font-extrabold tracking-tight flex-shrink-0 ${markBg} ${className}`}
        style={{ height: markSize, width: markSize, fontSize: markSize * 0.36 }}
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
        className={`inline-flex items-center justify-center rounded-md font-display font-extrabold tracking-tight ${markBg}`}
        style={{ height: markSize, width: markSize, fontSize: markSize * 0.36 }}
      >
        GJ
      </span>
      <span
        className={`font-display font-extrabold tracking-tight leading-none ${wordColor}`}
        style={{ fontSize: Math.max(15, size * 0.44) }}
      >
        Rentals
      </span>
    </span>
  );
}
