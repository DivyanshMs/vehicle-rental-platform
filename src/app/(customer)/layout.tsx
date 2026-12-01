import type { ReactNode } from "react";
import { CustomerNavbar } from "@/components/customer/customer-navbar";
import { requireCustomerPage } from "@/lib/auth/session";

export const instant = false;

export default async function CustomerLayout({ children }: { children: ReactNode }) {
  await requireCustomerPage("/dashboard/bookings");

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <CustomerNavbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
