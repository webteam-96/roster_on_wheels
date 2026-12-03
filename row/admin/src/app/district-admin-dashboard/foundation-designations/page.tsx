"use client";

/** District Admin Dashboard › Foundation designations: members of the district with designation X (build spec 3.12).
 *  AG design fork of the shared FoundationDesignationsReport. */

import { useSelectedDistrict } from "@/contexts/AuthContext";
import DistrictFoundationDesignations from "./DistrictFoundationDesignations";

export default function DistrictFoundationDesignationsPage() {
  const district = useSelectedDistrict();
  if (!district) return <p className="text-body-regular text-text-secondary">No district selected.</p>;
  return <DistrictFoundationDesignations districtId={district.id} />;
}
