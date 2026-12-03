"use client";

// Club Admin Dashboard › Donations: the club's fundraising campaigns. Club view is a fork of components/donations/DonationCampaigns.
import ClubDonationCampaigns from "./ClubDonationCampaigns";
import { useAuth } from "@/contexts/AuthContext";

export default function ClubDonationsPage() {
  const { selectedClubId: scopeId } = useAuth();
  if (!scopeId) return <p className="p-6 text-body-regular text-text-secondary">Choose a club first.</p>;
  return <ClubDonationCampaigns scope="clubs" scopeId={scopeId} basePath="/club-admin-dashboard/donations" />;
}
