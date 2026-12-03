"use client";

/**
 * District Admin Dashboard › Wallet tab
 * --------------------------------------------------------------------------
 * Self-service credit top-up (Razorpay). District admins buy email
 * notification credits for the district pool (fk_club_id = 0). Scope +
 * districtId come from the selected district in AuthContext; the charge +
 * credit are computed and applied server-side.
 */

import { useAuth } from "@/contexts/AuthContext";
import { useSearchParams } from "next/navigation";
import { districtYearRights, canEditYear } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import DistrictWalletTopup from "./DistrictWalletTopup";

export default function DistrictWalletPage() {
  // Reachable by URL even with the sidebar item hidden, so re-check here with
  // the SAME rule the sidebar uses: the year selected in the dashboard picker.
  const searchParams = useSearchParams();
  const { currentYearId } = useRotaryYears();
  const selectedYearId = searchParams?.get("yearId")
    ? Number(searchParams.get("yearId")) : currentYearId;
  const { selectedDistrictId, user, isSuperAdmin } = useAuth();

  if (!selectedDistrictId) {
    return <p className="p-6 text-body-regular text-text-tertiary">Select a district to manage its wallet.</p>;
  }

  if (!canEditYear(districtYearRights(user?.scopedRoles, selectedDistrictId), selectedYearId, isSuperAdmin)) {
    return (
      <p className="p-6 text-body-regular text-text-tertiary">
        You are not an admin for the selected Rotary year.
      </p>
    );
  }

  return (
<DistrictWalletTopup districtId={selectedDistrictId} />
  );
}
