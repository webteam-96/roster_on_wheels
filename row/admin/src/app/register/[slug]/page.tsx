"use client";

// Public registration form (no sign-in), the form alone, hosted by ROW (components/events/PublicEventPage).

import { Suspense } from "react";
import PublicEventPage from "@/components/events/PublicEventPage";

export default function EventRegisterPage() {
  return <Suspense fallback={null}><PublicEventPage mode="form" /></Suspense>;
}
