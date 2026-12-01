"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Copy } from "@/components/icons";

/** A read-only link with a Copy button. */
export default function CopyLink({ url, label }: { url: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-md border bg-muted px-3 py-2 text-xs" aria-label={label}>{url}</code>
      <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={copy}>
        <Copy className="h-4 w-4" /> {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}
