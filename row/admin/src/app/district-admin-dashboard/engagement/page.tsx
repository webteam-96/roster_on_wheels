"use client";

/** District Admin Dashboard › Engagement: milestone settings and the district's spotlight cards (build list #26-#28). */

import { useSelectedDistrict } from "@/contexts/AuthContext";
import DistrictEngagement from "./DistrictEngagement";

export default function DistrictEngagementPage() {
  const district = useSelectedDistrict();
  if (!district) return <p className="text-body-medium text-text-secondary">No district selected.</p>;
  return <DistrictEngagement scopeId={district.id} />;
}
