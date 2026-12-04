import type { SupabaseClient } from "@supabase/supabase-js";
import type { UserRole } from "@/types/domain";

/**
 * Records an immutable administrative audit log entry with actor, action, target entity, and metadata.
 */
export async function recordAdminAudit(
  adminClient: SupabaseClient,
  {
    actorId,
    actorRole = "admin",
    action,
    entityType,
    entityId,
    metadata = {},
  }: {
    actorId: string;
    actorRole?: UserRole;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  const { error } = await adminClient.from("audit_logs").insert({
    actor_id: actorId,
    actor_role: actorRole,
    action,
    entity_type: entityType,
    entity_id: entityId,
    metadata,
  });

  if (error) {
    console.error("Failed to record admin audit log:", error.message);
  }
}
