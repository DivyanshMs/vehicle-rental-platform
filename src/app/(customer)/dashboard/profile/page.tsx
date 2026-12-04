import { CustomerProfileSettings } from "@/components/customer/customer-profile-settings";
import { requireCustomerPage } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;

export default async function CustomerProfilePage() {
  const ctx = await requireCustomerPage("/dashboard/profile");
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <CustomerProfileSettings
      profile={ctx.profile}
      emailVerified={Boolean(user?.email_confirmed_at)}
    />
  );
}
