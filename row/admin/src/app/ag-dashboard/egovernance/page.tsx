import { redirect } from "next/navigation";

// Merged into My Clubs (owner 9 Dec: one page for the AG's club data); this address opens its section there.
export default function Page() {
  redirect("/ag-dashboard/clubs#egovernance");
}
