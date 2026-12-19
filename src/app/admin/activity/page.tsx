import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { requireAdminPage } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AuditLogRow } from "@/types/database";

export const instant = false;

type AuditLogWithActor = AuditLogRow & {
  profiles: { id: string; full_name: string; email: string } | null;
};

export default async function AdminActivityPage() {
  await requireAdminPage("/admin/activity");
  const adminClient = createSupabaseAdminClient();

  const { data: logs } = await adminClient
    .from("audit_logs")
    .select("*, profiles!audit_logs_actor_id_fkey(id, full_name, email)")
    .order("created_at", { ascending: false })
    .limit(100)
    .returns<AuditLogWithActor[]>();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[32px] sm:leading-[38px]">
          Administrative Activity History
        </h1>
        <p className="mt-1 text-sm text-muted">
          Immutable audit trail of every administrative verification, moderation, refund, and settings change.
        </p>
      </div>

      {!logs || logs.length === 0 ? (
        <EmptyState
          title="No activity recorded yet"
          description="Administrative actions will appear here with actor, timestamp, and metadata."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-low text-xs font-medium text-muted">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-3 py-3">Administrator</th>
                <th className="px-3 py-3">Action</th>
                <th className="px-3 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-surface-low/50">
                  <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td className="px-3 py-3 text-xs">
                    <p className="font-medium text-foreground">
                      {log.profiles?.full_name || "Admin"}
                    </p>
                    <p className="text-muted">{log.profiles?.email ?? log.actor_id}</p>
                  </td>
                  <td className="px-3 py-3">
                    <Badge variant="default">{log.action}</Badge>
                  </td>
                  <td className="px-3 py-3 text-xs text-muted">
                    <span className="font-medium text-foreground">{log.entity_type}</span>
                    <p className="font-mono text-xs tabular-slashed">{log.entity_id}</p>
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 font-mono text-xs tabular-slashed text-muted" title={JSON.stringify(log.metadata)}>
                    {JSON.stringify(log.metadata)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
