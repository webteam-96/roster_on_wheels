"use client";

/** District Admin Dashboard › Committees: subcommittee tree, private documents and committee email (flag "committees"). */

import { useSelectedDistrict } from "@/contexts/AuthContext";
import DistrictCommittees from "./DistrictCommittees";

export default function DistrictCommitteesPage() {
  const district = useSelectedDistrict();
  if (!district) return <p className="text-body-medium text-text-secondary">No district selected.</p>;
  return <DistrictCommittees scopeId={district.id} />;
}
