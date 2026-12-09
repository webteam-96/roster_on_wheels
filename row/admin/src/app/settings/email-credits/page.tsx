import { redirect } from "next/navigation";

// Email credits now live as a tab under Clubs and under Districts (owner 8 Dec); old links open the club one.
export default function EmailCreditsPage() {
  redirect("/settings/club-email-credits");
}
