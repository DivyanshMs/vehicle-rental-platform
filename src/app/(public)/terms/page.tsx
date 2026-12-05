import Link from "next/link";
import { siteConfig } from "@/config/site";

export const metadata = {
  title: "Terms of Service",
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <div className="space-y-2 border-b border-border pb-6">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Terms of Service</h1>
        <p className="text-sm text-muted">
          Effective for {siteConfig.name} marketplace customers and rental providers.
        </p>
      </div>

      <section className="space-y-2 text-sm leading-relaxed text-muted">
        <h2 className="text-base font-semibold text-foreground">1. Marketplace Role</h2>
        <p>
          {siteConfig.name} connects customers with verified local vehicle rental providers. Each
          rental shop is responsible for vehicle roadworthiness, documentation, and handover at
          pickup or delivery.
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-muted">
        <h2 className="text-base font-semibold text-foreground">2. Bookings &amp; Handover Verification</h2>
        <p>
          Customers must present valid identification and a driving license at vehicle handover.
          Bookings confirmed on {siteConfig.name} use a 6-digit Handover OTP provided only to the
          booking customer to verify physical vehicle receipt.
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-muted">
        <h2 className="text-base font-semibold text-foreground">3. Payments &amp; Cancellations</h2>
        <p>
          Online payments are processed securely via Razorpay. Cancellations and refunds are
          governed by our{" "}
          <Link href="/cancellation-policy" className="font-medium text-primary hover:underline">
            Cancellation &amp; Refund Policy
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
