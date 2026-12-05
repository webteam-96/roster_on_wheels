import { redirect } from "next/navigation";

// Owner 6 Dec: club module switches live on the Modules page ("One club"); this address forwards there.
export default function ClubModulesRedirect() {
  redirect("/admin/modules?for=club");
}
