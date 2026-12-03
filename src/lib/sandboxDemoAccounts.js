/**
 * GJ Rentals sandbox tryout roles for one-click UI labels only.
 * Passwords never live here — entry uses /api/auth/sandbox-enter.
 */
export const SANDBOX_DEMO_ACCOUNTS = {
  property_manager: {
    role: 'property_manager',
    label: 'Landlord / Property manager',
    driverMode: false,
  },
  tenant: {
    role: 'tenant',
    label: 'Tenant portal',
    driverMode: true,
  },
  tech: {
    role: 'tech',
    label: 'Maintenance tech',
    driverMode: false,
  },
};
