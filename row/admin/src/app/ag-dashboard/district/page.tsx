import { redirect } from "next/navigation";

// District View is merged into My Clubs (owner 8 Dec): its figures are columns of the club table.
export default function AgDistrictIndex() {
  redirect("/ag-dashboard/clubs");
}
