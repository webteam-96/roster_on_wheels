"use client";

import { useState } from "react";
import { Avatar } from "@/components/base/avatar/avatar";
import { getPhotoUrl } from "@/services/api";

export const initials = (s?: string) => (s ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** BoardUI Avatar with the person's initials underneath; the photo covers them and drops away if it fails to load. */
export default function PersonAvatar({ name, photo, size = "md" }: { name?: string; photo?: string | null; size?: "sm" | "md" | "lg" }) {
  const [broken, setBroken] = useState<string | null>(null);
  const src = photo && broken !== photo ? getPhotoUrl(photo) : "";
  return (
    <span className="relative inline-flex shrink-0">
      <Avatar size={size} color="blue" initials={initials(name)} />
      {src && <img src={src} alt="" loading="lazy" onError={() => setBroken(photo ?? null)} className="absolute inset-0 size-full rounded-full object-cover" />}
    </span>
  );
}
