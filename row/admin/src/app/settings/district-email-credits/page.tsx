"use client";

// Super Admin · District email credits (owner 8 Dec: a tab under Districts instead of the separate Email Credits item).
import { AgPage } from "@/components/ag/AgUi";
import { AgHero } from "@/app/ag-dashboard/membership/agPageParts";
import HeroTabs from "@/components/ag/HeroTabs";
import { DISTRICTS_TABS } from "@/components/superadmin/superAdminNav";
import ProtectedRoute from "@/components/ProtectedRoute";
import CreditManagementPanel from "../credit-management/CreditManagementPanel";

export default function DistrictEmailCreditsPage() {
  return (
    <ProtectedRoute requireSuperAdmin>
      <AgPage>
        <AgHero tabs={<HeroTabs tabs={DISTRICTS_TABS} label="Districts" />} swapKey="district-email-credits" title="District email credits" />
        <CreditManagementPanel embedded scope="district" />
      </AgPage>
    </ProtectedRoute>
  );
}
