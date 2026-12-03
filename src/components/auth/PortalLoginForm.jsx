import { api } from '@/api/apiClient';
import { isDriverAppContext, isNativeApp } from '@/lib/platform';
import { canAccessDriverApp } from '@/lib/driverAccess';

export function resolveLoginDestination(result, { driverMode = false } = {}) {
  const canDrive = canAccessDriverApp(result?.user);
  if (driverMode && canDrive) return '/driver';
  if (canDrive && (isNativeApp() || isDriverAppContext())) return '/driver';
  if (canDrive && new URLSearchParams(window.location.search).get('app') === 'driver') return '/driver';
  return '/portal';
}

/** Normal email/password login — used by sandbox one-click (no passwordless API). */
export async function completePortalLogin(email, password, options = {}) {
  const normalizedEmail = email.trim().toLowerCase();
  const result = await api.auth.loginViaEmailPassword(normalizedEmail, password);
  if (result.must_change_password) {
    window.location.href = options.driverMode ? '/set-password?app=driver' : '/set-password';
    return result;
  }
  window.location.href = resolveLoginDestination(result, options);
  return result;
}
