import React from 'react';
import { useOutletContext } from 'react-router-dom';
import TenantDashboard from '@/components/dashboard/TenantDashboard';

export default function DriverMobileHome() {
  const { user } = useOutletContext();
  return <TenantDashboard user={user} />;
}
