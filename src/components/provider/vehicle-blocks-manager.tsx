"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/format";
import type { VehicleBlockRow } from "@/types/database";

export interface VehicleBlocksManagerProps {
  vehicleId: string;
  initialBlocks: VehicleBlockRow[];
}

export function VehicleBlocksManager({ vehicleId, initialBlocks }: VehicleBlocksManagerProps) {
  const [blocks, setBlocks] = useState<VehicleBlockRow[]>(initialBlocks);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [reason, setReason] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAddBlock(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await fetch(`/api/provider/vehicles/${vehicleId}/blocks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          start_time: new Date(startTime).toISOString(),
          end_time: new Date(endTime).toISOString(),
          reason,
        }),
      });

      const data = (await res.json()) as {
        block?: VehicleBlockRow;
        error?: { message?: string };
      };

      if (!res.ok || !data.block) {
        setError(data.error?.message ?? "Failed to create availability block.");
        return;
      }

      setBlocks((prev) => [...prev, data.block!]);
      setStartTime("");
      setEndTime("");
      setReason("");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleDeleteBlock(blockId: string) {
    setError(null);
    const res = await fetch(`/api/provider/vehicles/${vehicleId}/blocks/${blockId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setError("Failed to remove availability block.");
      return;
    }
    setBlocks((prev) => prev.filter((b) => b.id !== blockId));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Availability &amp; Maintenance Blocks</CardTitle>
        <CardDescription>
          Block specific dates/times for scheduled maintenance or offline use.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleAddBlock} className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <Input
            label="Start"
            type="datetime-local"
            required
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
          />
          <Input
            label="End"
            type="datetime-local"
            required
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
          />
          <Input
            label="Reason (Optional)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Oil change / Service"
          />
          <Button type="submit" isLoading={isLoading}>
            Add Block
          </Button>
        </form>

        {error && (
          <p role="alert" className="rounded-lg bg-danger-container p-3 text-xs text-on-danger-container">
            {error}
          </p>
        )}

        {blocks.length === 0 ? (
          <p className="text-sm text-muted">No availability blocks configured.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {blocks.map((block) => (
              <li key={block.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                <div>
                  <p className="font-medium text-foreground">
                    {formatDateTime(block.start_time)} → {formatDateTime(block.end_time)}
                  </p>
                  {block.reason && <p className="text-muted">{block.reason}</p>}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDeleteBlock(block.id)}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
