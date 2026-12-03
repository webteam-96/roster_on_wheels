"use client";

/** District Admin Dashboard › Escalation alerts (B.1 #32): the district's rules and its alert log. Hidden while the
 *  "escalation" feature is off. AG design fork of the shared EscalationPanel. */

import { useSelectedDistrict } from "@/contexts/AuthContext";
import DistrictEscalation from "./DistrictEscalation";

export default function DistrictEscalationPage() {
  const district = useSelectedDistrict();
  if (!district) return <p className="text-body-regular text-text-secondary">No district selected.</p>;
  return <DistrictEscalation districtId={district.id} />;
}
