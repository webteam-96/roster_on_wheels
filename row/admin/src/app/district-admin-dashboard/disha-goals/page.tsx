import { redirect } from "next/navigation";

// Disha Goals is not part of ROW (owner, 3 Dec 2026): the route is hidden. The old screen is kept in DishaGoalsScreen.tsx.
export default function DishaGoalsHidden() {
  redirect("/district-admin-dashboard/overview");
}
