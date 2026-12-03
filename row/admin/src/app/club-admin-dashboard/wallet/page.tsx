"use client";

/**
 * Club Admin Dashboard › Wallet tab
 * --------------------------------------------------------------------------
 * Self-service credit top-up (Razorpay). Club admins buy email
 * notification credits for their own club. Scope + clubId come from the
 * selected club in AuthContext; the actual charge + credit are computed and
 * applied server-side (see RotaryApi WalletController / WalletService).
 */

import { useAuth } from "@/contexts/AuthContext";
import { useSearchParams } from "next/navigation";
import { clubYearRights, canEditYear } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import { AgCard } from "@/components/ag/AgUi";
import ClubWalletTopup from "./ClubWalletTopup";

export default function ClubWalletPage() {
  // Reachable by URL even with the sidebar item hidden, so re-check here with
  // the SAME rule the sidebar uses: the year selected in the dashboard picker.
  const searchParams = useSearchParams();
  const { currentYearId } = useRotaryYears();
  const selectedYearId = searchParams?.get("yearId")
    ? Number(searchParams.get("yearId")) : currentYearId;
  const { selectedClubId, user, isSuperAdmin } = useAuth();

  if (!selectedClubId) {
    return <AgCard className="text-body-regular text-text-secondary">Select a club to manage its wallet.</AgCard>;
  }

  if (!canEditYear(clubYearRights(user?.scopedRoles, selectedClubId), selectedYearId, isSuperAdmin)) {
    return (
      <AgCard className="text-body-regular text-text-secondary">
        You are not an admin for the selected Rotary year.
      </AgCard>
    );
  }

  return (
    <ClubWalletTopup clubId={selectedClubId} />
  );
}
