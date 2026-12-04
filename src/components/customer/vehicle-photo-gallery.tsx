"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

export interface GalleryImage {
  id: string;
  public_url: string;
  is_primary?: boolean;
}

/**
 * Interactive Stitch-styled vehicle photo gallery with main 16:9 frame and thumbnail selector.
 */
export function VehiclePhotoGallery({
  title,
  images,
}: {
  title: string;
  images: GalleryImage[];
}) {
  const sorted = [...images].sort((a, b) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary)));
  const [activeIndex, setActiveIndex] = useState(0);

  if (sorted.length === 0) {
    return (
      <div className="flex aspect-video w-full items-center justify-center rounded-lg border border-border bg-surface-low text-sm text-muted">
        No photographs available for this vehicle
      </div>
    );
  }

  const activeImg = sorted[activeIndex] ?? sorted[0];
  const hasMultiple = sorted.length > 1;

  return (
    <section aria-label="Vehicle photo gallery" className="grid grid-cols-1 gap-3 lg:grid-cols-12">
      <div
        className={cn(
          "aspect-video w-full overflow-hidden rounded-lg border border-border bg-surface-low",
          hasMultiple ? "lg:col-span-9" : "lg:col-span-12"
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={activeImg.public_url} alt={title} className="h-full w-full object-cover" />
      </div>

      {hasMultiple && (
        <div className="grid grid-cols-3 gap-2 lg:col-span-3 lg:flex lg:flex-col lg:gap-3">
          {sorted.slice(0, 4).map((img, idx) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`View photo ${idx + 1} of ${title}`}
              className={cn(
                "aspect-video overflow-hidden rounded-[4px] bg-surface-low transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:flex-1",
                idx === activeIndex
                  ? "border-2 border-primary"
                  : "border border-border hover:border-primary"
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.public_url}
                alt={`${title} view ${idx + 1}`}
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
