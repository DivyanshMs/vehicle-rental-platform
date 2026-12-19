"use client";

import { useState, type ChangeEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { VehicleImageRow } from "@/types/database";

export interface VehicleImageManagerProps {
  vehicleId: string;
  initialImages: VehicleImageRow[];
}

export function VehicleImageManager({ vehicleId, initialImages }: VehicleImageManagerProps) {
  const [images, setImages] = useState<VehicleImageRow[]>(initialImages);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFilesChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    setError(null);
    setIsUploading(true);

    try {
      const supabase = createSupabaseBrowserClient();

      for (const file of files) {
        const signRes = await fetch(`/api/provider/vehicles/${vehicleId}/images`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "sign",
            filename: file.name,
            content_type: file.type,
            file_size: file.size,
          }),
        });

        const signData = (await signRes.json()) as {
          path?: string;
          token?: string;
          error?: { message?: string };
        };

        if (!signRes.ok || !signData.path || !signData.token) {
          setError(signData.error?.message ?? "Failed to initialize image upload.");
          continue;
        }

        const { error: uploadError } = await supabase.storage
          .from("vehicle-images")
          .uploadToSignedUrl(signData.path, signData.token, file);

        if (uploadError) {
          setError(uploadError.message);
          continue;
        }

        const regRes = await fetch(`/api/provider/vehicles/${vehicleId}/images`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "register",
            storage_path: signData.path,
          }),
        });

        const regData = (await regRes.json()) as {
          image?: VehicleImageRow;
          error?: { message?: string };
        };

        if (regRes.ok && regData.image) {
          setImages((prev) => [...prev, regData.image!]);
        } else {
          setError(regData.error?.message ?? "Failed to save image metadata.");
        }
      }
    } finally {
      setIsUploading(false);
    }
  }

  async function handleSetPrimary(imageId: string) {
    setError(null);
    const res = await fetch(`/api/provider/vehicles/${vehicleId}/images/${imageId}`, {
      method: "PATCH",
    });
    if (!res.ok) {
      setError("Failed to update primary image.");
      return;
    }
    setImages((prev) => prev.map((img) => ({ ...img, is_primary: img.id === imageId })));
  }

  async function handleDelete(imageId: string) {
    setError(null);
    const res = await fetch(`/api/provider/vehicles/${vehicleId}/images/${imageId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setError("Failed to delete image.");
      return;
    }
    setImages((prev) => prev.filter((img) => img.id !== imageId));
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Vehicle Photographs</CardTitle>
          <CardDescription>Upload multiple JPEG, PNG, or WebP images (max 5 MB each).</CardDescription>
        </div>
        <label className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:bg-surface-muted">
          <span>{isUploading ? "Uploading..." : "Upload Photos"}</span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            disabled={isUploading}
            onChange={handleFilesChange}
            className="sr-only"
          />
        </label>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <p role="alert" className="rounded-lg bg-danger-container p-3 text-xs text-on-danger-container">
            {error}
          </p>
        )}

        {images.length === 0 ? (
          <p className="text-sm text-muted">No images uploaded yet.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((img) => (
              <div key={img.id} className="overflow-hidden rounded-lg border border-border bg-surface">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.public_url}
                  alt="Vehicle photograph"
                  className="h-40 w-full object-cover"
                />
                <div className="flex items-center justify-between gap-2 p-2.5">
                  {img.is_primary ? (
                    <Badge variant="info">Primary</Badge>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSetPrimary(img.id)}
                    >
                      Set Primary
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(img.id)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
