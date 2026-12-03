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

/** Finish login after /api/auth/login or sandbox-enter returns a token. */
export async function finishPortalSession(result, options = {}) {
  if (result?.access_token) {
    // api client helpers already set the token when used; keep destination logic shared.
  }
  if (result.must_change_password) {
    window.location.href = options.driverMode ? '/set-password?app=driver' : '/set-password';
    return result;
  }
  window.location.href = resolveLoginDestination(result, options);
  return result;
}

export async function completePortalLogin(email, password, options = {}) {
  const normalizedEmail = email.trim().toLowerCase();
  const result = await api.auth.loginViaEmailPassword(normalizedEmail, password);
  return finishPortalSession(result, options);
}

/** Sandbox one-click — server uses gitignored/generated secret; nothing password-like in the client. */
export async function completeSandboxEnter(role, options = {}) {
  const result = await api.auth.sandboxEnter(role);
  return finishPortalSession(result, options);
}
