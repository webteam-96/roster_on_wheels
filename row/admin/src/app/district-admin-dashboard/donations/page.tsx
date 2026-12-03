"use client";

// District Admin Dashboard › Donations: the district's fundraising campaigns (components/donations).
import DistrictDonationCampaigns from "./DistrictDonationCampaigns";
import { useAuth } from "@/contexts/AuthContext";

export default function DistrictDonationsPage() {
  const { selectedDistrictId: scopeId } = useAuth();
  if (!scopeId) return <p className="p-6 text-body-regular text-text-tertiary">Choose a district first.</p>;
  return <DistrictDonationCampaigns scope="districts" scopeId={scopeId} basePath="/district-admin-dashboard/donations" />;
}
