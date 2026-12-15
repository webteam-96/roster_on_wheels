"use client";

// Logo or banner of an event. The picture is stored by ROW, not by Events: Events' own server has no public address, so a
// link to a picture there would not open for visitors. Events keeps only the link.

import { useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { Label } from "@/components/ui/label";
import { safeUrl } from "@/lib/events/public";
import { describeUploadError, validateAndProcessUpload } from "@/lib/uploadValidate";
import { uploadMassEmailImage } from "@/services/api";

interface Props {
  id: string;
  label: string;
  hint: string;
  value: string;
  error?: string;
  onChange: (url: string) => void;
  onBusy: (busy: boolean) => void;
}

export function EventImageField({ id, label, hint, value, error, onChange, onBusy }: Props) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const src = safeUrl(value);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    onBusy(true);
    setFailed(null);
    try {
      onChange((await uploadMassEmailImage(await validateAndProcessUpload(file, true))).url);
    } catch (e) {
      setFailed(describeUploadError(e, "The picture could not be uploaded. Please try again."));
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {src && <img src={src} alt={`${label} preview`} className="max-h-28 max-w-full rounded-md border border-separator-border object-contain" />}
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          disabled={busy}
          aria-describedby={`${id}-hint`}
          onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }}
          className="max-w-full text-body-regular text-text-secondary"
        />
        {value && <Button type="button" size="small" variant="secondary" disabled={busy} onClick={() => onChange("")}>{`Remove ${label.toLowerCase()}`}</Button>}
      </div>
      <p id={`${id}-hint`} role={busy ? "status" : undefined} className="m-0 text-caption-1-medium text-text-secondary">{busy ? "Uploading..." : hint}</p>
      {(failed ?? error) && <p role="alert" className="m-0 text-caption-1-medium text-text-error-primary">{failed ?? error}</p>}
    </div>
  );
}
