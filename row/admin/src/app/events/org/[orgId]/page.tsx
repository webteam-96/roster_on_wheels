"use client";

import { useParams } from "next/navigation";
import OrgEvents from "@/components/events/OrgEvents";

export default function OrgEventsPage() {
  const { orgId } = useParams<{ orgId: string }>();
  return <OrgEvents orgId={orgId} />;
}
