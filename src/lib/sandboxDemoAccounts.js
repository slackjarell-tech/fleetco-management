/**
 * GJ Rentals sandbox tryout accounts — used only for one-click UI that
 * submits normal /api/auth/login (email + password). No passwordless API.
 *
 * Password must match server DEMO_DRIVER_PASSWORD / sandbox seed.
 */
export const SANDBOX_DEMO_PASSWORD = 'Temp1234';

export const SANDBOX_DEMO_ACCOUNTS = {
  property_manager: {
    role: 'property_manager',
    email: 'landlord@gmail.com',
    label: 'Property manager',
    driverMode: false,
  },
  tech: {
    role: 'tech',
    email: 'tech@demo.gjrentials.com',
    label: 'Maintenance tech',
    driverMode: false,
  },
  tenant: {
    role: 'tenant',
    email: 'tenant@gmail.com',
    label: 'Tenant',
    driverMode: true,
  },
};
