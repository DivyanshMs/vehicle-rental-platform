"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/format";
import type { ProfileRow } from "@/types/database";

export function UserManagementList({ initialUsers }: { initialUsers: ProfileRow[] }) {
  const router = useRouter();
  const [users, setUsers] = useState(initialUsers);
  const [roleFilter, setRoleFilter] = useState<"all" | "customer" | "provider" | "admin">("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<ProfileRow | null>(null);
  const [reason, setReason] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (q) {
        return (
          u.full_name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.phone ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, roleFilter, search]);

  async function toggleSuspension(user: ProfileRow, suspend: boolean, suspendReason?: string) {
    setError(null);
    setBusyId(user.id);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_suspended: suspend, reason: suspendReason }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) {
        setError(data.error?.message ?? "Failed to update user status.");
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === user.id ? data.user : u)));
      setSuspendTarget(null);
      setReason("");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(["all", "customer", "provider", "admin"] as const).map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => setRoleFilter(role)}
              className={`rounded-[6px] px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                roleFilter === role
                  ? "bg-accent text-on-accent"
                  : "border border-border bg-surface text-muted hover:text-foreground"
              }`}
            >
              {role}
            </button>
          ))}
        </div>
        <Input
          placeholder="Search name, email, or phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:w-72"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-[6px] bg-danger-container p-3 text-sm text-on-danger-container">
          {error}
        </p>
      )}

      {filtered.length === 0 ? (
        <EmptyState title="No users found" description="Try clearing your role filter or search query." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-low text-xs font-medium text-muted">
                <th className="px-4 py-3">User</th>
                <th className="px-3 py-3">Role</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((user) => (
                <tr key={user.id} className="hover:bg-surface-low/50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground">{user.full_name || "Unnamed"}</p>
                    <p className="text-xs text-muted">{user.email}</p>
                  </td>
                  <td className="px-3 py-3 capitalize">
                    <Badge variant={user.role === "admin" ? "warning" : "default"}>{user.role}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    <Badge variant={user.is_suspended ? "danger" : "success"}>
                      {user.is_suspended ? "Suspended" : "Active"}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs tabular-nums text-muted">
                    {formatDateTime(user.created_at)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {user.role !== "admin" &&
                      (user.is_suspended ? (
                        <Button
                          variant="outline"
                          size="sm"
                          isLoading={busyId === user.id}
                          onClick={() => toggleSuspension(user, false)}
                        >
                          Reactivate
                        </Button>
                      ) : (
                        <Button
                          variant="danger"
                          size="sm"
                          isLoading={busyId === user.id}
                          onClick={() => {
                            setSuspendTarget(user);
                            setReason("");
                          }}
                        >
                          Suspend
                        </Button>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        title={`Suspend ${suspendTarget?.email ?? "user"}`}
        description="Provide a reason for suspending this account. This action is recorded in the audit log."
      >
        <div className="space-y-4">
          <Input
            label="Suspension reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Repeated policy violations or fraudulent booking activity"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setSuspendTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={busyId === suspendTarget?.id}
              disabled={reason.trim().length === 0}
              onClick={() => suspendTarget && toggleSuspension(suspendTarget, true, reason)}
            >
              Confirm Suspension
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
