"use client";

// Public event page (no sign-in): landing page and registration form, hosted by ROW (components/events/PublicEventPage).

import { Suspense } from "react";
import PublicEventPage from "@/components/events/PublicEventPage";

export default function EventPublicPage() {
  return <Suspense fallback={null}><PublicEventPage mode="page" /></Suspense>;
}
