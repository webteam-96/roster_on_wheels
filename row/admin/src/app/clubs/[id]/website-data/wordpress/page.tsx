"use client";

import { useParams } from "next/navigation";
import { SaBack, SaFormHeader } from "@/components/sa/SaModuleKit";
import ProtectedRoute from "@/components/ProtectedRoute";
import WordPressConnectorPanel from "@/components/website/WordPressConnectorPanel";

export default function ClubWordPressConnectorPage() {
  const params = useParams();
  const clubId = Number(params.id);

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaFormHeader
          back={<SaBack href={`/clubs/${clubId}/website-data`} label="Back to website data" />}
          title="WordPress connector"
          lead="Show this club's events, officers, news, projects, directory and public documents on a WordPress site with the ROW Connector plugin."
        />
        <WordPressConnectorPanel scope="clubs" scopeId={clubId} />
      </div>
    </ProtectedRoute>
  );
}
