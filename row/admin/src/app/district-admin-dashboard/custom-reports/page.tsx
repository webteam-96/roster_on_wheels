"use client";

// District Admin Dashboard › Report builder: AG fork in DistrictReportBuilder.tsx; covers every club of the district.
// Super Admin can also run it over every district (scope 0; owner 9 Dec), checked again on the server.
import { useState } from "react";
import DistrictReportBuilder from "./DistrictReportBuilder";
import { useAuth } from "@/contexts/AuthContext";
import { Select, SelectItem } from "@/components/base/select/select";

export default function DistrictCustomReportsPage() {
  const { selectedDistrictId: districtId, isSuperAdmin } = useAuth();
  const [all, setAll] = useState(false);
  const scopeId = isSuperAdmin && (all || !districtId) ? 0 : districtId;
  if (scopeId == null) return <p className="m-0 p-6 text-body-regular text-text-secondary">Choose a district first.</p>;
  return (
    <>
      {isSuperAdmin && !!districtId && (
        <div className="mb-4 flex justify-end">
          <Select aria-label="Report over" className="w-[220px]" selectedKey={all ? "all" : "one"}
            onSelectionChange={(k) => setAll(k === "all")}>
            <SelectItem id="one">This district</SelectItem>
            <SelectItem id="all">All districts</SelectItem>
          </Select>
        </div>
      )}
      <DistrictReportBuilder key={scopeId} scopeId={scopeId} />
    </>
  );
}
