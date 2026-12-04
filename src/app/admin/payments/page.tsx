import {
  PaymentManagementList,
  type AdminPaymentItem,
} from "@/components/admin/payment-management-list";
import { requireAdminPage } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function AdminPaymentsPage() {
  await requireAdminPage("/admin/payments");
  const adminClient = createSupabaseAdminClient();

  const { data: payments } = await adminClient
    .from("payments")
    .select(
      "*, bookings(id, booking_reference, status), profiles!payments_customer_id_fkey(id, full_name, email), providers(id, business_name)"
    )
    .order("created_at", { ascending: false })
    .returns<AdminPaymentItem[]>();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[32px] sm:leading-[38px]">
          Payments &amp; Refunds
        </h1>
        <p className="mt-1 text-sm text-muted">
          Inspect booking payment records, reconcile Razorpay orders, and issue partial or full refunds.
        </p>
      </div>
      <PaymentManagementList initialPayments={payments ?? []} />
    </div>
  );
}
