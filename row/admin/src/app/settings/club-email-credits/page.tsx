"use client";

// Super Admin · Club email credits (owner 8 Dec: a tab under Clubs instead of the separate Email Credits item).
import { AgPage } from "@/components/ag/AgUi";
import { AgHero } from "@/app/ag-dashboard/membership/agPageParts";
import HeroTabs from "@/components/ag/HeroTabs";
import { CLUBS_TABS } from "@/components/superadmin/superAdminNav";
import ProtectedRoute from "@/components/ProtectedRoute";
import CreditManagementPanel from "../credit-management/CreditManagementPanel";

export default function ClubEmailCreditsPage() {
  return (
    <ProtectedRoute requireSuperAdmin>
      <AgPage>
        <AgHero tabs={<HeroTabs tabs={CLUBS_TABS} label="Clubs" />} swapKey="club-email-credits" title="Club email credits" />
        <CreditManagementPanel embedded scope="club" />
      </AgPage>
    </ProtectedRoute>
  );
}
