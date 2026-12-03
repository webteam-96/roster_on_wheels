"use client";

/**
 * Club Admin Dashboard › Payments: the club's own Stripe / PayPal account(s).
 * Shown when the instance sets payments.connect (ROW). Club view is a fork of PaymentAccountsPanel (see the file).
 */

import { useAuth } from "@/contexts/AuthContext";
import ClubPaymentAccounts from "./ClubPaymentAccounts";

export default function ClubPaymentAccountsPage() {
  const { selectedClubId } = useAuth();
  return <ClubPaymentAccounts ownerId={selectedClubId ?? null} />;
}
