import { redirect } from "next/navigation";

// Split into a club and a district page (owner 8 Dec); old links land on the club one.
export default function SubscriptionsRedirect() {
  redirect("/settings/club-subscription");
}
