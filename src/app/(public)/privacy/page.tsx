import { siteConfig } from "@/config/site";

export const metadata = {
  title: "Privacy Policy",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <div className="space-y-2 border-b border-border pb-6">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Privacy Policy</h1>
        <p className="text-sm text-muted">
          How {siteConfig.name} collects, protects, and uses your account and booking data.
        </p>
      </div>

      <section className="space-y-2 text-sm leading-relaxed text-muted">
        <h2 className="text-base font-semibold text-foreground">1. Information We Collect</h2>
        <p>
          We collect your account details (name, email, phone number), booking records, and
          optional delivery address coordinates solely to fulfill vehicle reservations and
          customer support.
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-muted">
        <h2 className="text-base font-semibold text-foreground">2. Authentication &amp; Payments</h2>
        <p>
          Authentication is managed via Supabase Auth (Email/Password and Google OAuth). Payment
          instruments are handled directly by Razorpay; {siteConfig.name} never stores raw card or
          UPI credentials on our servers.
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-muted">
        <h2 className="text-base font-semibold text-foreground">3. Data Access &amp; Security</h2>
        <p>
          Access to bookings, handover OTPs, and provider verification documents is protected by
          PostgreSQL Row-Level Security (RLS) policies and encrypted transport.
        </p>
      </section>
    </div>
  );
}
