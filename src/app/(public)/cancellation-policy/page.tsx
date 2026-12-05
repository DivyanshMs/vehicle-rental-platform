import { siteConfig } from "@/config/site";

export const metadata = {
  title: "Cancellation & Refund Policy",
};

export default function CancellationPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <div className="space-y-2 border-b border-border pb-6">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Cancellation &amp; Refund Policy
        </h1>
        <p className="text-sm text-muted">
          Transparent booking cancellation tiers and refund timelines on {siteConfig.name}.
        </p>
      </div>

      <section className="space-y-2 text-sm leading-relaxed text-muted">
        <h2 className="text-base font-semibold text-foreground">1. Customer Cancellation Tiers</h2>
        <p>
          Pending and confirmed bookings may be cancelled online prior to dispatch or vehicle
          handover. Cancellations made at least 24 hours before the scheduled start time qualify
          for free cancellation; cancellations within 24 hours are subject to the late
          cancellation tier. Once a delivery booking is marked out for delivery or active, online
          cancellation is disabled.
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-muted">
        <h2 className="text-base font-semibold text-foreground">2. Refund Processing</h2>
        <p>
          Approved refunds for online Razorpay payments are initiated to the original payment method
          and typically settle within 5–7 business days depending on your bank or payment provider.
        </p>
      </section>
    </div>
  );
}
