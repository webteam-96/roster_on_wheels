"use client";

import { useEffect, useRef, useState } from "react";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle, Info } from "@/components/icons";
import { setConfirmListener, type ConfirmOptions } from "@/lib/confirm";

/** Renders confirmDialog() requests with AlertModal. Mount once, in the root layout. */
export default function ConfirmHost() {
  const [open, setOpen] = useState(false);
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const pending = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    setConfirmListener((o, resolve) => {
      pending.current?.(false); // a newer request replaces one still open
      pending.current = resolve;
      setOpts(o);
      setOpen(true);
    });
    return () => {
      setConfirmListener(null);
      pending.current?.(false);
      pending.current = null;
    };
  }, []);

  const close = (ok: boolean) => {
    pending.current?.(ok);
    pending.current = null;
    setOpen(false); // opts stay so the text does not vanish during the close animation
  };

  if (!opts) return null;
  return (
    <AlertModal
      open={open}
      onOpenChange={(o) => !o && close(false)}
      icon={opts.destructive ? AlertTriangle : Info}
      iconClassName={opts.destructive ? "text-destructive" : "text-primary"}
      title={opts.title ?? "Are you sure?"}
      description={
        // multi-line messages (lists, KEEP/DELETE blocks) read better left-aligned
        <span className={`block whitespace-pre-line ${opts.message.includes("\n") ? "text-left" : ""}`}>{opts.message}</span>
      }
      confirmLabel={opts.confirmLabel ?? "Confirm"}
      confirmClassName={opts.destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
      onConfirm={() => close(true)}
      cancelLabel={opts.cancelLabel ?? "Cancel"}
      onCancel={() => close(false)}
    />
  );
}
