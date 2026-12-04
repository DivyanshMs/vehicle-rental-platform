import type { NavItem } from "@/types/domain";

export const publicNavItems: NavItem[] = [
  { label: "Explore Vehicles", href: "/search" },
  { label: "Become a Provider", href: "/become-a-provider" },
];

export const customerNavItems: NavItem[] = [
  { label: "My Bookings", href: "/dashboard/bookings" },
  { label: "Complaints", href: "/dashboard/complaints" },
  { label: "Profile", href: "/dashboard/profile" },
];

export const providerNavItems: NavItem[] = [
  { label: "Overview", href: "/provider" },
  { label: "Application", href: "/provider/application" },
  { label: "Shops", href: "/provider/shops" },
  { label: "Vehicles", href: "/provider/vehicles" },
  { label: "Bookings", href: "/provider/bookings" },
  { label: "Payments", href: "/provider/payments" },
];

export const adminNavItems: NavItem[] = [
  { label: "Overview", href: "/admin" },
  { label: "Providers", href: "/admin/providers" },
  { label: "Shops", href: "/admin/shops" },
  { label: "Users", href: "/admin/users" },
  { label: "Vehicles", href: "/admin/vehicles" },
  { label: "Bookings", href: "/admin/bookings" },
  { label: "Payments", href: "/admin/payments" },
  { label: "Complaints", href: "/admin/complaints" },
  { label: "Settings", href: "/admin/settings" },
  { label: "Activity", href: "/admin/activity" },
];
