import {
  LayoutDashboard,
  Truck,
  ClipboardList,
  UserCheck,
  MessageCircle,
  FileText,
  Archive,
  BookOpen,
  Wrench,
  Home,
} from 'lucide-react';

/** This branch ships as the GJ Rentals property demo. */
export function isGjRentalsProduct() {
  return true;
}

/** Landlord / property manager sidebar — PMS only. */
export const GJ_LANDLORD_NAV = [
  {
    label: 'Overview',
    icon: LayoutDashboard,
    items: [{ label: 'Dashboard', icon: LayoutDashboard, path: '/portal', alwaysShow: true }],
  },
  {
    label: 'Property',
    icon: Home,
    items: [
      { label: 'Units', icon: Truck, path: '/portal/fleet', alwaysShow: true },
      { label: 'Work Orders', icon: ClipboardList, path: '/portal/workorders', alwaysShow: true },
      { label: 'Tenants', icon: UserCheck, path: '/portal/drivers', alwaysShow: true },
      { label: 'Messages', icon: MessageCircle, path: '/portal/messages', alwaysShow: true },
    ],
  },
  {
    label: 'Finance',
    icon: FileText,
    items: [{ label: 'Invoices', icon: FileText, path: '/portal/invoices', alwaysShow: true }],
  },
  {
    label: 'Help',
    alwaysShow: true,
    icon: BookOpen,
    items: [
      { label: 'Quick Tutorial', icon: BookOpen, path: '/portal/tutorial', alwaysShow: true },
    ],
  },
];

/** Maintenance tech sidebar. */
export const GJ_TECH_NAV = [
  {
    label: 'Maintenance',
    icon: Wrench,
    alwaysShow: true,
    items: [
      { label: 'Dashboard', icon: LayoutDashboard, path: '/portal', alwaysShow: true },
      { label: 'Work Orders', icon: ClipboardList, path: '/portal/workorders', alwaysShow: true },
      { label: 'Parts', icon: Archive, path: '/portal/parts', alwaysShow: true },
      { label: 'Messages', icon: MessageCircle, path: '/portal/messages', alwaysShow: true },
    ],
  },
];

export function gjRentalsNavForRole(role) {
  if (role === 'tech') return GJ_TECH_NAV;
  return GJ_LANDLORD_NAV;
}
