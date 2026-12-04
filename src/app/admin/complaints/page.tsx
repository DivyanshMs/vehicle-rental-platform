import {
  ComplaintManagementList,
  type AdminComplaintItem,
} from "@/components/admin/complaint-management-list";
import { requireAdminPage } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function AdminComplaintsPage() {
  await requireAdminPage("/admin/complaints");
  const adminClient = createSupabaseAdminClient();

  const { data: complaints } = await adminClient
    .from("complaints")
    .select(
      "*, bookings(id, booking_reference), filer:profiles!complaints_filed_by_fkey(id, full_name, email), against_provider:providers!complaints_against_provider_id_fkey(id, business_name)"
    )
    .order("created_at", { ascending: false })
    .returns<AdminComplaintItem[]>();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[32px] sm:leading-[38px]">
          Complaint Handling
        </h1>
        <p className="mt-1 text-sm text-muted">
          Triage customer and provider disputes, record resolution notes, and close resolved tickets.
        </p>
      </div>
      <ComplaintManagementList initialComplaints={complaints ?? []} />
    </div>
  );
}
