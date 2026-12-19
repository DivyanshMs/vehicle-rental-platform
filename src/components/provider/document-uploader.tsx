"use client";

import { useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export interface DocumentUploaderProps {
  paths: string[];
  onChange: (nextPaths: string[]) => void;
  disabled?: boolean;
}

/**
 * Uploads verification documents to the private `provider-documents` Supabase Storage bucket
 * using server-issued signed upload URLs.
 */
export function DocumentUploader({ paths, onChange, disabled = false }: DocumentUploaderProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError(null);
    setIsUploading(true);

    try {
      const signRes = await fetch("/api/provider/application/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
        setError(signData.error?.message ?? "Failed to initialize document upload.");
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { error: uploadError } = await supabase.storage
        .from("provider-documents")
        .uploadToSignedUrl(signData.path, signData.token, file);

      if (uploadError) {
        setError(uploadError.message);
        return;
      }

      onChange([...paths, signData.path]);
    } finally {
      setIsUploading(false);
    }
  }

  async function handlePreview(path: string) {
    setError(null);
    const res = await fetch(`/api/provider/application/documents?path=${encodeURIComponent(path)}`);
    const data = (await res.json()) as { signedUrl?: string; error?: { message?: string } };
    if (!res.ok || !data.signedUrl) {
      setError(data.error?.message ?? "Could not generate preview link.");
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  function handleRemove(path: string) {
    onChange(paths.filter((item) => item !== path));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-foreground">Verification Documents (Private)</p>
          <p className="text-xs text-muted">
            PDF, JPEG, or PNG up to 10 MB. Stored privately for administrator review only.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:bg-surface-muted">
          <span>{isUploading ? "Uploading..." : "Upload Document"}</span>
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            disabled={disabled || isUploading}
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-container p-2.5 text-xs text-on-danger-container">
          {error}
        </p>
      )}

      {paths.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface-muted/40">
          {paths.map((path) => {
            const filename = path.split("/").pop() ?? path;
            return (
              <li key={path} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                <span className="truncate font-mono text-foreground">{filename}</span>
                <div className="flex shrink-0 items-center gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => handlePreview(path)}>
                    View
                  </Button>
                  {!disabled && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => handleRemove(path)}>
                      Remove
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
