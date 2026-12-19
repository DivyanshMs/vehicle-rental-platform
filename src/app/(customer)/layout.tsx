import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CustomerNavbar } from "@/components/customer/customer-navbar";
import { requireCustomerPage } from "@/lib/auth/session";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export const instant = false;

export default async function CustomerLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCustomerPage("/dashboard/bookings");
  const hasPendingProviderApp =
    ctx.profile.role === "customer" && ctx.provider?.verification_status === "pending";

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <CustomerNavbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {hasPendingProviderApp && (
          <div
            role="status"
            className="mb-6 flex flex-col justify-between gap-2 rounded-[6px] border border-warning/30 bg-warning-container p-4 text-sm text-on-warning-container sm:flex-row sm:items-center"
          >
            <div>
              <p className="font-semibold">Provider Application Under Review</p>
              <p className="text-xs">
                Your rental shop application is pending administrator approval. You will gain
                Provider Portal access once approved.
              </p>
            </div>
            <Link
              href="/provider/application"
              className="shrink-0 text-xs font-semibold underline"
            >
              View Application Status
            </Link>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
