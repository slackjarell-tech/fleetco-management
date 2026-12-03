import { getCurrentPosition } from '@/lib/nativeBridge';
import { api } from '@/api/apiClient';

/**
 * Capture GPS + closest street address for driver receipt / invoice uploads.
 * Returns fields to merge onto FuelLog / Invoice / document entities.
 */
export async function captureUploadLocation() {
  try {
    const pos = await getCurrentPosition(true);
    if (!pos?.lat || !pos?.lng) {
      return { location_error: 'GPS unavailable' };
    }
    let address = null;
    try {
      const geo = await api.functions.invoke('reverseGeocode', {
        lat: pos.lat,
        lng: pos.lng,
      });
      address = geo?.short_address || geo?.display_name || null;
    } catch {
      address = null;
    }
    return {
      lat: pos.lat,
      lng: pos.lng,
      location_accuracy_m: pos.accuracy != null ? Math.round(pos.accuracy) : null,
      location_captured_at: new Date().toISOString(),
      location_address: address,
      location: address || `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}`,
    };
  } catch (err) {
    return {
      location_error: err?.message || 'Location permission denied',
    };
  }
}
