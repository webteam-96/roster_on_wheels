import { redirect } from "next/navigation";

// Owner 8 Dec: Shirt & Food, Club Dues and District Dues are tabs in one header (PAYMENTS_DUES_TABS); this address forwards to the first.
export default function PaymentsAndDuesRedirect() {
  redirect("/settings/event-masters");
}
