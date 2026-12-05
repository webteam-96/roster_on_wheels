import { redirect } from "next/navigation";

// Owner 6 Dec: district module switches live on the Modules page ("One district"); this address forwards there.
export default function DistrictModulesRedirect() {
  redirect("/admin/modules?for=district");
}
