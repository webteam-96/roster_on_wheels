"use client";

// The holder's web badge (no sign-in): /badge#token=..., the "View your badge" link in the confirmation and badge
// emails. The root site redirects /badge here; the token is read once and cleared from the address before any request.

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { saveAs } from "file-saver";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/dashboard/DashboardSkeleton";
import { Download } from "@/components/icons";
import { useFormat } from "@/hooks/useFormat";
import { withBase } from "@/lib/basePath";
import { EventsApiError } from "@/lib/events/http";
import { getPublicBadge, getPublicBadgeFile, takeBadgeToken, type PublicBadge } from "@/lib/events/public";

type State = { kind: "loading" } | { kind: "invalid" } | { kind: "error" } | { kind: "ready"; badge: PublicBadge };

export default function BadgePage() {
  const fmt = useFormat();
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [picture, setPicture] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  // The token is read (and wiped from the address) once: a re-run of the effect must not find an empty address.
  const tokenRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (tokenRef.current === undefined) tokenRef.current = takeBadgeToken();
    const t = tokenRef.current;
    setToken(t);
    if (!t) { setState({ kind: "invalid" }); return; }
    const ctrl = new AbortController();
    getPublicBadge(t, ctrl.signal).then(
      (badge) => setState({ kind: "ready", badge }),
      (e: unknown) => {
        if (ctrl.signal.aborted) return;
        setState(e instanceof EventsApiError && e.status === 404 ? { kind: "invalid" } : { kind: "error" });
      },
    );
    return () => ctrl.abort();
  }, []);

  const showPicture = state.kind === "ready" && state.badge.status === "active" && state.badge.imageAvailable;
  useEffect(() => {
    if (!token || !showPicture) return;
    const ctrl = new AbortController();
    let url: string | null = null;
    getPublicBadgeFile(token, "png", ctrl.signal).then(
      (blob) => { url = URL.createObjectURL(blob); setPicture(url); },
      () => undefined,
    );
    return () => { ctrl.abort(); if (url) URL.revokeObjectURL(url); };
  }, [token, showPicture]);

  async function downloadPdf() {
    if (!token) return;
    setDownloading(true);
    try { saveAs(await getPublicBadgeFile(token, "pdf"), "badge.pdf"); }
    catch { setState({ kind: "error" }); }
    finally { setDownloading(false); }
  }

  return (
    <div className="min-h-screen bg-background">
      <meta name="robots" content="noindex" />
      <meta name="referrer" content="no-referrer" />
      <header className="border-b border-(--row-line) px-4 py-3 sm:px-8">
        <Image src={withBase("/brand/row-logo.png")} alt="Roster On Wheels" width={120} height={52} className="h-8 w-auto" />
      </header>
      <main className="mx-auto max-w-lg px-4 py-8">
        <Card>
          <CardContent className="space-y-4 p-6 text-center">{content()}</CardContent>
        </Card>
      </main>
    </div>
  );

  function content() {
    if (state.kind === "loading")
      return (
        <div className="space-y-3" aria-label="Loading your badge">
          <Skeleton className="mx-auto h-7 w-2/3" />
          <Skeleton className="mx-auto h-4 w-1/2" />
          <Skeleton className="mx-auto h-80 w-full" />
        </div>
      );
    if (state.kind === "invalid")
      return (
        <>
          <h1 className="text-xl font-semibold">Link not valid</h1>
          <p className="text-sm text-muted-foreground">This badge link is not valid or has expired. Open the link from your latest badge email again, or contact the organiser.</p>
        </>
      );
    if (state.kind === "error")
      return (
        <>
          <h1 className="text-xl font-semibold">The badge could not be loaded</h1>
          <p className="text-sm text-muted-foreground">Please try again in a moment.</p>
          <Button variant="outline" onClick={() => window.location.reload()}>Try again</Button>
        </>
      );
    const b = state.badge;
    if (b.status !== "active")
      return (
        <>
          <h1 className="text-xl font-semibold">{b.eventName}</h1>
          <p className="text-sm text-muted-foreground">This badge is no longer valid. Contact the organiser.</p>
        </>
      );
    const when = [b.startsOn ? fmt.date(b.startsOn) : null, b.endsOn && b.endsOn !== b.startsOn ? fmt.date(b.endsOn) : null].filter(Boolean).join(" to ");
    return (
      <>
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">{b.eventName}</h1>
          {(when || b.venue) && <p className="text-sm text-muted-foreground">{[when, b.venue].filter(Boolean).join(", ")}</p>}
        </div>
        <p className="text-lg font-semibold">{b.holderName}</p>
        {b.categoryNames.length > 0 && <p className="text-sm text-muted-foreground">{b.categoryNames.join(", ")}</p>}
        {showPicture && (picture
          ? <img src={picture} alt={`Badge of ${b.holderName}`} className="mx-auto max-h-[60vh] border border-(--row-line)" />
          : <Skeleton className="mx-auto h-80 w-full" />)}
        <p className="text-sm text-muted-foreground">Show the QR code on your badge at the entrance.</p>
        <Button onClick={downloadPdf} disabled={downloading}>
          <Download className="h-4 w-4" /> {downloading ? "Preparing..." : "Download PDF"}
        </Button>
      </>
    );
  }
}
